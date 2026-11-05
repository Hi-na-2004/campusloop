import crypto from 'node:crypto';
import { env } from '../config/env.js';

/** Cryptographically secure 6-digit code (leading zeros preserved). */
export function generateOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** OTPs are stored hashed so a Redis dump does not leak live codes. */
export function hashOtp(email, otp) {
  return crypto.createHmac('sha256', env.JWT_SECRET).update(`${email}:${otp}`).digest('hex');
}

export function safeEqualHex(a, b) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}
