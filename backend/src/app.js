const express = require('express');
const cors = require('cors');
const metrics = require('./metrics');
const { validateQuiz } = require('./game');

/**
 * Builds the Express app. db and store are injected so tests can pass fakes.
 */
function createApp({ db, store, corsOrigin = '*', podName = 'local' }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use(metrics.httpMetrics);

  // Liveness: is the process alive?
  app.get('/api/health', (req, res) => res.json({ status: 'ok', pod: podName }));

  // Readiness: can we reach Postgres and Redis? Kubernetes only sends traffic when this is 200.
  app.get('/api/ready', async (req, res) => {
    try {
      await Promise.all([db.ping(), store.ping()]);
      res.json({ status: 'ready', pod: podName });
    } catch (err) {
      res.status(503).json({ status: 'not ready', error: err.message });
    }
  });

  app.get('/api/quizzes', async (req, res, next) => {
    try {
      res.json(await db.listQuizzes());
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/quizzes/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid quiz id' });
      const quiz = await db.getQuiz(id);
      if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
      res.json(quiz);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/quizzes', async (req, res, next) => {
    try {
      const errors = validateQuiz(req.body);
      if (errors.length) return res.status(400).json({ error: 'Validation failed', details: errors });
      const id = await db.insertQuiz(req.body);
      metrics.quizzesCreated.inc();
      res.status(201).json({ id });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/leaderboard', async (req, res, next) => {
    try {
      res.json(await db.topScores(10));
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/stats', async (req, res, next) => {
    try {
      res.json(await db.stats());
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/games/:code', async (req, res, next) => {
    try {
      const game = await store.getGame(req.params.code);
      if (!game) return res.status(404).json({ error: 'Game not found' });
      res.json({ code: game.code, title: game.title, status: game.status });
    } catch (err) {
      next(err);
    }
  });

  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', metrics.register.contentType);
    res.end(await metrics.register.metrics());
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error('[api]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
