import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from '../context/SocketContext.jsx';
import Avatar from './Avatar.jsx';
import Icon from './Icons.jsx';

const RING_MS = 30000;

/** Rings anywhere in the app when a friend calls. Dismissed if answered on another device. */
export default function IncomingCallModal() {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [call, setCall] = useState(null);

  useEffect(() => {
    if (!socket) return undefined;
    const onIncoming = (c) => setCall(c);
    const onEnded = ({ callId }) => setCall((cur) => (cur?.callId === callId ? null : cur));
    socket.on('incoming-call', onIncoming);
    socket.on('call-ended', onEnded);
    return () => {
      socket.off('incoming-call', onIncoming);
      socket.off('call-ended', onEnded);
    };
  }, [socket]);

  useEffect(() => {
    if (!call) return undefined;
    const t = setTimeout(() => setCall(null), RING_MS);
    return () => clearTimeout(t);
  }, [call]);

  if (!call) return null;

  const accept = () => {
    navigate('/chat', { state: { mode: 'answer', callId: call.callId, friendId: call.from.id, name: call.from.name } });
    setCall(null);
  };
  const decline = () => {
    socket.emit('call-reject', { callId: call.callId });
    setCall(null);
  };

  return (
    <div role="alertdialog" aria-label="Incoming call" className="fixed inset-x-0 top-0 z-50 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex max-w-md items-center gap-4 rounded-2xl border border-lamp bg-dusk p-4 shadow-2xl">
        <span className="relative">
          <span className="absolute inset-0 animate-ring rounded-full border-2 border-lamp" />
          <Avatar name={call.from.name} size={48} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{call.from.name}</p>
          <p className="text-sm text-mute">is calling you…</p>
        </div>
        <button type="button" onClick={decline} aria-label="Decline call" className="grid h-11 w-11 place-items-center rounded-full bg-ember text-night">
          <Icon name="close" />
        </button>
        <button type="button" onClick={accept} aria-label="Accept call" className="grid h-11 w-11 place-items-center rounded-full bg-ok text-night">
          <Icon name="phone" />
        </button>
      </div>
    </div>
  );
}
