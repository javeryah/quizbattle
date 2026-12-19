import { useEffect, useState } from 'react';
import { play } from '../sound.js';

/** Circular countdown. endsAt/serverNow come from the server; we correct for clock skew. */
export default function Countdown({ endsAt, serverNow, timeLimit, size = 88 }) {
  const [localEnd] = useState(() => Date.now() + (endsAt - (serverNow || Date.now())));
  const [left, setLeft] = useState(() => Math.max(0, localEnd - Date.now()));

  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, localEnd - Date.now())), 100);
    return () => clearInterval(t);
  }, [localEnd]);

  const seconds = Math.ceil(left / 1000);

  useEffect(() => {
    if (seconds > 0 && seconds <= 5) play('tick');
  }, [seconds]);
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const frac = timeLimit ? left / (timeLimit * 1000) : 0;

  return (
    <div className={`countdown ${seconds <= 5 ? 'urgent' : ''}`} style={{ width: size, height: size }} data-testid="countdown">
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} className="track" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="bar"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span style={{ fontSize: size * 0.32 }}>{seconds}</span>
    </div>
  );
}
