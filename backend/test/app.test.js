// API tests with in-memory fakes for the database and Redis — no real services needed.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

function fakeDb() {
  const quizzes = [{ id: 1, title: 'DevOps Basics', description: 'd', questions: [{ text: 'Q?', options: ['a', 'b'], timeLimit: 20 }] }];
  return {
    healthy: true,
    async ping() {
      if (!this.healthy) throw new Error('db down');
    },
    async listQuizzes() {
      return quizzes.map((q) => ({ id: q.id, title: q.title, questionCount: q.questions.length }));
    },
    async getQuiz(id) {
      return quizzes.find((q) => q.id === id) || null;
    },
    async insertQuiz(quiz) {
      const id = quizzes.length + 1;
      quizzes.push({ id, ...quiz });
      return id;
    },
    async topScores() {
      return [{ name: 'Ali', score: 5000 }];
    },
    async stats() {
      return { gamesPlayed: 3, playersTotal: 12, quizzes: quizzes.length };
    },
    async boom() {},
  };
}

const fakeStore = {
  async ping() {
    return 'PONG';
  },
  async getGame(code) {
    return code === '123456' ? { code, title: 'DevOps Basics', status: 'lobby', token: 'secret' } : null;
  },
};

describe('REST API', () => {
  let server;
  let base;
  const db = fakeDb();

  before(async () => {
    const app = createApp({ db, store: fakeStore, podName: 'test-pod' });
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  const get = (p) => fetch(base + p);
  const post = (p, body) =>
    fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  test('GET /api/health', async () => {
    const res = await get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', pod: 'test-pod' });
  });

  test('GET /api/ready returns 200 when dependencies are up', async () => {
    const res = await get('/api/ready');
    assert.equal(res.status, 200);
  });

  test('GET /api/ready returns 503 when the database is down', async () => {
    db.healthy = false;
    const res = await get('/api/ready');
    db.healthy = true;
    assert.equal(res.status, 503);
  });

  test('GET /api/quizzes lists quizzes', async () => {
    const body = await (await get('/api/quizzes')).json();
    assert.equal(body[0].title, 'DevOps Basics');
  });

  test('GET /api/quizzes/:id returns a quiz or 404/400', async () => {
    assert.equal((await get('/api/quizzes/1')).status, 200);
    assert.equal((await get('/api/quizzes/999')).status, 404);
    assert.equal((await get('/api/quizzes/abc')).status, 400);
  });

  test('POST /api/quizzes validates input', async () => {
    const res = await post('/api/quizzes', { title: 'x', questions: [] });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.details.length >= 1);
  });

  test('POST /api/quizzes creates a quiz', async () => {
    const res = await post('/api/quizzes', {
      title: 'New Quiz',
      questions: [{ text: 'Is this a test?', options: ['Yes', 'No'], correctIndex: 0, timeLimit: 10 }],
    });
    assert.equal(res.status, 201);
    assert.equal((await res.json()).id, 2);
  });

  test('GET /api/leaderboard and /api/stats', async () => {
    assert.equal((await (await get('/api/leaderboard')).json())[0].name, 'Ali');
    assert.equal((await (await get('/api/stats')).json()).gamesPlayed, 3);
  });

  test('GET /api/games/:code never leaks the host token', async () => {
    const res = await get('/api/games/123456');
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.token, undefined);
    assert.equal((await get('/api/games/000000')).status, 404);
  });

  test('GET /metrics exposes Prometheus metrics', async () => {
    const text = await (await get('/metrics')).text();
    assert.match(text, /http_request_duration_seconds/);
    assert.match(text, /quizbattle_games_created_total/);
  });

  test('unknown API route returns 404 JSON', async () => {
    const res = await get('/api/nope');
    assert.equal(res.status, 404);
  });

  test('errors return 500', async () => {
    const orig = db.listQuizzes;
    db.listQuizzes = async () => {
      throw new Error('kaboom');
    };
    const res = await get('/api/quizzes');
    db.listQuizzes = orig;
    assert.equal(res.status, 500);
  });
});
