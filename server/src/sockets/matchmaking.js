import { randomUUID } from 'node:crypto';
import { redis } from '../config/redis.js';
import { logger } from '../utils/logger.js';

/*
 * Redis keys
 *   queue:waiting          LIST of socket ids waiting for a partner
 *   partner:<socketId>     "<partnerSocketId>|<roomId>"  (the live pairing, both directions)
 *   recent:<userA>:<userB> short TTL: do not pair the same two people back-to-back
 *   met:<userA>:<userB>    longer TTL: proves two users were matched (needed to file a report)
 *
 * Pairings are stored in Redis, not in socket.io rooms, so signaling can be relayed to
 * `io.to(partnerSocketId)` on any API instance without waiting for room-join propagation.
 */
const QUEUE = 'queue:waiting';
const PAIR_TTL_SECONDS = 6 * 60 * 60;
const RECENT_TTL_SECONDS = 60;
const MET_TTL_SECONDS = 60 * 60;
const MAX_CANDIDATES = 25;

const pairOf = (a, b) => [a, b].sort().join(':');
export const pairKey = (socketId) => `partner:${socketId}`;
export const recentKey = (a, b) => `recent:${pairOf(a, b)}`;
export const metKey = (a, b) => `met:${pairOf(a, b)}`;

/**
 * RACE FIX: "pop a waiting socket, or if the queue is empty join it" must be one atomic step.
 * With separate LPOP then RPUSH, two users arriving together can both see an empty queue,
 * both enqueue, and wait forever. Lua scripts run atomically inside Redis.
 */
const POP_OR_ENQUEUE = `
local id = redis.call('LPOP', KEYS[1])
if id then return id end
redis.call('RPUSH', KEYS[1], ARGV[1])
return false
`;

/**
 * Atomically dissolves MY side of a pairing and returns "<partnerId>|<roomId>".
 * The partner's key is deleted only if it still points at the same room: if the partner
 * already skipped and was re-matched with someone else, their new pairing must survive.
 * (Key names are built inside the script, which is fine for a single Redis node.)
 */
const RELEASE_PAIR = `
local mine = redis.call('GET', KEYS[1])
if not mine then return false end
redis.call('DEL', KEYS[1])
local pid, room = string.match(mine, '^([^|]+)|(.+)$')
local theirsKey = ARGV[1] .. pid
local theirs = redis.call('GET', theirsKey)
if theirs and string.match(theirs, '^[^|]+|(.+)$') == room then redis.call('DEL', theirsKey) end
return mine
`;

const parseLink = (value) => {
  const i = value.indexOf('|');
  return { partnerId: value.slice(0, i), roomId: value.slice(i + 1) };
};

export async function getPartner(socketId) {
  const value = await redis.get(pairKey(socketId));
  return value ? parseLink(value) : null;
}

export const removeFromQueue = (socketId) => redis.lRem(QUEUE, 0, socketId);

/** Ends the caller's current pairing (if any) and tells the partner. */
export async function endSession(io, socketId) {
  const value = await redis.eval(RELEASE_PAIR, { keys: [pairKey(socketId)], arguments: ['partner:'] });
  if (!value) return null;
  const link = parseLink(value);
  // Only the caller that actually deleted the link notifies, so the partner is told exactly once.
  io.to(link.partnerId).emit('partner-left', { roomId: link.roomId });
  return link;
}

/**
 * Records a pairing and tells both sides. Used by random matchmaking and by accepted friend
 * calls, so signaling, chat relay and reporting behave identically for both.
 * If the other side dropped in this tiny window, the client's connect timeout recovers.
 */
