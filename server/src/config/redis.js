import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Main client: OTPs, cache, queue, rate limits.
 * disableOfflineQueue makes commands fail fast while Redis is down instead of hanging
 * every request; callers catch and degrade (cache miss, rate limiter passes through).
 */
export const redis = createClient({
  url: env.REDIS_URL,
  disableOfflineQueue: true,
  socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 3000) },
});

redis.on('error', (err) => logger.error('redis error:', err.message));
redis.on('reconnecting', () => logger.warn('redis reconnecting'));
redis.on('ready', () => logger.info('redis ready'));

export async function connectRedis() {
  await redis.connect();
}

/** The Socket.IO adapter needs two dedicated connections (publisher + subscriber). */
export async function createPubSubClients() {
  const pub = redis.duplicate();
  const sub = redis.duplicate();
  pub.on('error', (err) => logger.error('redis pub error:', err.message));
  sub.on('error', (err) => logger.error('redis sub error:', err.message));
  await Promise.all([pub.connect(), sub.connect()]);
  return { pub, sub };
}

export async function disconnectRedis(...extra) {
  await Promise.allSettled([redis, ...extra].map((c) => (c.isOpen ? c.quit() : null)));
}
