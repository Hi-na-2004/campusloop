import { logger } from '../utils/logger.js';
import { getPartner } from './matchmaking.js';

const isSdp = (sdp, type) => sdp && typeof sdp === 'object' && sdp.type === type && typeof sdp.sdp === 'string';
const isCandidate = (c) => c && typeof c === 'object' && typeof c.candidate === 'string';

/**
 * Relays WebRTC signaling to the current partner only. The target comes from the
 * server-side pairing (never from the client), and the roomId is attached by the server,
 * so late messages from an old partner can never reach a new one.
 */
export function registerSignaling(io, socket) {
  const relay = (event, validate, pick) => async (payload) => {
    try {
      if (!payload || !validate(payload)) return;
      const link = await getPartner(socket.id);
      if (!link) return;
      io.to(link.partnerId).emit(event, { ...pick(payload), roomId: link.roomId });
    } catch (err) {
      logger.error(`socket "${event}" relay failed:`, err.message);
    }
  };

  socket.on('offer', relay('offer', (p) => isSdp(p.sdp, 'offer'), (p) => ({ sdp: { type: 'offer', sdp: p.sdp.sdp } })));
  socket.on('answer', relay('answer', (p) => isSdp(p.sdp, 'answer'), (p) => ({ sdp: { type: 'answer', sdp: p.sdp.sdp } })));
  socket.on(
    'ice-candidate',
    relay('ice-candidate', (p) => isCandidate(p.candidate), (p) => ({ candidate: p.candidate }))
  );
}
