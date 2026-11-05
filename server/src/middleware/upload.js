import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

// Allow-list of types. The stored file name is random and its extension comes from THIS map,
// never from the client's file name, so path tricks and double extensions cannot happen.
export const ALLOWED_TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

try {
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
} catch (err) {
  logger.error(`cannot create upload dir ${env.UPLOAD_DIR}:`, err.message);
}

export const uploadSingle = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, env.UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED_TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) =>
    ALLOWED_TYPES[file.mimetype]
      ? cb(null, true)
      : cb(new AppError(415, 'That file type is not allowed. Use an image, PDF or text file.')),
}).single('file');

const startsWith = (buf, ...bytes) => bytes.every((b, i) => buf[i] === b);
const ascii = (buf, from, to) => buf.subarray(from, to).toString('ascii');

// The mime type sent by the browser is client-controlled, so check the real file header too.
const SIGNATURES = {
  'image/png': (b) => startsWith(b, 0x89, 0x50, 0x4e, 0x47),
  'image/jpeg': (b) => startsWith(b, 0xff, 0xd8, 0xff),
  'image/gif': (b) => ascii(b, 0, 3) === 'GIF',
  'image/webp': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'application/pdf': (b) => ascii(b, 0, 4) === '%PDF',
  'text/plain': (b) => !b.includes(0),
};

export async function matchesSignature(filePath, mime) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(512);
    const { bytesRead } = await handle.read(buf, 0, 512, 0);
    return bytesRead > 0 && SIGNATURES[mime](buf.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}
