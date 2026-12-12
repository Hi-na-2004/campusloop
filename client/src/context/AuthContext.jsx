import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { setUnauthorizedHandler } from '../lib/api.js';
import { useToast } from './ToastContext.jsx';

const AuthContext = createContext(null);

/**
 * Session = httpOnly cookie (survives reloads, invisible to scripts).
 * The JWT string is kept in memory only, because Socket.IO needs it in the handshake.
 * After a reload, GET /auth/me restores both from the cookie.
 */
export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const setSession = useCallback((nextUser, nextToken) => {
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/auth/me')
      .then(({ data }) => !cancelled && setSession(data.user, data.token))
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [setSession]);

  useEffect(() => {
    setUnauthorizedHandler((code) => {
      setSession(null, null);
      toast.error(code === 'BANNED' ? 'This account has been banned.' : 'Your session ended. Log in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [setSession, toast]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password });
      setSession(data.user, data.token);
      return data.user;
    },
    [setSession]
  );

  const demoLogin = useCallback(async () => {
    const { data } = await api.post('/auth/demo');
    setSession(data.user, data.token);
    return data.user;
  }, [setSession]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* clear local state regardless */
    }
    setSession(null, null);
  }, [setSession]);

  const value = useMemo(
    () => ({ user, token, loading, login, demoLogin, logout, setSession }),
    [user, token, loading, login, demoLogin, logout, setSession]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
