// Pure game logic — no I/O here, so it is easy to unit test.

const MAX_POINTS = 1000;
const MIN_POINTS = 500;
const STREAK_BONUS = 100; // extra points per consecutive correct answer (max 3 streak bonus)

/** Emoji reactions players can send to the big screen (anything else is rejected). */
const REACTIONS = ['🔥', '😂', '👏', '😮', '❤️', '🎉'];

function isValidReaction(emoji) {
  return typeof emoji === 'string' && REACTIONS.includes(emoji);
}

/** 6-digit room code, e.g. "482913" */
function generateCode(random = Math.random) {
  return String(Math.floor(100000 + random() * 900000));
}

/** Random token the host must send with every host action. */
function generateToken(random = Math.random) {
  let t = '';
  for (let i = 0; i < 4; i++) t += Math.floor(random() * 0xffffffff).toString(16).padStart(8, '0');
  return t;
}

/**
 * Faster correct answers earn more points: 1000 if instant, 500 at the buzzer.
 * Wrong / missing answers earn 0.
 */
function calculatePoints(isCorrect, timeTakenMs, timeLimitMs) {
  if (!isCorrect) return 0;
  if (!timeLimitMs || timeLimitMs <= 0) return MAX_POINTS;
  const ratio = Math.min(Math.max(timeTakenMs / timeLimitMs, 0), 1);
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * ratio);
}

function streakBonus(streak) {
  // streak = number of correct answers in a row, including this one
  if (streak < 2) return 0;
  return Math.min(streak - 1, 3) * STREAK_BONUS;
}

function validateName(name) {
  if (typeof name !== 'string') return 'Name is required';
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Name must be at least 2 characters';
  if (trimmed.length > 20) return 'Name must be at most 20 characters';
  if (!/^[\p{L}\p{N} _.-]+$/u.test(trimmed)) return 'Name has invalid characters';
  return null;
}

function validateQuiz(quiz) {
  const errors = [];
  if (!quiz || typeof quiz !== 'object') return ['Quiz body is required'];
  if (!quiz.title || String(quiz.title).trim().length < 3) errors.push('Title must be at least 3 characters');
  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    errors.push('At least one question is required');
    return errors;
  }
  if (quiz.questions.length > 30) errors.push('Maximum 30 questions');
  quiz.questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.text || String(q.text).trim().length < 3) errors.push(`Question ${n}: text is too short`);
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) {
      errors.push(`Question ${n}: needs 2 to 4 options`);
    } else if (q.options.some((o) => !o || !String(o).trim())) {
      errors.push(`Question ${n}: options cannot be empty`);
    }
    const ci = Number(q.correctIndex);
    if (!Number.isInteger(ci) || ci < 0 || !Array.isArray(q.options) || ci >= q.options.length) {
      errors.push(`Question ${n}: correct answer is invalid`);
    }
    const tl = Number(q.timeLimit ?? 20);
    if (!Number.isInteger(tl) || tl < 5 || tl > 120) errors.push(`Question ${n}: time limit must be 5-120 seconds`);
  });
  return errors;
}

/** Question as sent to players — never includes the correct answer. */
function publicQuestion(question, index, total, startedAt) {
  return {
    index,
    total,
    text: question.text,
    options: question.options,
    timeLimit: question.timeLimit,
    endsAt: startedAt + question.timeLimit * 1000,
    serverNow: Date.now(), // lets clients correct for clock differences
  };
}

/**
 * Score one question.
 * players: { [id]: { name, score, streak } }
 * answers: { [id]: { choice, at } }
 * Returns updated players, per-player results and option counts.
 */
function scoreQuestion(players, answers, question, startedAt) {
  const counts = question.options.map(() => 0);
  const results = {};
  const updated = {};

  for (const [id, p] of Object.entries(players)) {
    const a = answers[id];
    const answered = a !== undefined && Number.isInteger(a.choice) && a.choice >= 0 && a.choice < counts.length;
    if (answered) counts[a.choice] += 1;
    const correct = answered && a.choice === question.correctIndex;
    const streak = correct ? (p.streak || 0) + 1 : 0;
    const base = answered ? calculatePoints(correct, a.at - startedAt, question.timeLimit * 1000) : 0;
    const points = base + (correct ? streakBonus(streak) : 0);
    updated[id] = { ...p, score: (p.score || 0) + points, streak };
    results[id] = { answered, correct, points, streak, choice: answered ? a.choice : null };
  }

  const leaderboard = buildLeaderboard(updated);
  leaderboard.forEach((row) => {
    if (results[row.id]) {
      results[row.id].rank = row.rank;
      results[row.id].score = row.score;
    }
  });

  return { players: updated, results, counts, leaderboard };
}

/** Sorted leaderboard with shared ranks for equal scores. */
function buildLeaderboard(players) {
  const rows = Object.entries(players)
    .map(([id, p]) => ({ id, name: p.name, score: p.score || 0, streak: p.streak || 0 }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let lastScore = null;
  let lastRank = 0;
  rows.forEach((r, i) => {
    if (r.score !== lastScore) {
      lastRank = i + 1;
      lastScore = r.score;
    }
    r.rank = lastRank;
  });
  return rows;
}

module.exports = {
  MAX_POINTS,
  MIN_POINTS,
  REACTIONS,
  isValidReaction,
  generateCode,
  generateToken,
  calculatePoints,
  streakBonus,
  validateName,
  validateQuiz,
  publicQuestion,
  scoreQuestion,
  buildLeaderboard,
};
