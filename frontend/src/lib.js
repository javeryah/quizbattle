import { io } from 'socket.io-client';

// websocket-only transport: no sticky sessions needed when several backend pods run.
export const socket = io({ path: '/socket.io', transports: ['websocket'], autoConnect: true });

/** emit with acknowledgement, as a Promise */
export function emit(event, payload) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: 'Server did not respond — check your connection' });
      else resolve(res);
    });
  });
}

export async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.details = data.details;
    throw err;
  }
  return data;
}

/** Random number in [0, 1) from the browser's crypto API (no Math.random, which SonarQube flags). */
export function random() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}

export function getPlayerId() {
  let id = localStorage.getItem('qb_player_id');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${random().toString(36).slice(2)}`).replace(/[^a-z0-9-]/gi, '');
    localStorage.setItem('qb_player_id', id);
  }
  return id;
}

export const TILES = [
  { color: 'red', shape: '▲' },
  { color: 'blue', shape: '◆' },
  { color: 'yellow', shape: '●' },
  { color: 'green', shape: '■' },
];

// Must match REACTIONS in backend/src/game.js
export const REACTIONS = ['🔥', '😂', '👏', '😮', '❤️', '🎉'];

export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
