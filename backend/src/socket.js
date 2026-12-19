// Realtime game flow over Socket.IO.
//
// Host:   host:create -> (players join) -> host:next -> [question] -> reveal -> host:next ... -> game:finished
// Player: player:join -> player:answer (once per question)
const metrics = require('./metrics');
const {
  generateCode,
  generateToken,
  validateName,
  publicQuestion,
  scoreQuestion,
  buildLeaderboard,
  isValidReaction,
} = require('./game');

const REVEAL_GRACE_MS = 600; // small grace period for network latency
const REACTION_COOLDOWN_MS = 400; // one reaction per player every 0.4 s (stops spam)

function registerSocketHandlers(io, { db, store }) {
  const timers = new Map(); // `${code}:${index}` -> timeout (local to this pod)

  const safe = (fn) => async (payload = {}, ack = () => {}) => {
    if (typeof ack !== 'function') ack = () => {};
    try {
      await fn(payload || {}, ack);
    } catch (err) {
      console.error('[socket]', err);
      ack({ ok: false, error: 'Server error, please try again' });
    }
  };

  async function lobbyUpdate(code) {
    const players = await store.getPlayers(code);
    io.to(code).emit('lobby:update', {
      players: Object.values(players).map((p) => p.name),
    });
  }

  async function verifyHost(code, token) {
    const game = await store.getGame(String(code || ''));
    if (!game || game.token !== token) return null;
    return game;
  }

  async function startQuestion(game) {
    game.current += 1;
    game.status = 'question';
    game.startedAt = Date.now();
    game.lastReveal = null;
    await store.saveGame(game);
    await store.markActive(game.code);

    const q = game.questions[game.current];
    const payload = publicQuestion(q, game.current, game.questions.length, game.startedAt);
    io.to(game.code).emit('question:start', payload);

    const index = game.current;
    const t = setTimeout(() => {
      reveal(game.code, index).catch((e) => console.error('[reveal timer]', e));
    }, q.timeLimit * 1000 + REVEAL_GRACE_MS);
    timers.set(`${game.code}:${index}`, t);
    return payload;
  }

  async function reveal(code, index) {
    const timerKey = `${code}:${index}`;
    clearTimeout(timers.get(timerKey));
    timers.delete(timerKey);

    if (!(await store.lockOnce(`reveal:${code}:${index}`))) return; // already revealed (maybe by another pod)
    const game = await store.getGame(code);
    if (!game || game.current !== index || game.status !== 'question') return;

    const question = game.questions[index];
    const [players, answers] = await Promise.all([store.getPlayers(code), store.getAnswers(code, index)]);
    const scored = scoreQuestion(players, answers, question, game.startedAt);

    for (const r of Object.values(scored.results)) {
      metrics.answers.inc({ result: !r.answered ? 'missed' : r.correct ? 'correct' : 'wrong' });
    }
    await store.savePlayers(code, scored.players);

    const summary = {
      index,
      total: game.questions.length,
      text: question.text,
      options: question.options,
      correctIndex: question.correctIndex,
      counts: scored.counts,
      leaderboard: scored.leaderboard.slice(0, 10),
      isLast: index === game.questions.length - 1,
    };
    game.status = 'reveal';
    game.lastReveal = summary;
    await store.saveGame(game);
    io.to(code).emit('question:reveal', { ...summary, results: scored.results });
  }

  async function finish(game) {
    if (!(await store.lockOnce(`finish:${game.code}`))) return;
    const players = await store.getPlayers(game.code);
    const leaderboard = buildLeaderboard(players);
    game.status = 'finished';
    await store.saveGame(game);
    await store.markFinished(game.code);
    io.to(game.code).emit('game:finished', { title: game.title, leaderboard });
    metrics.gamesFinished.inc();
    try {
      await db.saveResults(game.code, game.quizId, game.title, leaderboard);
    } catch (err) {
      console.error('[db] could not save results', err.message);
    }
  }

  io.on('connection', (socket) => {
    // ---------------- HOST ----------------
    socket.on(
      'host:create',
      safe(async ({ quizId }, ack) => {
        const quiz = await db.getQuiz(Number(quizId), { withAnswers: true });
        if (!quiz || !quiz.questions.length) return ack({ ok: false, error: 'Quiz not found' });

        let meta = null;
        for (let i = 0; i < 10 && !meta; i++) {
          const candidate = {
            code: generateCode(),
            token: generateToken(),
            quizId: quiz.id,
            title: quiz.title,
            questions: quiz.questions,
            status: 'lobby',
            current: -1,
            startedAt: null,
            lastReveal: null,
            createdAt: Date.now(),
          };
          if (await store.createGame(candidate)) meta = candidate;
        }
        if (!meta) return ack({ ok: false, error: 'Could not create game, try again' });

        await store.markActive(meta.code);
        socket.join([meta.code, `host:${meta.code}`]);
        socket.data = { role: 'host', code: meta.code };
        metrics.gamesCreated.inc();
        ack({ ok: true, code: meta.code, token: meta.token, title: meta.title, total: meta.questions.length });
      })
    );

    // Host refreshed the page — reconnect to the running game.
    socket.on(
      'host:rejoin',
      safe(async ({ code, token }, ack) => {
        const game = await verifyHost(code, token);
        if (!game) return ack({ ok: false, error: 'Game not found' });
        socket.join([game.code, `host:${game.code}`]);
        socket.data = { role: 'host', code: game.code };
        const players = await store.getPlayers(game.code);
        const state = {
          ok: true,
          code: game.code,
          title: game.title,
          total: game.questions.length,
          status: game.status,
          players: Object.values(players).map((p) => p.name),
          question:
            game.status === 'question'
              ? publicQuestion(game.questions[game.current], game.current, game.questions.length, game.startedAt)
              : null,
          reveal: game.status === 'reveal' ? game.lastReveal : null,
          leaderboard: game.status === 'finished' ? buildLeaderboard(players) : null,
        };
        if (game.status === 'question') {
          state.answerCount = await store.countAnswers(game.code, game.current);
        }
        ack(state);
      })
    );

    socket.on(
      'host:next',
      safe(async ({ code, token }, ack) => {
        const game = await verifyHost(code, token);
        if (!game) return ack({ ok: false, error: 'Not allowed' });
        if (game.status === 'question') return ack({ ok: false, error: 'Question still running' });
        if (game.status === 'finished') return ack({ ok: false, error: 'Game is over' });
        const playerCount = Object.keys(await store.getPlayers(game.code)).length;
        if (game.status === 'lobby' && playerCount === 0) return ack({ ok: false, error: 'Wait for at least one player' });

        if (game.current + 1 >= game.questions.length) {
          await finish(game);
          return ack({ ok: true, finished: true });
        }
        const question = await startQuestion(game);
        ack({ ok: true, question });
      })
    );

    socket.on(
      'host:reveal',
      safe(async ({ code, token }, ack) => {
        const game = await verifyHost(code, token);
        if (!game) return ack({ ok: false, error: 'Not allowed' });
        if (game.status !== 'question') return ack({ ok: false, error: 'No question running' });
        await reveal(game.code, game.current);
        ack({ ok: true });
      })
    );

    socket.on(
      'host:end',
      safe(async ({ code, token }, ack) => {
        const game = await verifyHost(code, token);
        if (!game) return ack({ ok: false, error: 'Not allowed' });
        await finish(game);
        ack({ ok: true });
      })
    );

    // ---------------- PLAYER ----------------
    socket.on(
      'player:join',
      safe(async ({ code, name, playerId }, ack) => {
        code = String(code || '').trim();
        if (!/^\d{6}$/.test(code)) return ack({ ok: false, error: 'Game code must be 6 digits' });
        if (typeof playerId !== 'string' || playerId.length < 8 || playerId.length > 64) {
          return ack({ ok: false, error: 'Invalid player id' });
        }
        const game = await store.getGame(code);
        if (!game || game.status === 'finished') return ack({ ok: false, error: 'Game not found' });

        const nameError = validateName(name);
        if (nameError) return ack({ ok: false, error: nameError });

        if (game.status !== 'lobby') {
          const players = await store.getPlayers(code);
          if (!players[playerId]) return ack({ ok: false, error: 'This game has already started' });
        }

        const result = await store.addPlayer(code, playerId, name.trim());
        if (!result.ok) return ack(result);

        if (socket.data?.role !== 'player') metrics.connectedPlayers.inc();
        socket.join(code);
        socket.data = { role: 'player', code, playerId };
        if (!result.rejoined) metrics.playersJoined.inc();

        await lobbyUpdate(code);

        let question = null;
        let answered = false;
        if (game.status === 'question') {
          question = publicQuestion(game.questions[game.current], game.current, game.questions.length, game.startedAt);
          const answers = await store.getAnswers(code, game.current);
          answered = Boolean(answers[playerId]);
        }
        ack({
          ok: true,
          title: game.title,
          status: game.status,
          name: result.player.name,
          score: result.player.score,
          question,
          answered,
        });
      })
    );

    socket.on(
      'player:answer',
      safe(async ({ choice }, ack) => {
        const { role, code, playerId } = socket.data || {};
        if (role !== 'player') return ack({ ok: false, error: 'Join a game first' });
        const game = await store.getGame(code);
        if (!game || game.status !== 'question') return ack({ ok: false, error: 'No question running' });

        const q = game.questions[game.current];
        const now = Date.now();
        if (now > game.startedAt + q.timeLimit * 1000 + REVEAL_GRACE_MS) return ack({ ok: false, error: "Time's up!" });
        if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) {
          return ack({ ok: false, error: 'Invalid choice' });
        }

        const first = await store.recordAnswer(code, game.current, playerId, choice, now);
        if (!first) return ack({ ok: false, error: 'You already answered' });
        ack({ ok: true });

        const [count, players] = await Promise.all([store.countAnswers(code, game.current), store.getPlayers(code)]);
        const total = Object.keys(players).length;
        io.to(`host:${code}`).emit('answer:count', { count, total });
        if (count >= total) await reveal(code, game.current); // everyone answered — reveal early
      })
    );

    // Emoji reaction from a phone -> floats up on the host (projector) screen.
    socket.on(
      'player:react',
      safe(async ({ emoji }, ack) => {
        const { role, code } = socket.data || {};
        if (role !== 'player') return ack({ ok: false, error: 'Join a game first' });
        if (!isValidReaction(emoji)) return ack({ ok: false, error: 'Unknown reaction' });
        const now = Date.now();
        if (now - (socket.data.lastReactionAt || 0) < REACTION_COOLDOWN_MS) return ack({ ok: false, error: 'Slow down' });
        socket.data.lastReactionAt = now;
        io.to(`host:${code}`).emit('reaction', { emoji });
        metrics.reactions.inc({ emoji });
        ack({ ok: true });
      })
    );

    socket.on('disconnect', async () => {
      const { role, code, playerId } = socket.data || {};
      if (role !== 'player') return;
      metrics.connectedPlayers.dec();
      try {
        const game = await store.getGame(code);
        // Leaving in the lobby frees the name; mid-game we keep the score so they can rejoin.
        if (game && game.status === 'lobby') {
          await store.removePlayer(code, playerId);
          await lobbyUpdate(code);
        }
      } catch (err) {
        console.error('[socket] disconnect cleanup', err.message);
      }
    });
  });

  // Keep the active-games gauge fresh.
  const gaugeTimer = setInterval(async () => {
    try {
      metrics.activeGames.set(await store.activeGameCount());
    } catch {
      /* redis temporarily unavailable */
    }
  }, 5000);
  gaugeTimer.unref();

  return { reveal, finish, startQuestion };
}

module.exports = { registerSocketHandlers };
