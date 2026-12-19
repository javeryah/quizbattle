import { useEffect, useState } from 'react';

const COLORS = ['var(--accent)', 'var(--accent2)', 'var(--red)', 'var(--blue)', 'var(--yellow)', 'var(--green)'];

/** Confetti burst. Change `fire` (e.g. a counter) to launch a new burst. Pure CSS, no library. */
export default function Confetti({ fire, pieces = 90 }) {
  const [bits, setBits] = useState([]);

  useEffect(() => {
    if (!fire) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    setBits(
      Array.from({ length: pieces }, (_, i) => ({
        id: `${fire}-${i}`,
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        duration: 2.2 + Math.random() * 1.6,
        color: COLORS[i % COLORS.length],
        rotate: Math.random() * 360,
        drift: (Math.random() - 0.5) * 160,
      }))
    );
    const t = setTimeout(() => setBits([]), 4600);
    return () => clearTimeout(t);
  }, [fire, pieces]);

  if (!bits.length) return null;
  return (
    <div className="confetti" aria-hidden data-testid="confetti">
      {bits.map((b) => (
        <i
          key={b.id}
          style={{
            left: `${b.left}%`,
            background: b.color,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.duration}s`,
            '--rot': `${b.rotate}deg`,
            '--drift': `${b.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
