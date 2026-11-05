/*
 * Presence without extra state: a user is online if any socket is in their `user:<id>` room.
 * fetchSockets() goes through the Redis adapter, so this is correct across all API instances
 * and cannot go stale after a crash (unlike a counter stored in Redis).
 */
export const userRoom = (id) => `user:${id}`;

/** Returns the Set of user ids (from `userIds`) that currently have a live socket. */
export async function getOnlineUserIds(io, userIds) {
  // io.in([]) would match EVERY socket, so never call it with an empty list.
  if (!io || userIds.length === 0) return new Set();
  const sockets = await io.in(userIds.map(userRoom)).fetchSockets();
  return new Set(sockets.map((s) => s.data?.user?.id).filter(Boolean));
}

export function emitToUsers(io, userIds, event, payload) {
  if (!io || userIds.length === 0) return;
  io.to(userIds.map(userRoom)).emit(event, payload);
}
