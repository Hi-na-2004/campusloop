import { redis } from '../config/redis.js';
import { logger } from '../utils/logger.js';

export const userCacheKey = (id) => `user:${id}`;
export const profileCacheKey = (id) => `profile:${id}`;

/**
 * Caches successful JSON responses in Redis. Fails open: if Redis is down the
 * request simply proceeds to the controller. Adds X-Cache: HIT | MISS.
 */
export function cacheResponse({ key, ttl = 300 }) {
  return async (req, res, next) => {
    const cacheKey = key(req);
    try {
      const hit = await redis.get(cacheKey);
      if (hit) {
        res.set('X-Cache', 'HIT');
        return res.json(JSON.parse(hit));
      }
    } catch (err) {
      logger.warn('cache read failed:', err.message);
    }

    res.set('X-Cache', 'MISS');
    const sendJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200) {
        Promise.resolve()
          .then(() => redis.set(cacheKey, JSON.stringify(body), { EX: ttl }))
          .catch((err) => logger.warn('cache write failed:', err.message));
      }
      return sendJson(body);
    };
    next();
  };
}

/** Drops both the auth lookup cache and the public profile cache for a user. */
export async function invalidateUser(id) {
  try {
    await redis.del([userCacheKey(id), profileCacheKey(id)]);
  } catch (err) {
    logger.warn('cache invalidation failed:', err.message);
  }
}
