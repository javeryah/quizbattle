const { Pool } = require('pg');
const config = require('./config');
const seedQuizzes = require('./seed');

const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });

const SCHEMA = `
CREATE TABLE IF NOT EXISTS quizzes (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(120) NOT NULL,
  description VARCHAR(300) DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS questions (
  id            SERIAL PRIMARY KEY,
  quiz_id       INTEGER NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  position      INTEGER NOT NULL,
  text          VARCHAR(300) NOT NULL,
  options       JSONB NOT NULL,
  correct_index INTEGER NOT NULL,
  time_limit    INTEGER NOT NULL DEFAULT 20
);
CREATE TABLE IF NOT EXISTS game_results (
  id          SERIAL PRIMARY KEY,
  game_code   VARCHAR(10) NOT NULL,
  quiz_id     INTEGER REFERENCES quizzes(id) ON DELETE SET NULL,
  quiz_title  VARCHAR(120),
  player_name VARCHAR(40) NOT NULL,
  score       INTEGER NOT NULL,
  rank        INTEGER NOT NULL,
  played_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_results_score ON game_results(score DESC);
`;

async function init({ retries = 15, delayMs = 2000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('SELECT 1');
      break;
    } catch (err) {
      if (attempt >= retries) throw err;
      console.log(`[db] not ready (${err.code || err.message}), retry ${attempt}/${retries}…`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  // Advisory lock so several backend replicas starting together don't seed twice.
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(424242)');
    await client.query(SCHEMA);
    const { rows } = await client.query('SELECT COUNT(*)::int AS n FROM quizzes');
    if (rows[0].n === 0) {
      for (const quiz of seedQuizzes) await insertQuiz(quiz, client);
      console.log(`[db] seeded ${seedQuizzes.length} sample quizzes`);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(424242)').catch(() => {});
    client.release();
  }
}

async function insertQuiz(quiz, client = pool) {
  const { rows } = await client.query(
    'INSERT INTO quizzes (title, description) VALUES ($1, $2) RETURNING id',
    [String(quiz.title).trim(), String(quiz.description || '').trim()]
  );
  const quizId = rows[0].id;
  let pos = 0;
  for (const q of quiz.questions) {
    await client.query(
      `INSERT INTO questions (quiz_id, position, text, options, correct_index, time_limit)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [quizId, pos++, String(q.text).trim(), JSON.stringify(q.options.map((o) => String(o).trim())), Number(q.correctIndex), Number(q.timeLimit ?? 20)]
    );
  }
  return quizId;
}

async function listQuizzes() {
  const { rows } = await pool.query(`
    SELECT q.id, q.title, q.description, COUNT(qs.id)::int AS "questionCount",
           (SELECT COUNT(DISTINCT game_code)::int FROM game_results r WHERE r.quiz_id = q.id) AS "timesPlayed"
    FROM quizzes q LEFT JOIN questions qs ON qs.quiz_id = q.id
    GROUP BY q.id ORDER BY q.id`);
  return rows;
}

async function getQuiz(id, { withAnswers = false } = {}) {
  const quiz = await pool.query('SELECT id, title, description FROM quizzes WHERE id = $1', [id]);
  if (quiz.rowCount === 0) return null;
  const qs = await pool.query(
    `SELECT text, options, correct_index AS "correctIndex", time_limit AS "timeLimit"
     FROM questions WHERE quiz_id = $1 ORDER BY position`,
    [id]
  );
  const questions = qs.rows.map((q) => (withAnswers ? q : { text: q.text, options: q.options, timeLimit: q.timeLimit }));
  return { ...quiz.rows[0], questions };
}

async function saveResults(code, quizId, quizTitle, leaderboard) {
  if (!leaderboard.length) return;
  const values = [];
  const params = [];
  leaderboard.forEach((row, i) => {
    const b = i * 6;
    values.push(`($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6})`);
    params.push(code, quizId, quizTitle, row.name, row.score, row.rank);
  });
  await pool.query(
    `INSERT INTO game_results (game_code, quiz_id, quiz_title, player_name, score, rank) VALUES ${values.join(',')}`,
    params
  );
}

async function topScores(limit = 10) {
  const { rows } = await pool.query(
    `SELECT player_name AS name, score, quiz_title AS quiz, played_at AS "playedAt"
     FROM game_results ORDER BY score DESC, played_at ASC LIMIT $1`,
    [limit]
  );
  return rows;
}

async function stats() {
  const { rows } = await pool.query(`
    SELECT COUNT(DISTINCT game_code)::int AS "gamesPlayed",
           COUNT(*)::int AS "playersTotal",
           (SELECT COUNT(*)::int FROM quizzes) AS "quizzes"
    FROM game_results`);
  return rows[0];
}

async function ping() {
  await pool.query('SELECT 1');
}

module.exports = { pool, init, insertQuiz, listQuizzes, getQuiz, saveResults, topScores, stats, ping };
