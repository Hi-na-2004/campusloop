import { randomUUID } from 'node:crypto';
import { redis } from '../config/redis.js';
import { logger } from '../utils/logger.js';
import { areFriends } from '../services/friends.js';
import { getOnlineUserIds, userRoom } from '../services/presence.js';
import { endSession, pairSockets, removeFromQueue } from './matchmaking.js';

/*
 * Direct calls between friends.
 *   call:<callId> = { callerSocketId, callerId, callerName, calleeId }   (EX 35s)
 *
 * The callee's invitation goes to their `user:<id>` room, so every open tab/device rings.
 * Whoever accepts first wins: DEL returns 1 only for the first caller, which makes the
 * claim atomic even when two devices press Accept at the same time.
 */
const CALL_TTL_SECONDS = 35;
const callKey = (id) => `call:${id}`;

async function loadCall(callId) {
  if (typeof callId !== 'string') return null;
  const raw = await redis.get(callKey(callId));
  return raw ? JSON.parse(raw) : null;
}

const claimCall = async (callId) => (await redis.del(callKey(callId))) === 1;

const safe = (name, fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (err) {
    logger.error(`socket "${name}" handler failed:`, err.message);
  }
};

export function registerCalls(io, socket) {
  const me = socket.data.user;

  socket.on(
    'call-friend',
    safe('call-friend', async ({ friendId } = {}) => {
      if (typeof friendId !== 'string' || friendId === me.id) return socket.emit('call-failed', { reason: 'invalid' });
      if (!(await areFriends(me.id, friendId))) return socket.emit('call-failed', { reason: 'not-friends' });

      const online = await getOnlineUserIds(io, [friendId]);
      if (!online.has(friendId)) return socket.emit('call-failed', { reason: 'offline' });

      // Calling someone means leaving any random chat / queue.
      await removeFromQueue(socket.id);
      await endSession(io, socket.id);

      const callId = randomUUID();
      await redis.set(
        callKey(callId),
        JSON.stringify({ callerSocketId: socket.id, callerId: me.id, callerName: me.name, calleeId: friendId }),
        { EX: CALL_TTL_SECONDS }
      );
      socket.emit('call-ringing', { callId });
      io.to(userRoom(friendId)).emit('incoming-call', { callId, from: { id: me.id, name: me.name } });
    })
  );

  socket.on(
    'call-accept',
    safe('call-accept', async ({ callId } = {}) => {
      const call = await loadCall(callId);
      if (!call || call.calleeId !== me.id || !(await claimCall(callId))) {
        return socket.emit('call-failed', { reason: 'expired' });
      }

      const [caller] = await io.in(call.callerSocketId).fetchSockets();
      if (!caller) return socket.emit('call-failed', { reason: 'caller-gone' });

      // Both sides drop whatever they were doing before the call starts.
      await Promise.all([removeFromQueue(socket.id), removeFromQueue(call.callerSocketId)]);
      await endSession(io, socket.id);
      await endSession(io, call.callerSocketId);

      await pairSockets(io, {
        initiatorId: call.callerSocketId, // the caller creates the WebRTC offer
        initiatorUser: { id: call.callerId, name: call.callerName },
        otherId: socket.id,
        otherUser: me,
        kind: 'friend',
      });
      io.to(userRoom(me.id)).emit('call-ended', { callId }); // stop ringing on the callee's other devices
    })
  );

  socket.on(
    'call-reject',
    safe('call-reject', async ({ callId } = {}) => {
      const call = await loadCall(callId);
      if (!call || call.calleeId !== me.id || !(await claimCall(callId))) return;
      io.to(call.callerSocketId).emit('call-declined', { callId, name: me.name });
      io.to(userRoom(me.id)).emit('call-ended', { callId });
    })
  );

  socket.on(
    'call-cancel',
    safe('call-cancel', async ({ callId } = {}) => {
      const call = await loadCall(callId);
      if (!call || call.callerSocketId !== socket.id || !(await claimCall(callId))) return;
      io.to(userRoom(call.calleeId)).emit('call-ended', { callId });
    })
  );
}
