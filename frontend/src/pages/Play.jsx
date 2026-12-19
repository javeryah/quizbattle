import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { emit, getPlayerId, ordinal, REACTIONS, socket, TILES } from '../lib.js';
import { play } from '../sound.js';
import Countdown from '../components/Countdown.jsx';
import Confetti from '../components/Confetti.jsx';
import Settings from '../components/Settings.jsx';

const REACTION_PHASES = ['lobby', 'answered', 'reveal', 'finished'];

export default function Play() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') || '');
  const [name, setName] = useState(() => localStorage.getItem('qb_last_name') || '');
  const [phase, setPhase] = useState('join'); // join | lobby | question | answered | reveal | finished
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState(null);
  const [myChoice, setMyChoice] = useState(null);
  const [result, setResult] = useState(null);
  const [score, setScore] = useState(0);
  const [final, setFinal] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const joined = useRef(null); // { code, name } once in a game
  const playerId = useRef(getPlayerId()).current;

  const doJoin = useCallback(
    async (joinCode, joinName) => {
      setBusy(true);
      setError('');
      const res = await emit('player:join', { code: joinCode, name: joinName, playerId });
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return false;
      }
      joined.current = { code: joinCode, name: res.name };
      localStorage.setItem('qb_last_name', res.name);
      setTitle(res.title);
      setScore(res.score);
      if (res.status === 'question' && res.question) {
        setQuestion(res.question);
        setPhase(res.answered ? 'answered' : 'question');
      } else {
        setPhase('lobby');
      }
      return true;
    },
    [playerId]
  );

  useEffect(() => {
    const onQuestion = (q) => {
      setQuestion(q);
      setMyChoice(null);
      setResult(null);
      setPhase('question');
    };
    const onReveal = (r) => {
      const mine = r.results?.[playerId];
      if (!mine) return;
      setResult({ ...mine, correctIndex: r.correctIndex, isLast: r.isLast });
      setScore(mine.score);
      setPhase('reveal');
      if (mine.correct) {
        play('correct');
        setConfetti((n) => n + 1);
      } else {
        play('wrong');
      }
    };
    const onFinished = ({ leaderboard }) => {
      const me = leaderboard.find((r) => r.id === playerId);
      setFinal({ me, total: leaderboard.length, top: leaderboard.slice(0, 3) });
      setPhase('finished');
      if (me && me.rank <= 3) {
        play('fanfare');
        setConfetti((n) => n + 1);
      } else {
        play('reveal');
      }
    };
    // Socket dropped (phone slept, wifi blip) — rejoin with the same player id.
    const onReconnect = () => {
      if (joined.current) doJoin(joined.current.code, joined.current.name);
    };
    socket.on('question:start', onQuestion);
    socket.on('question:reveal', onReveal);
    socket.on('game:finished', onFinished);
    socket.io.on('reconnect', onReconnect);
    return () => {
      socket.off('question:start', onQuestion);
      socket.off('question:reveal', onReveal);
      socket.off('game:finished', onFinished);
      socket.io.off('reconnect', onReconnect);
    };
  }, [doJoin, playerId]);

  const submitJoin = (e) => {
    e.preventDefault();
    doJoin(code.trim(), name.trim());
  };

  const answer = async (choice) => {
    if (phase !== 'question') return;
    setMyChoice(choice);
    setPhase('answered');
    const res = await emit('player:answer', { choice });
    if (!res.ok) {
      setError(res.error);
      setTimeout(() => setError(''), 2500);
    }
  };

  const react = (emoji) => {
    emit('player:react', { emoji }); // fire and forget; the server ignores spam
  };

  return (
    <div className={`page play phase-${phase}`}>
      <nav className="topbar">
        <Link to="/" className="logo small">⚡ QuizBattle</Link>
        <div className="row">
          {joined.current && (
            <span className="pill">
              {joined.current.name} · <b data-testid="player-score">{score.toLocaleString()}</b>
            </span>
          )}
          <Settings />
        </div>
      </nav>

      <Confetti fire={confetti} pieces={phase === 'finished' ? 120 : 60} />

      {error && <div className="toast error" role="alert" data-testid="join-error">{error}</div>}

      {phase === 'join' && (
        <form className="card join-form" onSubmit={submitJoin}>
          <h1 className="display sm">Join game</h1>
          <label>
            Game PIN
            <input
              className="code-input"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              data-testid="join-code"
            />
          </label>
          <label>
            Your name
            <input
              value={name}
              maxLength={20}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ayesha"
              data-testid="join-name"
            />
          </label>
          <button className="btn big" disabled={busy || code.length !== 6 || name.trim().length < 2} data-testid="join-submit">
            {busy ? 'Joining…' : "Let's go!"}
          </button>
        </form>
      )}

      {phase === 'lobby' && (
        <div className="center-screen" data-testid="player-waiting">
          <div className="pulse-ring">✓</div>
          <h1 className="display sm">You're in!</h1>
          <p className="lead">See your name on the big screen?</p>
          <p className="muted">{title} — waiting for the host to start…</p>
        </div>
      )}

      {phase === 'question' && question && (
        <div className="answer-screen">
          <div className="q-header">
            <span className="pill">{question.index + 1} / {question.total}</span>
            <Countdown key={question.index} endsAt={question.endsAt} serverNow={question.serverNow} timeLimit={question.timeLimit} size={56} />
          </div>
          <h2 className="question-text sm" data-testid="player-question">{question.text}</h2>
          <div className="tiles answer-tiles">
            {question.options.map((o, i) => (
              <button key={i} className={`tile ${TILES[i].color}`} onClick={() => answer(i)} data-testid={`answer-${i}`}>
                <span className="shape">{TILES[i].shape}</span>
                {o}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'answered' && (
        <div className="center-screen" data-testid="answer-locked">
          {myChoice !== null && <div className={`locked-tile ${TILES[myChoice].color}`}>{TILES[myChoice].shape}</div>}
          <h1 className="display sm">Answer locked in</h1>
          <p className="muted waiting-dots">Waiting for others</p>
        </div>
      )}

      {phase === 'reveal' && result && (
        <div className={`center-screen result ${result.correct ? 'good' : 'bad'}`} data-testid="result-banner">
          <div className="result-icon">{result.correct ? '✓' : result.answered ? '✗' : '⏰'}</div>
          <h1 className="display sm" data-testid="result-text">
            {result.correct ? 'Correct!' : result.answered ? 'Not quite' : "Time's up"}
          </h1>
          {result.correct && <p className="points">+{result.points.toLocaleString()}</p>}
          {result.streak >= 2 && <p className="streak-msg">🔥 Answer streak: {result.streak}</p>}
          <p className="lead">
            You're in <b data-testid="player-rank">{ordinal(result.rank)}</b> place
          </p>
        </div>
      )}

      {phase === 'finished' && final && (
        <div className="center-screen" data-testid="final-screen">
          <div className="result-icon trophy">{final.me?.rank === 1 ? '🏆' : final.me?.rank <= 3 ? '🥈' : '🎉'}</div>
          <h1 className="display sm" data-testid="final-rank">
            {final.me ? `${ordinal(final.me.rank)} of ${final.total}` : 'Game over'}
          </h1>
          <p className="points">{final.me?.score.toLocaleString()} pts</p>
          <ol className="mini-podium">
            {final.top.map((p) => (
              <li key={p.id}>{p.rank}. {p.name} — {p.score.toLocaleString()}</li>
            ))}
          </ol>
          <Link to="/" className="btn">Play again</Link>
        </div>
      )}

      {REACTION_PHASES.includes(phase) && (
        <div className="reaction-bar" aria-label="Send a reaction to the big screen">
          {REACTIONS.map((emoji, i) => (
            <button key={emoji} type="button" onClick={() => react(emoji)} aria-label={`Send ${emoji}`} data-testid={`react-${i}`}>
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
