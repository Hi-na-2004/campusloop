import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { errorMessage } from '../lib/api.js';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useWebRTC } from '../hooks/useWebRTC.js';
import VideoTile from '../components/VideoTile.jsx';
import ChatPanel from '../components/ChatPanel.jsx';
import ReportModal from '../components/ReportModal.jsx';
import Button from '../components/Button.jsx';
import Spinner from '../components/Spinner.jsx';
import Icon from '../components/Icons.jsx';

const CONNECT_TIMEOUT_MS = 25000;
const DISCONNECTED_GRACE_MS = 15000;
const AUTO_REQUEUE_DELAY_MS = 1500;

const CALL_FAILURES = {
  offline: 'They just went offline.',
  'not-friends': 'You can only call your friends.',
  expired: 'That call is no longer available.',
  'caller-gone': 'The caller hung up before you answered.',
  invalid: 'That call could not be placed.',
};

const formatDuration = (total) => {
  const h = Math.floor(total / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
};

function CircleButton({ label, onClick, active = true, tone = 'neutral', children, badge, disabled }) {
  const tones = {
    neutral: active ? 'bg-dusk text-chalk hover:bg-line' : 'bg-ember text-night hover:bg-[#ff8a8a]',
    primary: 'bg-lamp text-night hover:bg-[#ffc872]',
    danger: 'bg-ember text-night hover:bg-[#ff8a8a]',
    success: 'bg-ok text-night',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`relative grid h-12 w-12 place-items-center rounded-full transition-colors disabled:opacity-40 sm:h-14 sm:w-14 ${tones[tone]}`}
    >
      {children}
      {badge > 0 && (
        <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-xs font-bold text-night">{badge}</span>
      )}
    </button>
  );
}