export async function pairSockets(io, { initiatorId, initiatorUser, otherId, otherUser, kind }) {
  const roomId = randomUUID();
  const tx = redis
    .multi()
    .set(pairKey(initiatorId), `${otherId}|${roomId}`, { EX: PAIR_TTL_SECONDS })
    .set(pairKey(otherId), `${initiatorId}|${roomId}`, { EX: PAIR_TTL_SECONDS })
    .set(metKey(initiatorUser.id, otherUser.id), '1', { EX: MET_TTL_SECONDS });
  if (kind === 'random') tx.set(recentKey(initiatorUser.id, otherUser.id), '1', { EX: RECENT_TTL_SECONDS });
  await tx.exec();

  io.to(otherId).emit('matched', { roomId, initiator: false, partnerName: initiatorUser.name, partnerId: initiatorUser.id, kind });
  io.to(initiatorId).emit('matched', { roomId, initiator: true, partnerName: otherUser.name, partnerId: otherUser.id, kind });
}

/**
 * force=false ("find-partner"): ignore if a search is running or the user is already paired,
 *   so duplicate emits (React StrictMode, double clicks) cannot tear down a fresh match.
 * force=true ("skip"): always drop the current partner and search again. If a search is
 *   already in flight, run exactly one more pass once it finishes so the skip is never lost.
 */
export async function findPartner(io, socket, { force = false } = {}) {
  if (socket.data.finding) {
    if (force) socket.data.rerun = true;
    return;
  }
  if (!force && (await getPartner(socket.id))) return;

  socket.data.finding = true;
  try {
    do {
      socket.data.rerun = false;
      await searchOnce(io, socket);
    } while (socket.data.rerun && !socket.disconnected);
  } finally {
    socket.data.finding = false;
  }
}

async function searchOnce(io, socket) {
  await endSession(io, socket.id);
  await removeFromQueue(socket.id); // never allow duplicate queue entries for one socket

  const me = socket.data.user;
  const skipped = []; // valid waiters we could not pair with this time
  let match = null;
  let enqueued = false;

  for (let i = 0; i < MAX_CANDIDATES; i += 1) {
    const candidateId = await redis.eval(POP_OR_ENQUEUE, { keys: [QUEUE], arguments: [socket.id] });
    if (!candidateId) {
      enqueued = true; // queue was empty: the script put us in it
      break;
    }
    if (candidateId === socket.id) continue;

    // Stale ids (crashed instance, closed tab) are simply dropped.
    // fetchSockets() goes through the Redis adapter, so it sees sockets on all instances.
    const [remote] = await io.in(candidateId).fetchSockets();
    if (!remote?.data?.user) continue;

    const other = remote.data.user;
    const sameUser = other.id === me.id; // same account in two tabs
    if (sameUser || (await redis.exists(recentKey(me.id, other.id)))) {
      skipped.push(candidateId);
      continue;
    }
    match = { candidateId, other };
    break;
  }

  if (!match && !enqueued) {
    await redis.rPush(QUEUE, socket.id);
    enqueued = true;
  }

  // Put skipped waiters back at the HEAD, original order. There is a tiny window where a
  // concurrent finder cannot see them; they will be found on the next arrival.
  if (skipped.length) await redis.lPush(QUEUE, [...skipped].reverse());

  if (socket.disconnected) {
    // Client vanished while we were searching: undo.
    await removeFromQueue(socket.id);
    if (match) await redis.lPush(QUEUE, match.candidateId);
    return;
  }

  if (!match) {
    socket.emit('waiting');
    return;
  }

  await pairSockets(io, {
    initiatorId: socket.id, // the searcher (arrived last) creates the WebRTC offer
    initiatorUser: me,
    otherId: match.candidateId,
    otherUser: match.other,
    kind: 'random',
  });
}

const safe = (name, fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (err) {
    logger.error(`socket "${name}" handler failed:`, err.message);
  }
};

export function registerMatchmaking(io, socket) {
  socket.on('find-partner', safe('find-partner', () => findPartner(io, socket)));

  // skip = leave current partner (if any) and immediately search again
  socket.on('skip', safe('skip', () => findPartner(io, socket, { force: true })));

  socket.on(
    'leave',
    safe('leave', async () => {
      await removeFromQueue(socket.id);
      await endSession(io, socket.id);
    })
  );

  socket.on(
    'disconnect',
    safe('disconnect', async () => {
      await removeFromQueue(socket.id);
      await endSession(io, socket.id);
    })
  );
}
