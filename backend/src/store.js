// Game state lives in Redis so every backend replica (Kubernetes pod) sees the same game.
//
//   game:{code}              -> JSON meta (quiz, status, current question, host token)
//   game:{code}:players      -> hash  playerId -> JSON {name, score, streak}
//   game:{code}:names        -> set   lower-cased names (keeps names unique)
//   game:{code}:answers:{i}  -> hash  playerId -> JSON {choice, at}   (HSETNX = one answer only)
const { createClient } = require('redis');
const config = require('./config');

const TTL = config.gameTtlSeconds;
const client = createClient({ url: config.redisUrl });
client.on('error', (err) => console.error('[redis]', err.message));

const k = {
  meta: (c) => `game:${c}`,
  players: (c) => `game:${c}:players`,
  names: (c) => `game:${c}:names`,
  answers: (c, i) => `game:${c}:answers:${i}`,
};

async function connect() {
  if (!client.isOpen) await client.connect();
  return client;
}

async function createGame(meta) {
  // NX = fail if the code already exists (caller retries with a new code)
  const ok = await client.set(k.meta(meta.code), JSON.stringify(meta), { NX: true, EX: TTL });
  return ok === 'OK';
}

async function getGame(code) {
  const raw = await client.get(k.meta(code));
  return raw ? JSON.parse(raw) : null;
}

async function saveGame(meta) {
  await client.set(k.meta(meta.code), JSON.stringify(meta), { EX: TTL });
}

async function addPlayer(code, playerId, name) {
  const existing = await client.hGet(k.players(code), playerId);
  if (existing) return { ok: true, rejoined: true, player: JSON.parse(existing) };
  const added = await client.sAdd(k.names(code), name.toLowerCase());
  if (added === 0) return { ok: false, error: 'That name is already taken in this game' };
  const player = { name, score: 0, streak: 0 };
  await client.hSet(k.players(code), playerId, JSON.stringify(player));
  await Promise.all([client.expire(k.players(code), TTL), client.expire(k.names(code), TTL)]);
  return { ok: true, rejoined: false, player };
}

async function removePlayer(code, playerId) {
  const raw = await client.hGet(k.players(code), playerId);
  if (!raw) return;
  const { name } = JSON.parse(raw);
  await client.hDel(k.players(code), playerId);
  await client.sRem(k.names(code), name.toLowerCase());
}

async function getPlayers(code) {
  const raw = await client.hGetAll(k.players(code));
  const players = {};
  for (const [id, json] of Object.entries(raw)) players[id] = JSON.parse(json);
  return players;
}

async function savePlayers(code, players) {
  const entries = Object.entries(players);
  if (!entries.length) return;
  const flat = {};
  for (const [id, p] of entries) flat[id] = JSON.stringify(p);
  await client.hSet(k.players(code), flat);
  await client.expire(k.players(code), TTL);
}

/** Returns false if this player already answered this question. */
async function recordAnswer(code, index, playerId, choice, at) {
  const key = k.answers(code, index);
  const ok = await client.hSetNX(key, playerId, JSON.stringify({ choice, at }));
  await client.expire(key, TTL);
  return ok === 1 || ok === true;
}

async function countAnswers(code, index) {
  return client.hLen(k.answers(code, index));
}

async function getAnswers(code, index) {
  const raw = await client.hGetAll(k.answers(code, index));
  const answers = {};
  for (const [id, json] of Object.entries(raw)) answers[id] = JSON.parse(json);
  return answers;
}

/** Returns true only for the first caller — used so a question is scored exactly once,
 *  even if two pods try to reveal it at the same moment. */
async function lockOnce(name, ttl = TTL) {
  const ok = await client.set(`lock:${name}`, '1', { NX: true, EX: ttl });
  return ok === 'OK';
}

// Active games tracked in a sorted set (score = last activity time) so all pods agree.
async function markActive(code) {
  await client.zAdd('games:active', { score: Date.now(), value: code });
}

async function markFinished(code) {
  await client.zRem('games:active', code);
  await client.expire(k.meta(code), 15 * 60); // keep finished game around for 15 min
}

async function activeGameCount() {
  await client.zRemRangeByScore('games:active', 0, Date.now() - TTL * 1000);
  return client.zCard('games:active');
}

async function ping() {
  return client.ping();
}

module.exports = {
  client,
  connect,
  createGame,
  getGame,
  saveGame,
  addPlayer,
  removePlayer,
  getPlayers,
  savePlayers,
  recordAnswer,
  countAnswers,
  getAnswers,
  lockOnce,
  markActive,
  markFinished,
  activeGameCount,
  ping,
};
