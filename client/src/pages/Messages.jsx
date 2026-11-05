import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../lib/api.js';
import { API_URL } from '../lib/config.js';
import Navbar from '../components/Navbar.jsx';
import Avatar from '../components/Avatar.jsx';
import EmojiPicker from '../components/EmojiPicker.jsx';
import Icon from '../components/Icons.jsx';
import Spinner from '../components/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFriends } from '../context/FriendsContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain';
const fileUrl = (a) => `${API_URL}${a.url}`;
const formatSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const formatTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

function Attachment({ a }) {
  if (a.mime.startsWith('image/')) {
    return (
      <a href={fileUrl(a)} target="_blank" rel="noreferrer">
        <img src={fileUrl(a)} alt={a.name} loading="lazy" className="max-h-64 max-w-full rounded-xl object-cover" />
      </a>
    );
  }
  return (
    <a href={fileUrl(a)} download={a.name} className="flex items-center gap-3 rounded-xl bg-night/40 px-3 py-2">
      <Icon name="file" />
      <span className="min-w-0">
        <span className="block max-w-[200px] truncate text-sm font-semibold">{a.name}</span>
        <span className="block text-xs opacity-70">{formatSize(a.size)}</span>
      </span>
      <Icon name="download" size={18} />
    </a>
  );
}

