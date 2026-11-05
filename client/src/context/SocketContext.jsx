import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_URL } from '../lib/config.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';

const SocketContext = createContext({ socket: null, connected: false });

/** Opens one authenticated socket while logged in; closes it on logout. */
export function SocketProvider({ children }) {
  const { token, setSession } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) return undefined;

    const s = io(SOCKET_URL, {
      transports: ['websocket'], // must match the server: no HTTP long-polling, no sticky sessions
      auth: { token },
      reconnectionDelayMax: 5000,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', (err) => {
      setConnected(false);
      if (err.message === 'banned') {
        toast.error('This account has been banned.');
        setSession(null, null);
      } else if (err.message === 'unauthorized') {
        toast.error('Your session ended. Log in again.');
        setSession(null, null);
      }
    });

    setSocket(s);
    return () => {
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, setSession, toast]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
