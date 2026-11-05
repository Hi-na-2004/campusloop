import { ZodError } from 'zod';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { isProd } from '../config/env.js';

export const notFound = (req, res, next) => next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return res.status(400).json({ status: 'error', message: details[0]?.message || 'Invalid input', details });
  }
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ status: 'error', message: err.message, ...err.extra });
  }
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooBig ? 413 : 400).json({
      status: 'error',
      message: tooBig ? 'That file is too large (10 MB max).' : 'Upload failed. Send one file in the "file" field.',
    });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ status: 'error', message: 'That record already exists' });
  }
  if (err instanceof jwt.JsonWebTokenError || err instanceof jwt.TokenExpiredError) {
    return res.status(401).json({ status: 'error', message: 'Your session has expired. Log in again.' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'error', message: 'Request body is not valid JSON' });
  }

  logger.error(`${req.method} ${req.originalUrl} ->`, err);
  res.status(500).json({
    status: 'error',
    message: isProd ? 'Something went wrong on our side' : err.message || 'Internal server error',
  });
}
