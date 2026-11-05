import { logger } from '../utils/logger.js';
import { getFriendIds } from '../services/friends.js';
import { emitToUsers, userRoom } from '../services/presence.js';

async function announce(io, userId, online) {
  const friendIds = await getFriendIds(userId);
  emitToUsers(io, friendIds, 'friend-status', { userId, online });
}

/** Tells a user's friends when they come online / go offline (their last socket closes). */
export function registerPresence(io, socket) {
  const { id } = socket.data.user;

  announce(io, id, true).catch((err) => logger.warn('presence announce failed:', err.message));

  socket.on('disconnect', async () => {
    try {
      // The same person may still be connected in another tab or on another API instance.
      const remaining = await io.in(userRoom(id)).fetchSockets();
      if (remaining.length === 0) await announce(io, id, false);
    } catch (err) {
      logger.warn('presence offline announce failed:', err.message);
    }
  });
}