function Thread({ friend }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { setActiveThread, markRead } = useFriends();
  const toast = useToast();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [media, setMedia] = useState(null);
  const endRef = useRef(null);
  const fileRef = useRef(null);
  const stickToBottom = useRef(true);

  const append = useCallback((m) => {
    stickToBottom.current = true;
    setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
  }, []);

  // Load the latest page when the conversation changes.
  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    setMedia(null);
    setMediaOpen(false);
    setLoading(true);
    stickToBottom.current = true;
    api
      .get(`/messages/${friend.id}`)
      .then(({ data }) => {
        if (cancelled) return;
        setMessages(data.messages);
        setHasMore(data.hasMore);
      })
      .catch((err) => toast.error(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));

    setActiveThread(friend.id);
    markRead(friend.id);
    return () => {
      cancelled = true;
      setActiveThread(null);
    };
  }, [friend.id, setActiveThread, markRead, toast]);

  // Live messages from this friend (or my own, sent from another tab).
  useEffect(() => {
    if (!socket) return undefined;
    const onDM = (m) => {
      if (m.sender !== friend.id && m.recipient !== friend.id) return;
      append(m);
      if (m.sender === friend.id) markRead(friend.id);
    };
    socket.on('dm-message', onDM);
    return () => socket.off('dm-message', onDM);
  }, [socket, friend.id, append, markRead]);

  useEffect(() => {
    if (stickToBottom.current) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const loadOlder = async () => {
    stickToBottom.current = false;
    try {
      const { data } = await api.get(`/messages/${friend.id}`, { params: { before: messages[0].id } });
      setMessages((list) => [...data.messages, ...list]);
      setHasMore(data.hasMore);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const send = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      const { data } = await api.post(`/messages/${friend.id}`, { text: value });
      append(data.message);
      setText('');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error('That file is too large (10 MB max).');
    setSending(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const { data } = await api.post(`/messages/${friend.id}/attachments`, form, { timeout: 60000 });
      append(data.message);
      setMedia(null); // refetch shared media next time the panel opens
    } catch (err) {
      toast.error(errorMessage(err, 'Upload failed.'));
    } finally {
      setSending(false);
    }
  };

  const toggleMedia = async () => {
    const next = !mediaOpen;
    setMediaOpen(next);
    if (next && !media) {
      try {
        const { data } = await api.get(`/messages/${friend.id}/media`);
        setMedia(data.media);
      } catch (err) {
        toast.error(errorMessage(err));
      }
    }
  };

  const call = () => {
    if (!friend.online) return toast.info(`${friend.name} is offline right now.`);
    navigate('/chat', { state: { mode: 'call', friendId: friend.id, name: friend.name } });
  };

  let lastDay = '';
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link to="/messages" aria-label="Back to conversations" className="md:hidden"><Icon name="back" /></Link>
        <Avatar name={friend.name} online={friend.online} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{friend.name}</p>
          <p className="text-xs text-mute">{friend.online ? 'Online' : 'Offline'}</p>
        </div>
        <button type="button" onClick={toggleMedia} aria-label="Shared media" title="Shared media" className={`grid h-10 w-10 place-items-center rounded-full ${mediaOpen ? 'bg-lamp text-night' : 'bg-line'}`}>
          <Icon name="image" size={18} />
        </button>
        <button type="button" onClick={call} aria-label={`Call ${friend.name}`} title="Video call" className="grid h-10 w-10 place-items-center rounded-full bg-ok text-night">
          <Icon name="phone" size={18} />
        </button>
      </div>

      {mediaOpen && (
        <div className="absolute inset-x-0 top-[65px] z-10 max-h-[60%] overflow-y-auto border-b border-line bg-dusk p-4 shadow-xl">
          <h3 className="mb-3 font-display font-bold">Shared media and files</h3>
          {!media ? <Spinner className="text-lamp" /> : media.length === 0 ? (
            <p className="text-sm text-mute">Nothing shared yet.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {media.filter((m) => m.attachment.mime.startsWith('image/')).map((m) => (
                  <a key={m.id} href={fileUrl(m.attachment)} target="_blank" rel="noreferrer">
                    <img src={fileUrl(m.attachment)} alt={m.attachment.name} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                  </a>
                ))}
              </div>
              <ul className="mt-3 space-y-1">
                {media.filter((m) => !m.attachment.mime.startsWith('image/')).map((m) => (
                  <li key={m.id}>
                    <a href={fileUrl(m.attachment)} download={m.attachment.name} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-line">
                      <Icon name="file" size={18} />
                      <span className="min-w-0 flex-1 truncate">{m.attachment.name}</span>
                      <span className="text-xs text-mute">{formatSize(m.attachment.size)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {loading && <div className="grid place-items-center py-6 text-lamp"><Spinner /></div>}
        {hasMore && !loading && (
          <button type="button" onClick={loadOlder} className="mx-auto block text-sm font-semibold text-lamp">Load older messages</button>
        )}
        {!loading && messages.length === 0 && <p className="pt-10 text-center text-mute">No messages yet. Say hi to {friend.name}.</p>}
        {messages.map((m) => {
          const mine = m.sender === user.id;
          const label = dayLabel(m.createdAt);
          const showDay = label !== lastDay;
          lastDay = label;
          return (
            <div key={m.id}>
              {showDay && <p className="my-3 text-center text-xs text-mute">{label}</p>}
              <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] space-y-1.5 rounded-2xl px-3.5 py-2 ${mine ? 'rounded-br-md bg-lamp text-night' : 'rounded-bl-md bg-dusk'}`}>
                  {m.attachment && <Attachment a={m.attachment} />}
                  {m.text && <p className="whitespace-pre-wrap break-words text-sm">{m.text}</p>}
                  <p className={`text-right text-[10px] ${mine ? 'text-night/60' : 'text-mute'}`}>{formatTime(m.createdAt)}</p>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <form onSubmit={send} className="relative flex items-center gap-2 border-t border-line p-3">
        {emojiOpen && <EmojiPicker onPick={(e) => setText((t) => t + e)} onClose={() => setEmojiOpen(false)} />}
        <button type="button" onClick={() => setEmojiOpen((o) => !o)} aria-label="Emoji" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-mute hover:text-chalk">
          <Icon name="smile" />
        </button>
        <input ref={fileRef} type="file" accept={ACCEPT} onChange={upload} className="hidden" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={sending} aria-label="Attach a file" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-mute hover:text-chalk disabled:opacity-50">
          <Icon name="paperclip" />
        </button>
        <input className="field py-2.5" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Message" aria-label="Message" />
        <button type="submit" disabled={sending || !text.trim()} aria-label="Send" className="grid h-11 w-12 shrink-0 place-items-center rounded-xl bg-lamp text-night hover:bg-[#ffc872] disabled:bg-lamp/40">
          {sending ? <Spinner size={18} /> : <Icon name="send" size={20} />}
        </button>
      </form>
    </div>
  );
}

export default function Messages() {
  const { friendId } = useParams();
  const { friends, unread, loaded } = useFriends();
  const friend = friends.find((f) => f.id === friendId);

  return (
    <div className="flex h-[100dvh] flex-col">
      <Navbar />
      <main className="mx-auto grid min-h-0 w-full max-w-5xl flex-1 border-t border-line md:grid-cols-[300px_1fr] md:rounded-t-2xl md:border md:border-b-0">
        <aside className={`${friendId ? 'hidden md:block' : 'block'} min-h-0 overflow-y-auto border-line md:border-r`}>
          {loaded && friends.length === 0 && (
            <p className="p-6 text-sm text-mute">Add a friend to start a conversation. <Link to="/friends" className="font-semibold text-lamp">Find friends</Link></p>
          )}
          <ul>
            {friends.map((f) => (
              <li key={f.id}>
                <Link to={`/messages/${f.id}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-dusk ${f.id === friendId ? 'bg-dusk' : ''}`}>
                  <Avatar name={f.name} online={f.online} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
                  {unread[f.id] > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-xs font-bold text-night">{unread[f.id]}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        <section className={`${friendId ? 'block' : 'hidden md:block'} min-h-0`}>
          {friend ? (
            <Thread key={friend.id} friend={friend} />
          ) : (
            <div className="grid h-full place-items-center p-8 text-center text-mute">
              {friendId && loaded ? 'That person is not in your friends list.' : 'Pick a friend to see your conversation.'}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
