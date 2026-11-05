import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api, { errorMessage } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';
import { useSocket } from './SocketContext.jsx';
import { useToast } from './ToastContext.jsx';

const FriendsContext = createContext(null);

/**
 * Friends, pending requests, online status and unread counts, kept live by socket events:
 *   friend-status   a friend went online/offline
 *   friend-request  someone sent me a request        friend-accepted  someone accepted mine
 *   friends-changed list changed (refetch)           dm-message       a new direct message
 */
export function FriendsProvider({ children }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();

  const [friends, setFriends] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [unread, setUnread] = useState({});
  const [loaded, setLoaded] = useState(false);

  const friendsRef = useRef([]);
  friendsRef.current = friends;
  const activeThread = useRef(null);

  const refreshFriends = useCallback(async () => {
    try {
      const { data } = await api.get('/friends');
      setFriends(data.friends);
    } catch {
      /* keep the previous list */
    } finally {
      setLoaded(true);
    }
  }, []);

  const refreshRequests = useCallback(async () => {
    try {
      const { data } = await api.get('/friends/requests');
      setIncoming(data.incoming);
      setOutgoing(data.outgoing);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const { data } = await api.get('/messages/unread');
      setUnread(data.unread);
    } catch {
      /* ignore */
    }
  }, []);

  const refreshAll = useCallback(() => {
    refreshFriends();
    refreshRequests();
    refreshUnread();
  }, [refreshFriends, refreshRequests, refreshUnread]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) {
      setFriends([]);
      setIncoming([]);
      setOutgoing([]);
      setUnread({});
      setLoaded(false);
      return;
    }
    refreshAll();
  }, [userId, refreshAll]);

  useEffect(() => {
    if (!socket || !userId) return undefined;

    const onConnect = () => refreshAll(); // resync presence after any (re)connect
    const onStatus = ({ userId: id, online }) => setFriends((list) => list.map((f) => (f.id === id ? { ...f, online } : f)));
    const onRequest = ({ from }) => {
      toast.info(`${from.name} sent you a friend request`);
      refreshRequests();
    };
    const onAccepted = ({ name }) => toast.success(`${name} accepted your friend request`);
    const onChanged = () => {
      refreshFriends();
      refreshRequests();
    };
    const onDM = (m) => {
      if (m.sender === userId || activeThread.current === m.sender) return;
      setUnread((u) => ({ ...u, [m.sender]: (u[m.sender] || 0) + 1 }));
      const name = friendsRef.current.find((f) => f.id === m.sender)?.name || 'A friend';
      toast.info(`New message from ${name}`);
    };

    socket.on('connect', onConnect);
    socket.on('friend-status', onStatus);
    socket.on('friend-request', onRequest);
    socket.on('friend-accepted', onAccepted);
    socket.on('friends-changed', onChanged);
    socket.on('dm-message', onDM);
    return () => {
      socket.off('connect', onConnect);
      socket.off('friend-status', onStatus);
      socket.off('friend-request', onRequest);
      socket.off('friend-accepted', onAccepted);
      socket.off('friends-changed', onChanged);
      socket.off('dm-message', onDM);
    };
  }, [socket, userId, toast, refreshAll, refreshFriends, refreshRequests]);

  /** Runs an API call, toasts the outcome, returns true/false. */
  const act = useCallback(
    async (fn, okMessage) => {
      try {
        const { data } = await fn();
        const msg = okMessage ?? data?.message;
        if (msg) toast.success(msg);
        refreshFriends();
        refreshRequests();
        return true;
      } catch (err) {
        toast.error(errorMessage(err));
        return false;
      }
    },
    [toast, refreshFriends, refreshRequests]
  );

  const sendRequest = useCallback((payload) => act(() => api.post('/friends/request', payload)), [act]);
  const acceptRequest = useCallback((id) => act(() => api.post(`/friends/requests/${id}/accept`), 'Friend added'), [act]);
  const removeRequest = useCallback((id) => act(() => api.delete(`/friends/requests/${id}`), 'Request removed'), [act]);
  const removeFriend = useCallback((id) => act(() => api.delete(`/friends/${id}`), 'Friend removed'), [act]);

  const setActiveThread = useCallback((id) => {
    activeThread.current = id;
  }, []);
  const markRead = useCallback(async (id) => {
    setUnread((u) => {
      if (!u[id]) return u;
      const { [id]: _drop, ...rest } = u;
      return rest;
    });
    try {
      await api.post(`/messages/${id}/read`);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({
      friends, incoming, outgoing, unread, loaded,
      unreadTotal: Object.values(unread).reduce((a, b) => a + b, 0),
      sendRequest, acceptRequest, removeRequest, removeFriend, setActiveThread, markRead,
    }),
    [friends, incoming, outgoing, unread, loaded, sendRequest, acceptRequest, removeRequest, removeFriend, setActiveThread, markRead]
  );
  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}

export const useFriends = () => useContext(FriendsContext);
