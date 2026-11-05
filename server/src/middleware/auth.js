import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { redis } from '../config/redis.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logger } from '../utils/logger.js';
import { userCacheKey } from './cache.js';

const USER_CACHE_TTL = 300;

export const signToken = (userId) =>
  jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });

export function extractToken(req) {
  if (req.cookies?.token) return req.cookies.token;
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

/** Shape stored in the cache and sent to the client. Never includes the password hash. */
export const toSessionUser = (doc) => ({
  id: String(doc._id),
  name: doc.name,
  email: doc.email,
  bio: doc.bio || '',
  isVerified: doc.isVerified,
  isBanned: doc.isBanned,
  createdAt: doc.createdAt,
});

/** Redis-first user lookup shared by the HTTP auth middleware and the socket handshake. */
export async function getCachedUser(id) {
  const key = userCacheKey(id);
  try {
    const hit = await redis.get(key);
    if (hit) return JSON.parse(hit);
  } catch (err) {
    logger.warn('user cache read failed:', err.message);
  }

  const doc = await User.findById(id).lean();
  if (!doc) return null;
  const user = toSessionUser(doc);
  try {
    await redis.set(key, JSON.stringify(user), { EX: USER_CACHE_TTL });
  } catch (err) {
    logger.warn('user cache write failed:', err.message);
  }
  return user;
}

export const auth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw new AppError(401, 'You need to log in first');

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new AppError(401, 'Your session has expired. Log in again.');
  }

  const user = await getCachedUser(payload.sub);
  if (!user) throw new AppError(401, 'Account not found');
  if (!user.isVerified) throw new AppError(403, 'Verify your college email first', { code: 'EMAIL_NOT_VERIFIED' });
  if (user.isBanned) throw new AppError(403, 'This account has been banned', { code: 'BANNED' });

  req.user = user;
  req.token = token;
  next();
});
