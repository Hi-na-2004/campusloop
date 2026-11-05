import os from 'node:os';
import { Router } from 'express';
import mongoose from 'mongoose';
import { redis } from '../config/redis.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Liveness/readiness: used by the Docker healthcheck.
router.get('/', (req, res) => {
  const mongo = mongoose.connection.readyState === 1;
  const redisOk = redis.isReady;
  const ok = mongo && redisOk;
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    mongo,
    redis: redisOk,
    instance: os.hostname(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// Debug: Redis keyspace hit/miss counters (server-wide, since Redis started or last CONFIG RESETSTAT).
router.get(
  '/cache-stats',
  asyncHandler(async (req, res) => {
    const info = await redis.info('stats');
    const read = (name) => Number((info.match(new RegExp(`${name}:(\\d+)`)) || [])[1] || 0);
    const hits = read('keyspace_hits');
    const misses = read('keyspace_misses');
    const total = hits + misses;
    res.json({
      keyspaceHits: hits,
      keyspaceMisses: misses,
      hitRate: total ? Number((hits / total).toFixed(4)) : null,
      instance: os.hostname(),
    });
  })
);

export default router;
