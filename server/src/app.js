import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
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
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Same-origin API and WebSocket; Google Fonts for the UI; blob:/data: for media previews.
          'connect-src': ["'self'", 'wss:'],
          'img-src': ["'self'", 'data:', 'blob:'],
          'media-src': ["'self'", 'blob:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
        },
      },
    })
  );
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

  // Single-service deploy: serve the built React app from the same origin as the API, so the
  // auth cookie stays first-party and no CORS setup is needed.
  if (env.CLIENT_DIST && fs.existsSync(path.join(env.CLIENT_DIST, 'index.html'))) {
    app.use(express.static(env.CLIENT_DIST, { index: false, maxAge: '1h' }));
    // Client routes (no file extension) get index.html; a missing /assets/x.js stays a 404.
    app.get(/^(?!\/api\/|\/socket\.io\/)(?!.*\.[a-z0-9]+$).*/i, (req, res) => {
      res.sendFile(path.join(env.CLIENT_DIST, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
