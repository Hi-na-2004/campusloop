import 'dotenv/config';
import path from 'node:path';

const num = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

export const env = {
  PORT: num(process.env.PORT, 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/campusloop',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  // Render sets RENDER_EXTERNAL_URL (https://<service>.onrender.com), so the deployed origin is
  // always allowed and the auth cookie gets the Secure flag without extra setup.
  CLIENT_URLS: [
    ...new Set([...list(process.env.CLIENT_URL || 'http://localhost:5173'), ...list(process.env.RENDER_EXTERNAL_URL)]),
  ],
  ALLOWED_COLLEGE_DOMAINS: process.env.ALLOWED_COLLEGE_DOMAINS || '',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: num(process.env.SMTP_PORT, 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  EMAIL_FROM: process.env.EMAIL_FROM || 'CampusLoop <no-reply@campusloop.local>',
  REPORT_BAN_THRESHOLD: 3,
  UPLOAD_DIR: path.resolve(process.env.UPLOAD_DIR || 'uploads'),
  // 'disk' (default, a shared Docker volume) or 'gridfs' (MongoDB). Use gridfs on hosts whose
  // disk is wiped on restart, such as Render's free plan.
  FILE_STORAGE: process.env.FILE_STORAGE === 'gridfs' ? 'gridfs' : 'disk',
  // Built React app to serve from the API (one service, same origin). Empty = API only.
  CLIENT_DIST: process.env.CLIENT_DIST ? path.resolve(process.env.CLIENT_DIST) : '',
  // One-click demo accounts for people without a college email (see services/demo.js).
  DEMO_MODE: process.env.DEMO_MODE === 'true',
  MAX_UPLOAD_MB: 10,
};

export const isProd = env.NODE_ENV === 'production';
/** Only mark the auth cookie `Secure` when the site is actually served over HTTPS. */
export const cookieSecure = isProd && env.CLIENT_URLS.some((u) => u.startsWith('https://'));

export function assertEnv() {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) {
    throw new Error('JWT_SECRET must be set to a random string of at least 16 characters');
  }
}
