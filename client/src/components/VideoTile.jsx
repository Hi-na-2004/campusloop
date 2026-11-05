import { useEffect, useRef } from 'react';

/** <video> bound to a MediaStream. Local previews are muted (no echo) and mirrored. */
export default function VideoTile({ stream, muted = false, mirrored = false, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream || null;
    if (stream) el.play().catch(() => {}); // autoplay can be refused until the user interacts
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`${mirrored ? '-scale-x-100' : ''} ${className}`}
    />
  );
}
