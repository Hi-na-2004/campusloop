const EMOJIS = [
  '😀','😁','😂','🤣','😊','😍','😘','😎','🤩','🥳','😅','😉',
  '🙂','🤔','😴','😭','😡','🥺','😇','🤗','🙌','👏','👍','👎',
  '🙏','💪','👋','🤝','✌️','🤞','❤️','💔','🔥','✨','🎉','💯',
  '📚','☕','🍕','🎮','🎵','⚽','🏏','🚀','🌟','😋','🤯','😬',
];

export default function EmojiPicker({ onPick, onClose }) {
  return (
    <div
      role="dialog"
      aria-label="Emoji picker"
      className="absolute bottom-full left-0 z-20 mb-2 grid w-64 grid-cols-8 gap-1 rounded-2xl border border-line bg-dusk p-2 shadow-2xl"
    >
      {EMOJIS.map((e) => (
        <button
          key={e}
          type="button"
          onClick={() => {
            onPick(e);
            onClose?.();
          }}
          className="grid h-8 w-8 place-items-center rounded-lg text-lg hover:bg-line"
        >
          {e}
        </button>
      ))}
    </div>
  );
}
