import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env, cookieSecure } from '../config/env.js';
import { redis } from '../config/redis.js';
import { sendOtpEmail } from '../config/mailer.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { generateOtp, hashOtp, safeEqualHex } from '../utils/generateOtp.js';
import { isAllowedCollegeEmail } from '../utils/collegeDomains.js';
import { signToken, extractToken, toSessionUser } from '../middleware/auth.js';
import { invalidateUser } from '../middleware/cache.js';
import { nextDemoUser } from '../services/demo.js';

const OTP_TTL_SECONDS = 300;
const OTP_MAX_ATTEMPTS = 5;
const otpKey = (email) => `otp:${email}`;
const attemptsKey = (email) => `otp-attempts:${email}`;

// Used to equalise login timing when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('campusloop-dummy-password', 10);

function cookieMaxAgeMs() {
  const m = /^(\d+)([smhd])$/.exec(env.JWT_EXPIRES_IN);
  if (!m) return 7 * 24 * 60 * 60 * 1000;
  return Number(m[1]) * { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2]];
}

const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: cookieSecure, path: '/' };
const setAuthCookie = (res, token) => res.cookie('token', token, { ...cookieOptions, maxAge: cookieMaxAgeMs() });

async function issueOtp(email) {
  const otp = generateOtp();
  await redis.set(otpKey(email), hashOtp(email, otp), { EX: OTP_TTL_SECONDS });
  await redis.del(attemptsKey(email));
  await sendOtpEmail(email, otp);
}

export const signup = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!isAllowedCollegeEmail(email)) {
    throw new AppError(403, 'Use your college email. This email domain is not on the approved list.', {
      code: 'DOMAIN_NOT_ALLOWED',
    });
  }

  const existing = await User.findOne({ email });
  if (existing?.isVerified) {
    throw new AppError(409, 'An account with this email already exists. Log in instead.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  if (existing) {
    // Unverified signup being retried: overwrite. Only the inbox owner can finish verifying.
    existing.name = name;
    existing.passwordHash = passwordHash;
    await existing.save();
  } else {
    await User.create({ name, email, passwordHash });
  }

  await issueOtp(email);
  res.status(201).json({ message: 'We sent a 6-digit code to your college email.', email });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;

  const stored = await redis.get(otpKey(email));
  if (!stored) throw new AppError(400, 'That code has expired. Request a new one.', { code: 'OTP_EXPIRED' });

  // Brute-force guard: 6 digits is only 1M combinations.
  const attempts = await redis.incr(attemptsKey(email));
  if (attempts === 1) await redis.expire(attemptsKey(email), OTP_TTL_SECONDS);
  if (attempts > OTP_MAX_ATTEMPTS) {
    await redis.del(otpKey(email));
    throw new AppError(429, 'Too many wrong codes. Request a new one.', { code: 'OTP_LOCKED' });
  }

  if (!safeEqualHex(stored, hashOtp(email, otp))) {
    throw new AppError(400, 'That code is not correct.', { code: 'OTP_INVALID' });
  }

  const user = await User.findOneAndUpdate({ email }, { isVerified: true }, { new: true });
  if (!user) throw new AppError(404, 'Account not found. Sign up again.');
  await redis.del([otpKey(email), attemptsKey(email)]);
  await invalidateUser(user._id);

  if (user.isBanned) throw new AppError(403, 'This account has been banned', { code: 'BANNED' });

  const token = signToken(user._id);
  setAuthCookie(res, token);
  res.json({ token, user: toSessionUser(user) });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  // Same response either way so the endpoint cannot be used to discover accounts.
  if (user && !user.isVerified) await issueOtp(email);
  res.json({ message: 'If that email is waiting for verification, a new code is on its way.' });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !valid) throw new AppError(401, 'Email or password is incorrect');

  if (!user.isVerified) {
    throw new AppError(403, 'Verify your college email to continue', { code: 'EMAIL_NOT_VERIFIED' });
  }
  if (user.isBanned) throw new AppError(403, 'This account has been banned', { code: 'BANNED' });

  const token = signToken(user._id);
  setAuthCookie(res, token);
  res.json({ token, user: toSessionUser(user) });
});

/** One-click login as a demo account (only when DEMO_MODE=true). */
export const demoLogin = asyncHandler(async (req, res) => {
  const user = await nextDemoUser();
  if (!user) throw new AppError(404, 'Demo mode is not enabled on this server');
  const token = signToken(user._id);
  setAuthCookie(res, token);
  res.json({ token, user: toSessionUser(user) });
});

export const logout = asyncHandler(async (req, res) => {
  const token = extractToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, env.JWT_SECRET);
      await invalidateUser(payload.sub);
    } catch {
      /* expired or invalid token: still clear the cookie below */
    }
  }
  res.clearCookie('token', cookieOptions);
  res.json({ message: 'Logged out' });
});

export const me = (req, res) => {
  // The token is returned so a fresh tab can authenticate its socket without web storage.
  res.json({ user: req.user, token: req.token });
};
