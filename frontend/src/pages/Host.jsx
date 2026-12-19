import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { api, emit, socket, TILES } from '../lib.js';
import { play } from '../sound.js';
import Countdown from '../components/Countdown.jsx';
import Leaderboard from '../components/Leaderboard.jsx';
import Confetti from '../components/Confetti.jsx';
import Settings from '../components/Settings.jsx';

const MAX_FLOATING = 40;

const SESSION_KEY = 'qb_host';

export default function Host() {
  const [quizzes, setQuizzes] = useState(null);
  const [phase, setPhase] = useState('pick'); // pick | lobby | question | reveal | finished
  const [game, setGame] = useState(null); // { code, token, title, total }
  const [players, setPlayers] = useState([]);
  const [question, setQuestion] = useState(null);
  const [answerCount, setAnswerCount] = useState({ count: 0, total: 0 });
  const [reveal, setReveal] = useState(null);
  const [final, setFinal] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState('');
  const [floating, setFloating] = useState([]); // emoji reactions flying up the screen
  const [confetti, setConfetti] = useState(0);
  const gameRef = useRef(null);
  gameRef.current = game;

  // Restore a running game after a page refresh.
  const rejoin = useCallback(async () => {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (!saved) return;
    const res = await emit('host:rejoin', saved);
    if (!res.ok) {
      sessionStorage.removeItem(SESSION_KEY);
      return;
    }
    setGame({ ...saved, title: res.title, total: res.total });
    setPlayers(res.players);
    if (res.status === 'lobby') setPhase('lobby');
    if (res.status === 'question') {
      setQuestion(res.question);
      setAnswerCount({ count: res.answerCount || 0, total: res.players.length });
      setPhase('question');
    }
    if (res.status === 'reveal') {
      setReveal(res.reveal);
      setPhase('reveal');
    }
    if (res.status === 'finished') {
      setFinal({ leaderboard: res.leaderboard });
      setPhase('finished');
    }
  }, []);

  useEffect(() => {
    api('/quizzes').then(setQuizzes).catch((e) => setError(e.message));
    rejoin();

    const onLobby = ({ players }) => {
      setPlayers(players);
      setAnswerCount((a) => ({ ...a, total: players.length }));
    };
    const onQuestion = (q) => {
      setQuestion(q);
      setReveal(null);
      setAnswerCount((a) => ({ count: 0, total: a.total }));
      setPhase('question');
    };
    const onCount = (c) => setAnswerCount(c);
    const onReveal = (r) => {
      setReveal(r);
      setPhase('reveal');
      play('reveal');
    };
    const onFinished = (f) => {
      setFinal(f);
      setPhase('finished');
      play('fanfare');
      setConfetti((n) => n + 1);
    };
    const onReaction = ({ emoji }) => {
      const id = `${Date.now()}-${Math.random()}`;
      const item = { id, emoji, left: 5 + Math.random() * 90, sway: (Math.random() - 0.5) * 80 };
      setFloating((list) => [...list.slice(-(MAX_FLOATING - 1)), item]);
      setTimeout(() => setFloating((list) => list.filter((x) => x.id !== id)), 3200);
    };
    const onReconnect = () => gameRef.current && rejoin();

    socket.on('lobby:update', onLobby);
    socket.on('question:start', onQuestion);
    socket.on('answer:count', onCount);
    socket.on('question:reveal', onReveal);
    socket.on('game:finished', onFinished);
    socket.on('reaction', onReaction);
    socket.io.on('reconnect', onReconnect);
    return () => {
      socket.off('lobby:update', onLobby);
      socket.off('question:start', onQuestion);
      socket.off('answer:count', onCount);
      socket.off('question:reveal', onReveal);
      socket.off('game:finished', onFinished);
      socket.off('reaction', onReaction);
      socket.io.off('reconnect', onReconnect);
    };
  }, [rejoin]);

  const createGame = async (quizId) => {
    setBusy(true);
    setError('');
    const res = await emit('host:create', { quizId });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const g = { code: res.code, token: res.token, title: res.title, total: res.total };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: g.code, token: g.token }));
    setGame(g);
    setPlayers([]);
    setPhase('lobby');
  };

  const hostAction = async (event) => {
    setBusy(true);
    setError('');
    const res = await emit(event, { code: game.code, token: game.token });
    setBusy(false);
    if (!res.ok) setError(res.error);
  };

  const newGame = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setGame(null);
    setFinal(null);
    setReveal(null);
    setQuestion(null);
    setPhase('pick');
    api('/quizzes').then(setQuizzes).catch(() => {});
  };

  const joinUrl = `${window.location.host}`;
  const gameCode = game?.code;

  // QR code with the join link, so players scan instead of typing the IP and PIN.
  useEffect(() => {
    if (!gameCode) return setQr('');
    let cancelled = false;
    QRCode.toDataURL(`${window.location.origin}/play?code=${gameCode}`, { margin: 1, width: 240, errorCorrectionLevel: 'M' })
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(''));
    return () => {
      cancelled = true;
    };
  }, [gameCode]);

  return (
    <div className={`page host phase-${phase}`}>
      <nav className="topbar">
        <Link to="/" className="logo small">⚡ QuizBattle</Link>
        <div className="row">
          {game && <span className="pill">PIN <b>{game.code}</b></span>}
          <Settings />
        </div>
      </nav>

      <Confetti fire={confetti} pieces={140} />
      <div className="reactions-layer" aria-hidden>
        {floating.map((r) => (
          <span key={r.id} className="floating-reaction" style={{ left: `${r.left}%`, '--sway': `${r.sway}px` }} data-testid="floating-reaction">
            {r.emoji}
          </span>
        ))}
      </div>

      {error && <div className="toast error" role="alert" data-testid="host-error">{error}</div>}

      {phase === 'pick' && (
        <section>
          <h1 className="display sm">Pick a quiz to host</h1>
          {!quizzes && !error && <p className="muted">Loading quizzes…</p>}
          <div className="quiz-grid">
            {quizzes?.map((q, i) => (
              <article key={q.id} className={`card quiz-card accent-${TILES[i % 4].color}`}>
                <span className="quiz-shape">{TILES[i % 4].shape}</span>
                <h3>{q.title}</h3>
                <p className="muted">{q.description}</p>
                <div className="quiz-meta">
                  <span>{q.questionCount} questions</span>
                  <span>played {q.timesPlayed}×</span>
                </div>
                <button className="btn" disabled={busy} onClick={() => createGame(q.id)} data-testid={`host-quiz-${q.id}`}>
                  Host this quiz
                </button>
              </article>
            ))}
            <Link to="/create" className="card quiz-card new-quiz">
              <span className="plus">+</span>
              <h3>Create your own</h3>
            </Link>
          </div>
        </section>
      )}

      {phase === 'lobby' && game && (
        <section className="lobby">
          <div className="join-banner">
            {qr && <img className="join-qr" src={qr} alt="Scan to join the game" width="150" height="150" data-testid="join-qr" />}
            <div className="join-text">
              <p className="muted">Scan the QR code, or join at <b>{joinUrl}</b> with Game PIN:</p>
              <div className="big-code" data-testid="game-code">{game.code}</div>
            </div>
            <div className="lobby-title">
              <h2>{game.title}</h2>
              <p className="muted">{game.total} questions</p>
              <p className="muted small-print">Players can send emoji reactions from their phones 🔥</p>
            </div>
          </div>

          <div className="lobby-bar">
            <span className="player-count" data-testid="player-count">
              <b>{players.length}</b> {players.length === 1 ? 'player' : 'players'}
            </span>
            <button className="btn big" onClick={() => hostAction('host:next')} disabled={busy || players.length === 0} data-testid="start-game">
              Start game →
            </button>
          </div>

          <div className="chips">
            {players.length === 0 && <p className="muted waiting-dots">Waiting for players</p>}
            {players.map((p) => (
              <span key={p} className="chip" data-testid="lobby-player">{p}</span>
            ))}
          </div>
        </section>
      )}

      {phase === 'question' && question && (
        <section className="question-screen">
          <div className="q-header">
            <span className="pill">Question {question.index + 1} / {question.total}</span>
            <span className="pill" data-testid="answer-count">
              {answerCount.count} / {answerCount.total} answered
            </span>
          </div>
          <h1 className="question-text" data-testid="host-question">{question.text}</h1>
          <div className="q-middle">
            <Countdown key={question.index} endsAt={question.endsAt} serverNow={question.serverNow} timeLimit={question.timeLimit} size={120} />
            <button className="btn ghost" onClick={() => hostAction('host:reveal')} disabled={busy} data-testid="skip-question">
              Reveal now
            </button>
          </div>
          <div className="tiles">
            {question.options.map((o, i) => (
              <div key={i} className={`tile ${TILES[i].color}`}>
                <span className="shape">{TILES[i].shape}</span>
                {o}
              </div>
            ))}
          </div>
        </section>
      )}

      {phase === 'reveal' && reveal && (
        <section className="reveal-screen">
          <div className="q-header">
            <span className="pill">Question {reveal.index + 1} / {reveal.total}</span>
            <button className="btn big" onClick={() => hostAction('host:next')} disabled={busy} data-testid="next-question">
              {reveal.isLast ? 'Final results 🏆' : 'Next question →'}
            </button>
          </div>
          <h2 className="question-text sm">{reveal.text}</h2>
          <div className="reveal-grid">
            <div className="bars">
              {reveal.options.map((o, i) => {
                const max = Math.max(1, ...reveal.counts);
                return (
                  <div key={i} className={`bar-col ${i === reveal.correctIndex ? 'correct' : 'dim'}`}>
                    <span className="bar-count">{reveal.counts[i]}</span>
                    <div className={`bar ${TILES[i].color}`} style={{ height: `${12 + (reveal.counts[i] / max) * 160}px` }} />
                    <div className={`bar-label ${TILES[i].color}`}>
                      {TILES[i].shape} {i === reveal.correctIndex && '✓'}
                    </div>
                    <small>{o}</small>
                  </div>
                );
              })}
            </div>
            <div className="card">
              <h3>Leaderboard</h3>
              <Leaderboard rows={reveal.leaderboard} limit={5} />
            </div>
          </div>
        </section>
      )}

      {phase === 'finished' && final && (
        <section className="finished">
          <h1 className="display sm center-text">🏆 Final results</h1>
          <div className="podium" data-testid="podium">
            {[1, 0, 2].map((pos) => {
              const p = final.leaderboard[pos];
              if (!p) return <div key={pos} className="podium-spot empty" />;
              return (
                <div key={pos} className={`podium-spot place-${pos + 1}`}>
                  <span className="podium-name" data-testid={`podium-${pos + 1}`}>{p.name}</span>
                  <span className="podium-score">{p.score.toLocaleString()}</span>
                  <div className="podium-block">{pos + 1}</div>
                </div>
              );
            })}
          </div>
          <div className="card narrow">
            <Leaderboard rows={final.leaderboard} limit={20} />
          </div>
          <div className="center-text">
            <button className="btn big" onClick={newGame} data-testid="new-game">Host another game</button>
          </div>
        </section>
      )}
    </div>
  );
}
