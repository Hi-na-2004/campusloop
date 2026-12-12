import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redis } from '../config/redis.js';

const emailOf = (req) => String(req.body?.email || '').trim().toLowerCase();

const jsonHandler = (message) => (req, res) => {
  const resetMs = req.rateLimit?.resetTime ? req.rateLimit.resetTime.getTime() - Date.now() : 0;
  res.status(429).json({
    status: 'error',
    message,
    retryAfterSeconds: Math.max(0, Math.ceil(resetMs / 1000)),
  });
};

/**
 * The counters live in Redis, so every API instance shares them: three replicas
 * still enforce "5 logins / 15 min", not "15".
 * passOnStoreError: if Redis is unavailable, requests are allowed (fail open).
 */
const build = ({ prefix, windowMs, limit, message, keyGenerator, skip }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true, // RateLimit-Limit / -Remaining / -Reset (+ Retry-After on 429)
    legacyHeaders: false,
    passOnStoreError: true,
    keyGenerator,
    skip,
    handler: jsonHandler(message),
    store: new RedisStore({
      prefix: `rl:${prefix}:`,
      sendCommand: (...args) => redis.sendCommand(args),
    }),
  });

/**
 * RedisStore loads a Lua script when constructed, which needs a connected client.
 * Building on first request (after startup connected Redis) avoids import-order problems.
 */
const lazy = (factory) => {
  let instance;
  return (req, res, next) => {
    instance ??= factory();
    return instance(req, res, next);
  };
};

export const loginLimiter = lazy(() =>
  build({
    prefix: 'login',
    windowMs: 15 * 60 * 1000,
    limit: 5,
    message: 'Too many login attempts. Try again in a few minutes.',
    keyGenerator: (req) => `${req.ip}|${emailOf(req)}`,
  })
);

export const otpLimiter = lazy(() =>
  build({
    prefix: 'otp',
    windowMs: 10 * 60 * 1000,
    limit: 3,
    message: 'Too many verification code requests. Wait a few minutes and try again.',
    keyGenerator: (req) => `${req.ip}|${emailOf(req)}`,
  })
);

export const demoLimiter = lazy(() =>
  build({
    prefix: 'demo',
    windowMs: 10 * 60 * 1000,
    limit: 20,
    message: 'Too many demo logins. Try again in a few minutes.',
    keyGenerator: (req) => req.ip,
  })
);

export const apiLimiter = lazy(() =>
  build({
    prefix: 'api',
    windowMs: 60 * 1000,
    limit: 100,
    message: 'Too many requests. Slow down and try again shortly.',
    keyGenerator: (req) => req.ip,
    skip: (req) => req.path.startsWith('/health'), // container healthchecks and metrics scripts
  })
);

const byUser = (req) => req.user?.id || req.ip;

export const friendLimiter = lazy(() =>
  build({ prefix: 'friend', windowMs: 60 * 1000, limit: 30, message: 'Too many friend actions. Slow down.', keyGenerator: byUser })
);

export const messageLimiter = lazy(() =>
  build({ prefix: 'msg', windowMs: 60 * 1000, limit: 60, message: 'You are sending messages too fast.', keyGenerator: byUser })
);

export const uploadLimiter = lazy(() =>
  build({ prefix: 'upload', windowMs: 10 * 60 * 1000, limit: 20, message: 'Upload limit reached. Try again later.', keyGenerator: byUser })
);
