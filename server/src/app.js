import os from 'node:os';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { env } from './config/env.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import reportRoutes from './routes/report.routes.js';
import healthRoutes from './routes/health.routes.js';
import friendRoutes from './routes/friend.routes.js';
import messageRoutes from './routes/message.routes.js';
import fileRoutes from './routes/file.routes.js';

const hostname = os.hostname();

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // one proxy hop (nginx): req.ip is the real client for rate limiting

  app.use((req, res, next) => {
    res.set('X-Instance', hostname); // makes load balancing visible when running --scale api=3
    next();
  });
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_URLS, credentials: true }));
  app.use(compression());
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  app.use('/api', apiLimiter);

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/friends', friendRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/files', fileRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
