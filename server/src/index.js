import http from 'node:http';
import { env, assertEnv } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { connectRedis, createPubSubClients, disconnectRedis } from './config/redis.js';
import { allowedDomains } from './utils/collegeDomains.js';
import { createApp } from './app.js';
import { initSockets } from './sockets/index.js';
import { logger } from './utils/logger.js';

async function main() {
  assertEnv();
  if (allowedDomains.length === 0) {
    logger.warn('ALLOWED_COLLEGE_DOMAINS is empty: nobody will be able to sign up');
  }

  await connectDB();
  await connectRedis();
  const { pub, sub } = await createPubSubClients();

  const app = createApp();
  const server = http.createServer(app);
  server.keepAliveTimeout = 65_000; // longer than nginx's upstream keepalive
  const io = initSockets(server, { pub, sub });

  server.listen(env.PORT, '0.0.0.0', () => {
    logger.info(`api listening on :${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, shutting down`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    try {
      await io.close(); // disconnects sockets and closes the http server
      await Promise.allSettled([disconnectRedis(pub, sub), disconnectDB()]);
      clearTimeout(force);
      process.exit(0);
    } catch (err) {
      logger.error('error during shutdown:', err.message);
      process.exit(1);
    }
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => logger.error('unhandled rejection:', reason));
process.on('uncaughtException', (err) => {
  logger.error('uncaught exception:', err);
  process.exit(1);
});

main().catch((err) => {
  logger.error('failed to start:', err.message);
  process.exit(1);
});
