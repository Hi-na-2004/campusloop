import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getCachedUser } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';
import { registerMatchmaking } from './matchmaking.js';
import { registerSignaling } from './signaling.js';
import { registerChat } from './chat.js';
import { registerCalls } from './calls.js';
import { registerPresence } from './presence.js';

let ioInstance = null;
export const getIO = () => ioInstance;

export function initSockets(httpServer, { pub, sub }) {
  const io = new Server(httpServer, {
    // WebSocket only: a socket is one long-lived TCP connection, so no sticky sessions are
    // needed behind the load balancer (HTTP long-polling is what requires stickiness).
    transports: ['websocket'],
    cors: { origin: env.CLIENT_URLS, credentials: true },
    maxHttpBufferSize: 1e5, // SDP blobs are a few KB; 100 KB is plenty
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  // The Redis adapter fans out io.to(...).emit(), fetchSockets(), disconnectSockets() etc.
  // across every API instance, so a socket on instance A can be paired with one on instance B.
  io.adapter(createAdapter(pub, sub));

  io.use(async (socket, next) => {
    try {
      const raw = socket.handshake.auth?.token ?? socket.handshake.query?.token; // query: load-test fallback
      const token = Array.isArray(raw) ? raw[0] : raw;
      if (!token) return next(new Error('unauthorized'));

      let payload;
      try {
        payload = jwt.verify(String(token), env.JWT_SECRET);
      } catch {
        return next(new Error('unauthorized'));
      }

      const user = await getCachedUser(payload.sub);
      if (!user || !user.isVerified) return next(new Error('unauthorized'));
      if (user.isBanned) return next(new Error('banned'));

      socket.data.user = { id: user.id, name: user.name };
      next();
    } catch (err) {
      logger.error('socket auth failed:', err.message);
      next(new Error('server_error'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`); // lets the server target / kick all of a user's sockets
    registerMatchmaking(io, socket);
    registerSignaling(io, socket);
    registerChat(io, socket);
    registerCalls(io, socket);
    registerPresence(io, socket);
  });

  ioInstance = io;
  return io;
}
