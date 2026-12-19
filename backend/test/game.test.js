const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game');

describe('generateCode', () => {
  test('returns a 6-digit string', () => {
    for (let i = 0; i < 100; i++) assert.match(game.generateCode(), /^\d{6}$/);
  });
  test('uses the injected random source', () => {
    assert.equal(game.generateCode(() => 0), '100000');
    assert.equal(game.generateCode(() => 0.999999), '999999');
  });
});

describe('generateToken', () => {
  test('returns a 32-char hex token', () => {
    assert.match(game.generateToken(), /^[0-9a-f]{32}$/);
  });
});

describe('calculatePoints', () => {
  test('wrong answers score 0', () => {
    assert.equal(game.calculatePoints(false, 100, 20000), 0);
  });
  test('instant correct answer scores max', () => {
    assert.equal(game.calculatePoints(true, 0, 20000), game.MAX_POINTS);
  });
  test('answer at the buzzer scores min', () => {
    assert.equal(game.calculatePoints(true, 20000, 20000), game.MIN_POINTS);
  });
  test('half time scores 750', () => {
    assert.equal(game.calculatePoints(true, 10000, 20000), 750);
  });
  test('time is clamped', () => {
    assert.equal(game.calculatePoints(true, -50, 20000), 1000);
    assert.equal(game.calculatePoints(true, 99999, 20000), 500);
  });
  test('missing time limit gives max points', () => {
    assert.equal(game.calculatePoints(true, 5000, 0), 1000);
  });
});

describe('streakBonus', () => {
  test('no bonus for first correct answer', () => assert.equal(game.streakBonus(1), 0));
  test('bonus grows with streak', () => {
    assert.equal(game.streakBonus(2), 100);
    assert.equal(game.streakBonus(3), 200);
  });
  test('bonus is capped', () => assert.equal(game.streakBonus(10), 300));
});

describe('validateName', () => {
  test('accepts normal names', () => {
    assert.equal(game.validateName('Ali'), null);
    assert.equal(game.validateName('Ayesha_99'), null);
    assert.equal(game.validateName('علی'), null);
  });
  test('rejects bad names', () => {
    assert.ok(game.validateName(''));
    assert.ok(game.validateName('A'));
    assert.ok(game.validateName('x'.repeat(21)));
    assert.ok(game.validateName('<script>'));
    assert.ok(game.validateName(42));
  });
});

describe('validateQuiz', () => {
  const valid = {
    title: 'My Quiz',
    questions: [{ text: 'Two plus two?', options: ['3', '4'], correctIndex: 1, timeLimit: 15 }],
  };
  test('accepts a valid quiz', () => assert.deepEqual(game.validateQuiz(valid), []));
  test('rejects missing body', () => assert.equal(game.validateQuiz(null).length, 1));
  test('rejects short title and no questions', () => {
    const errors = game.validateQuiz({ title: 'a', questions: [] });
    assert.equal(errors.length, 2);
  });
  test('rejects bad questions', () => {
    const errors = game.validateQuiz({
      title: 'Quiz',
      questions: [{ text: 'x', options: ['only one'], correctIndex: 5, timeLimit: 1 }],
    });
    assert.equal(errors.length, 4);
  });
  test('rejects empty options', () => {
    const errors = game.validateQuiz({
      title: 'Quiz',
      questions: [{ text: 'Question?', options: ['a', ''], correctIndex: 0 }],
    });
    assert.deepEqual(errors, ['Question 1: options cannot be empty']);
  });
  test('rejects too many questions', () => {
    const q = valid.questions[0];
    const errors = game.validateQuiz({ title: 'Quiz', questions: Array(31).fill(q) });
    assert.deepEqual(errors, ['Maximum 30 questions']);
  });
});

describe('publicQuestion', () => {
  test('never leaks the correct answer', () => {
    const q = { text: 'Q?', options: ['a', 'b'], correctIndex: 1, timeLimit: 10 };
    const pub = game.publicQuestion(q, 0, 5, 1000);
    assert.equal(pub.correctIndex, undefined);
    assert.equal(pub.endsAt, 11000);
    assert.equal(pub.total, 5);
  });
});

describe('buildLeaderboard', () => {
  test('sorts by score and shares ranks on ties', () => {
    const lb = game.buildLeaderboard({
      a: { name: 'Ali', score: 500 },
      b: { name: 'Bilal', score: 900 },
      c: { name: 'Sara', score: 500 },
      d: { name: 'Zain', score: 100 },
    });
    assert.deepEqual(
      lb.map((r) => [r.name, r.rank]),
      [
        ['Bilal', 1],
        ['Ali', 2],
        ['Sara', 2],
        ['Zain', 4],
      ]
    );
  });
});

describe('scoreQuestion', () => {
  const question = { text: 'Q', options: ['a', 'b', 'c', 'd'], correctIndex: 2, timeLimit: 20 };
  const start = 1_000_000;

  test('scores correct, wrong and missed answers', () => {
    const players = {
      p1: { name: 'Ali', score: 0, streak: 0 },
      p2: { name: 'Sara', score: 0, streak: 0 },
      p3: { name: 'Zain', score: 0, streak: 0 },
    };
    const answers = {
      p1: { choice: 2, at: start }, // instant + correct
      p2: { choice: 0, at: start + 5000 }, // wrong
    };
    const r = game.scoreQuestion(players, answers, question, start);
    assert.deepEqual(r.counts, [1, 0, 1, 0]);
    assert.equal(r.results.p1.points, 1000);
    assert.equal(r.results.p1.correct, true);
    assert.equal(r.results.p2.points, 0);
    assert.equal(r.results.p3.answered, false);
    assert.equal(r.results.p1.rank, 1);
    assert.equal(r.players.p1.score, 1000);
    assert.equal(r.leaderboard[0].name, 'Ali');
  });

  test('adds streak bonus and resets streak on a wrong answer', () => {
    const players = {
      p1: { name: 'Ali', score: 1000, streak: 1 },
      p2: { name: 'Sara', score: 1000, streak: 3 },
    };
    const answers = {
      p1: { choice: 2, at: start },
      p2: { choice: 1, at: start },
    };
    const r = game.scoreQuestion(players, answers, question, start);
    assert.equal(r.results.p1.points, 1100); // 1000 + streak bonus
    assert.equal(r.players.p1.streak, 2);
    assert.equal(r.players.p2.streak, 0);
    assert.equal(r.players.p2.score, 1000);
  });

  test('ignores out-of-range choices', () => {
    const players = { p1: { name: 'Ali', score: 0, streak: 0 } };
    const r = game.scoreQuestion(players, { p1: { choice: 9, at: start } }, question, start);
    assert.equal(r.results.p1.answered, false);
    assert.deepEqual(r.counts, [0, 0, 0, 0]);
  });
});

describe('isValidReaction', () => {
  test('accepts the allowed emojis', () => {
    for (const e of game.REACTIONS) assert.equal(game.isValidReaction(e), true);
  });
  test('rejects anything else', () => {
    for (const e of ['💩', '', 'hello', null, undefined, 42, ['🔥'], '🔥🔥']) assert.equal(game.isValidReaction(e), false);
  });
});
