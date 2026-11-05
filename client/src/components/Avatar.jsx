/** Initial-letter avatar with an optional online dot. */
export default function Avatar({ name = '?', online, size = 44 }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span
        className="grid h-full w-full place-items-center rounded-full bg-line font-display font-bold text-chalk"
        style={{ fontSize: size * 0.42 }}
      >
        {name.trim().charAt(0).toUpperCase()}
      </span>
      {online !== undefined && (
        <span
          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-dusk ${online ? 'bg-ok' : 'bg-mute/50'}`}
          title={online ? 'Online' : 'Offline'}
        />
      )}
    </span>
  );
}
