import { redis } from '../config/redis.js';
import { Friendship } from '../models/Friendship.js';
import { logger } from '../utils/logger.js';

const FRIEND_CACHE_TTL = 600;
const friendsKey = (id) => `friends:${id}`;

/** Stable key for a pair of users, same for (a,b) and (b,a). */
export const conversationKey = (a, b) => [String(a), String(b)].sort().join(':');

/**
 * Accepted friend ids, Redis-cached (JSON array). Called on every presence change, call
 * attempt and message, so caching it removes a Mongo query from each of those paths.
 * Invalidated whenever a friendship is accepted or removed.
 */
export async function getFriendIds(userId) {
  const id = String(userId);
  try {
    const hit = await redis.get(friendsKey(id));
    if (hit) return JSON.parse(hit);
  } catch (err) {
    logger.warn('friend cache read failed:', err.message);
  }

  const rows = await Friendship.find({
    status: 'accepted',
    $or: [{ requester: id }, { recipient: id }],
  }).lean();
  const ids = rows.map((r) => (String(r.requester) === id ? String(r.recipient) : String(r.requester)));

  try {
    await redis.set(friendsKey(id), JSON.stringify(ids), { EX: FRIEND_CACHE_TTL });
  } catch (err) {
    logger.warn('friend cache write failed:', err.message);
  }
  return ids;
}

export async function areFriends(a, b) {
  return (await getFriendIds(a)).includes(String(b));
}

export async function invalidateFriends(...userIds) {
  try {
    await redis.del(userIds.map((id) => friendsKey(id)));
  } catch (err) {
    logger.warn('friend cache invalidation failed:', err.message);
  }
}
