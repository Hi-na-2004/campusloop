import { useEffect, useRef, useState } from 'react';
import EmojiPicker from './EmojiPicker.jsx';
import Icon from './Icons.jsx';

export default function ChatPanel({ messages, onSend, disabled, partnerName, onClose }) {
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const submit = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-dusk">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-lg font-bold">Chat</h2>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close chat" className="rounded-lg p-1 text-mute hover:text-chalk md:hidden">
            <Icon name="close" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <p className="pt-6 text-center text-sm text-mute">
            {disabled ? 'Messages appear here once you are connected.' : `Say hi to ${partnerName || 'your partner'}.`}
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <p
              className={`max-w-[85%] break-words rounded-2xl px-3.5 py-2 text-sm ${
                m.mine ? 'rounded-br-md bg-lamp text-night' : 'rounded-bl-md bg-deep text-chalk'
              }`}
            >
              {m.text}
            </p>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="relative flex items-center gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {emojiOpen && <EmojiPicker onPick={(e) => setText((t) => t + e)} onClose={() => setEmojiOpen(false)} />}
        <button type="button" onClick={() => setEmojiOpen((o) => !o)} disabled={disabled} aria-label="Emoji" className="grid h-11 w-9 shrink-0 place-items-center text-mute hover:text-chalk disabled:opacity-40">
          <Icon name="smile" />
        </button>
        <input
          className="field py-2.5"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          placeholder={disabled ? 'Waiting for a partner…' : 'Type a message'}
          disabled={disabled}
          aria-label="Message"
        />
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          aria-label="Send message"
          className="grid w-12 shrink-0 place-items-center rounded-xl bg-lamp text-night transition-colors hover:bg-[#ffc872] disabled:bg-lamp/40"
        >
          <Icon name="send" size={20} />
        </button>
      </form>
    </div>
  );
}