export default function VideoChat() {
  const { socket, connected } = useSocket();
  const navigate = useNavigate();
  const toast = useToast();
  const { state } = useLocation();
  // random: Omegle-style matching | call: I am calling a friend | answer: I accepted a friend's call
  const mode = state?.mode === 'call' || state?.mode === 'answer' ? state.mode : 'random';
  const friendName = state?.name;
  const exitPath = mode === 'random' ? '/home' : '/friends';

  const rtc = useWebRTC(socket);
  const { startMedia, stopMedia, closePeer, beginCall, localStream, connectionState } = rtc;

  // starting | searching | calling | connecting | connected | partner-left | failed | reconnecting
  const [phase, setPhase] = useState('starting');
  const [partner, setPartner] = useState(null);
  const [messages, setMessages] = useState([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [autoRequeue, setAutoRequeue] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [friendRequested, setFriendRequested] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;
  const phaseRef = useRef('starting');
  phaseRef.current = phase;
  const callIdRef = useRef(null);
  const startedRef = useRef(false);
  const wasConnectedRef = useRef(false);

  const hasMedia = Boolean(localStream);

  // 1. Camera + mic. startMedia/stopMedia are generation-guarded, so StrictMode's
  //    mount/unmount/mount in dev cannot leak a camera stream.
  useEffect(() => {
    startMedia();
    return () => stopMedia();
  }, [startMedia, stopMedia]);

  // 2. Leaving the page (any route change) hangs up and releases everything.
  useEffect(
    () => () => {
      if (phaseRef.current === 'calling' && callIdRef.current) socket?.emit('call-cancel', { callId: callIdRef.current });
      socket?.emit('leave');
      closePeer();
    },
    [socket, closePeer]
  );

  // 3. Start once media and socket are ready.
  useEffect(() => {
    if (!socket || !connected || !hasMedia) return;
    wasConnectedRef.current = true;

    if (mode === 'random') {
      // Runs again after a reconnect: the server forgets us when the socket drops.
      setPhase('searching');
      socket.emit('find-partner');
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;

    if (mode === 'call' && state?.friendId) {
      setPhase('calling');
      socket.emit('call-friend', { friendId: state.friendId });
    } else if (mode === 'answer' && state?.callId) {
      setPhase('connecting');
      socket.emit('call-accept', { callId: state.callId });
    } else {
      navigate('/friends', { replace: true });
    }
  }, [socket, connected, hasMedia, mode, state, navigate]);

  // 4. Lost the server connection mid-session.
  useEffect(() => {
    if (!socket || connected || !hasMedia || !wasConnectedRef.current) return;
    closePeer();
    setPartner(null);
    if (mode === 'random') {
      setPhase('reconnecting');
    } else {
      toast.error('Connection to the server was lost.');
      navigate(exitPath, { replace: true });
    }
  }, [socket, connected, hasMedia, mode, closePeer, toast, navigate, exitPath]);

  // 5. Server events.
  useEffect(() => {
    if (!socket) return undefined;

    const onWaiting = () => setPhase((p) => (p === 'connecting' || p === 'connected' ? p : 'searching'));
    const onRinging = ({ callId }) => {
      callIdRef.current = callId;
    };
    const onMatched = ({ roomId, initiator, partnerName, partnerId, kind }) => {
      closePeer(); // never carry a connection over to a new partner
      callIdRef.current = null;
      setPartner({ roomId, name: partnerName, id: partnerId, kind });
      setMessages([]);
      setUnread(0);
      setFriendRequested(false);
      setPhase('connecting');
      beginCall({ initiator });
    };
    const onPartnerLeft = () => {
      closePeer();
      setPhase('partner-left');
    };
    const onDeclined = ({ name }) => {
      toast.info(`${name} declined the call.`);
      navigate('/friends', { replace: true });
    };
    const onCallFailed = ({ reason }) => {
      toast.error(CALL_FAILURES[reason] || 'The call failed.');
      navigate(exitPath, { replace: true });
    };
    const onChat = ({ text, ts }) => {
      setMessages((m) => [...m, { id: `${ts}-${m.length}`, mine: false, text, ts }]);
      if (!chatOpenRef.current) setUnread((u) => u + 1);
    };
    const onThrottled = () => toast.info('You are sending messages too fast.');

    socket.on('waiting', onWaiting);
    socket.on('call-ringing', onRinging);
    socket.on('matched', onMatched);
    socket.on('partner-left', onPartnerLeft);
    socket.on('call-declined', onDeclined);
    socket.on('call-failed', onCallFailed);
    socket.on('chat-message', onChat);
    socket.on('chat-throttled', onThrottled);
    return () => {
      socket.off('waiting', onWaiting);
      socket.off('call-ringing', onRinging);
      socket.off('matched', onMatched);
      socket.off('partner-left', onPartnerLeft);
      socket.off('call-declined', onDeclined);
      socket.off('call-failed', onCallFailed);
      socket.off('chat-message', onChat);
      socket.off('chat-throttled', onThrottled);
    };
  }, [socket, closePeer, beginCall, toast, navigate, exitPath]);

  // 6. WebRTC state -> UI phase.
  useEffect(() => {
    if (connectionState === 'connected') setPhase((p) => (p === 'connecting' ? 'connected' : p));
    if (connectionState === 'failed') setPhase((p) => (p === 'connecting' || p === 'connected' ? 'failed' : p));
  }, [connectionState]);

  // A brief 'disconnected' often heals itself; if it lasts, treat the call as dropped.
  useEffect(() => {
    if (connectionState !== 'disconnected') return undefined;
    const t = setTimeout(() => setPhase((p) => (p === 'connected' ? 'failed' : p)), DISCONNECTED_GRACE_MS);
    return () => clearTimeout(t);
  }, [connectionState]);

  // Call timer.
  useEffect(() => {
    if (phase !== 'connected') {
      setElapsed(0);
      return undefined;
    }
    const startedAt = Date.now();
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const findNext = useCallback(() => {
    if (!socket) return;
    closePeer();
    setPartner(null);
    setMessages([]);
    setUnread(0);
    setPhase('searching');
    socket.emit('skip');
  }, [socket, closePeer]);

  // 7. A match that never produces media: move on instead of hanging.
  useEffect(() => {
    if (phase !== 'connecting') return undefined;
    const t = setTimeout(() => {
      if (mode === 'random') {
        toast.error('Could not connect to that person. Finding someone else.');
        findNext();
      } else {
        toast.error('Could not connect the call.');
        navigate(exitPath, { replace: true });
      }
    }, CONNECT_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [phase, mode, findNext, toast, navigate, exitPath]);

  // 8. Optional automatic re-queue after a random partner leaves.
  useEffect(() => {
    if (mode !== 'random' || phase !== 'partner-left' || !autoRequeue) return undefined;
    const t = setTimeout(findNext, AUTO_REQUEUE_DELAY_MS);
    return () => clearTimeout(t);
  }, [mode, phase, autoRequeue, findNext]);

  const sendMessage = (text) => {
    socket.emit('chat-message', { text });
    setMessages((m) => [...m, { id: `me-${Date.now()}-${m.length}`, mine: true, text, ts: Date.now() }]);
  };

  const addFriend = async () => {
    try {
      const { data } = await api.post('/friends/request', { userId: partner.id });
      setFriendRequested(true);
      toast.success(data.message);
    } catch (err) {
      toast.error(errorMessage(err));
      if (err.response?.status === 409) setFriendRequested(true);
    }
  };

  const cancelCall = () => {
    if (callIdRef.current) socket.emit('call-cancel', { callId: callIdRef.current });
    callIdRef.current = null;
    navigate('/friends');
  };

  const leave = () => navigate(exitPath);
  const openChat = () => {
    setChatOpen(true);
    setUnread(0);
  };

  const inCall = phase === 'connecting' || phase === 'connected';
  const uiPhase = rtc.mediaError ? 'media-error' : !hasMedia ? 'starting' : phase;
  const who = partner?.name || friendName || 'your partner';

  const overlay = {
    starting: { spin: true, title: hasMedia ? 'Connecting…' : 'Starting your camera…', body: hasMedia ? null : 'Allow camera and microphone access when your browser asks.' },
    searching: { pulse: true, title: 'Searching for a student…', body: 'Looking for another verified student who is online.' },
    calling: { pulse: true, title: `Calling ${friendName || 'your friend'}…`, body: 'Waiting for them to answer.', cancel: true },
    connecting: { spin: true, title: `Connecting to ${who}…`, body: null },
    reconnecting: { spin: true, title: 'Reconnecting…', body: 'The connection to the server dropped. Hold on.' },
  }[uiPhase];

  return (
    <div className="flex h-[100dvh] flex-col bg-night md:flex-row">
      <section className="relative flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1 overflow-hidden bg-deep">
          <VideoTile stream={rtc.remoteStream} className={`h-full w-full object-cover ${uiPhase === 'connected' ? '' : 'invisible'}`} />

          {partner && uiPhase === 'connected' && (
            <>
              <p className="absolute left-3 top-3 rounded-full bg-night/70 px-3 py-1.5 text-sm font-semibold backdrop-blur">{partner.name}</p>
              <p
                className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-night/70 px-3 py-1.5 font-mono text-sm tabular-nums backdrop-blur"
                aria-label="Call duration"
              >
                {formatDuration(elapsed)}
              </p>
              {mode === 'random' && (
                <button
                  type="button"
                  onClick={addFriend}
                  disabled={friendRequested}
                  className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-night/70 px-3 py-1.5 text-sm font-semibold backdrop-blur disabled:text-mute"
                >
                  <Icon name={friendRequested ? 'check' : 'userPlus'} size={16} />
                  {friendRequested ? 'Request sent' : 'Add friend'}
                </button>
              )}
            </>
          )}

          {overlay && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                {overlay.pulse ? (
                  <div className="relative mx-auto mb-6 h-20 w-20">
                    <span className="absolute inset-0 animate-ring rounded-full border-2 border-lamp" />
                    <span className="absolute inset-0 animate-ring rounded-full border-2 border-lamp [animation-delay:1.1s]" />
                    <span className="absolute inset-6 rounded-full bg-lamp" />
                  </div>
                ) : (
                  <Spinner size={36} className="mx-auto mb-5 text-lamp" />
                )}
                <h1 className="text-2xl font-bold">{overlay.title}</h1>
                {overlay.body && <p className="mx-auto mt-2 max-w-xs text-mute">{overlay.body}</p>}
                {overlay.cancel && <Button variant="ghost" onClick={cancelCall} className="mt-6">Cancel call</Button>}
              </div>
            </div>
          )}

          {uiPhase === 'partner-left' && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              {mode === 'random' ? (
                <div>
                  <h1 className="text-2xl font-bold">Your partner left</h1>
                  <p className="mt-2 text-mute">Ready for someone new?</p>
                  <Button onClick={findNext} className="mt-5">Find next student</Button>
                  <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 text-sm text-mute">
                    <input type="checkbox" checked={autoRequeue} onChange={(e) => setAutoRequeue(e.target.checked)} className="accent-[#FFB84D]" />
                    Find the next student automatically
                  </label>
                </div>
              ) : (
                <div>
                  <h1 className="text-2xl font-bold">Call ended</h1>
                  <p className="mt-2 text-mute">{who} hung up.</p>
                  <Button onClick={leave} className="mt-5">Back to friends</Button>
                </div>
              )}
            </div>
          )}

          {uiPhase === 'failed' && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <h1 className="text-2xl font-bold">The call dropped</h1>
                <p className="mt-2 max-w-xs text-mute">The connection failed. A TURN server helps on strict networks.</p>
                {mode === 'random' ? (
                  <Button onClick={findNext} className="mt-5">Find next student</Button>
                ) : (
                  <Button onClick={leave} className="mt-5">Back to friends</Button>
                )}
              </div>
            </div>
          )}

          {uiPhase === 'media-error' && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <h1 className="text-2xl font-bold">We cannot use your camera</h1>
                <p className="mx-auto mt-2 max-w-sm text-mute">{rtc.mediaError}</p>
                <div className="mt-5 flex justify-center gap-3">
                  <Button onClick={startMedia}>Try again</Button>
                  <Button variant="ghost" onClick={leave}>Back</Button>
                </div>
              </div>
            </div>
          )}

          {/* Picture-in-picture self view */}
          {hasMedia && (
            <div className="absolute bottom-3 right-3 h-32 w-24 overflow-hidden rounded-2xl border-2 border-line bg-deep shadow-xl sm:h-40 sm:w-32">
              <VideoTile stream={rtc.localStream} muted mirrored className={`h-full w-full object-cover ${rtc.camOn ? '' : 'invisible'}`} />
              {!rtc.camOn && <div className="absolute inset-0 grid place-items-center text-xs text-mute">Camera off</div>}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 border-t border-line bg-night px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-4">
          <CircleButton label={rtc.micOn ? 'Mute microphone' : 'Unmute microphone'} onClick={rtc.toggleMic} active={rtc.micOn}>
            <Icon name={rtc.micOn ? 'mic' : 'micOff'} />
          </CircleButton>
          <CircleButton label={rtc.camOn ? 'Turn camera off' : 'Turn camera on'} onClick={rtc.toggleCamera} active={rtc.camOn}>
            <Icon name={rtc.camOn ? 'video' : 'videoOff'} />
          </CircleButton>
          {mode === 'random' && (
            <CircleButton label="Skip to next student" onClick={findNext} tone="primary">
              <Icon name="next" />
            </CircleButton>
          )}
          <CircleButton label="Report this person" onClick={() => setReportOpen(true)} active>
            <span className={inCall ? '' : 'opacity-40'}><Icon name="flag" /></span>
          </CircleButton>
          <span className="md:hidden">
            <CircleButton label="Open chat" onClick={openChat} badge={unread}>
              <Icon name="chat" />
            </CircleButton>
          </span>
          <CircleButton label={mode === 'random' ? 'Leave' : 'End call'} onClick={leave} tone="danger">
            <Icon name="leave" />
          </CircleButton>
        </div>
      </section>

      {/* Chat: sidebar on desktop, slide-up sheet on mobile */}
      <aside
        className={`${chatOpen ? 'fixed inset-x-0 bottom-0 z-30 h-[65dvh] rounded-t-2xl border-t border-line' : 'hidden'} overflow-hidden md:static md:z-auto md:flex md:h-auto md:w-[360px] md:shrink-0 md:rounded-none md:border-l md:border-t-0`}
      >
        <div className="h-full w-full">
          <ChatPanel
            messages={messages}
            onSend={sendMessage}
            disabled={uiPhase !== 'connected'}
            partnerName={partner?.name}
            onClose={() => setChatOpen(false)}
          />
        </div>
      </aside>

      {reportOpen && partner && (
        <ReportModal
          partner={partner}
          onClose={() => setReportOpen(false)}
          onReported={() => {
            setReportOpen(false);
            if (mode === 'random') findNext();
            else leave();
          }}
        />
      )}
      {reportOpen && !partner && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4" onClick={() => setReportOpen(false)}>
          <div className="max-w-sm rounded-2xl border border-line bg-dusk p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <p>You can report someone while you are connected with them.</p>
            <Button className="mt-4" onClick={() => setReportOpen(false)}>Got it</Button>
          </div>
        </div>
      )}
    </div>
  );
}
