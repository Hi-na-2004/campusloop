// Shows the one-click demo login (the server must also run with DEMO_MODE=true).
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export const API_URL = import.meta.env.VITE_API_URL || '/api';
// undefined => socket.io-client connects to the page's own origin
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

const turnUrls = (import.meta.env.VITE_TURN_URL || '')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);

export const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ...(turnUrls.length
    ? [
        {
          urls: turnUrls,
          username: import.meta.env.VITE_TURN_USERNAME || undefined,
          credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
        },
      ]
    : []),
];
