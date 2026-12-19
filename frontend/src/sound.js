// Small sound effects made with the Web Audio API (no audio files to download).
// Sounds can be switched off with the 🔊 button; the choice is remembered.

const KEY = 'qb_sound';
let ctx = null;

export const isSoundOn = () => localStorage.getItem(KEY) !== 'off';
export const setSoundOn = (on) => localStorage.setItem(KEY, on ? 'on' : 'off');

function audio() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, start, duration, type = 'sine', volume = 0.15) {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  const t = a.currentTime + start;
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(a.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

const SOUNDS = {
  tick: () => tone(880, 0, 0.07, 'square', 0.04),
  correct: () => {
    tone(660, 0, 0.12, 'triangle');
    tone(880, 0.1, 0.25, 'triangle');
  },
  wrong: () => tone(196, 0, 0.3, 'sawtooth', 0.06),
  reveal: () => tone(523, 0, 0.2, 'triangle', 0.1),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 3 ? 0.6 : 0.15, 'triangle', 0.14)),
};

export function play(name) {
  if (!isSoundOn()) return;
  try {
    SOUNDS[name]?.();
  } catch {
    /* audio not available: ignore */
  }
}
