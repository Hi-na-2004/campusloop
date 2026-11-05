import { logger } from '../utils/logger.js';
import { getPartner } from './matchmaking.js';

const MAX_LENGTH = 1000;
const BURST_LIMIT = 8; // messages
const BURST_WINDOW_MS = 10_000;

export function registerChat(io, socket) {
  let recent = []; // timestamps of this socket's latest messages (per-connection throttle)

  socket.on('chat-message', async (payload) => {
    try {
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
      if (!text) return;

      const now = Date.now();
      recent = recent.filter((t) => now - t < BURST_WINDOW_MS);
      if (recent.length >= BURST_LIMIT) {
        socket.emit('chat-throttled');
        return;
      }
      recent.push(now);

      const link = await getPartner(socket.id);
      if (!link) return;
      io.to(link.partnerId).emit('chat-message', { text: text.slice(0, MAX_LENGTH), ts: now, roomId: link.roomId });
    } catch (err) {
      logger.error('socket "chat-message" failed:', err.message);
    }
  });
}
