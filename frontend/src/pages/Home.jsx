import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, TILES } from '../lib.js';
import Settings from '../components/Settings.jsx';

export default function Home() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [stats, setStats] = useState(null);
  const [top, setTop] = useState([]);

  useEffect(() => {
    api('/stats').then(setStats).catch(() => {});
    api('/leaderboard').then(setTop).catch(() => {});
  }, []);

  const join = (e) => {
    e.preventDefault();
    navigate(`/play?code=${code.trim()}`);
  };

  return (
    <div className="page home">
      <div className="floaties" aria-hidden>
        {TILES.map((t, i) => (
          <span key={i} className={`floaty ${t.color}`} style={{ '--i': i }}>{t.shape}</span>
        ))}
      </div>

      <div className="settings-corner">
        <Settings />
      </div>

      <header className="hero">
        <div className="logo">⚡ QuizBattle</div>
        <h1 className="display">
          Quiz your class.
          <br />
          <span className="gradient">Live.</span>
        </h1>
        <p className="lead">Host a quiz on the big screen. Everyone joins from their phone with a 6-digit code. Fastest correct answer wins.</p>
      </header>

      <div className="home-grid">
        <form className="card join-card" onSubmit={join}>
          <h2>Join a game</h2>
          <input
            className="code-input"
            inputMode="numeric"
            maxLength={6}
            placeholder="Game PIN"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            data-testid="home-code"
            aria-label="Game PIN"
          />
          <button className="btn big" disabled={code.length !== 6} data-testid="home-join">
            Enter
          </button>
        </form>

        <div className="card host-card">
          <h2>Running the show?</h2>
          <p className="muted">Pick a quiz, put the screen on the projector, and watch the leaderboard go wild.</p>
          <div className="row">
            <Link className="btn big" to="/host" data-testid="home-host">Host a game</Link>
            <Link className="btn ghost" to="/create" data-testid="home-create">Create a quiz</Link>
          </div>
        </div>
      </div>

      <section className="home-grid lower">
        <div className="card">
          <h3>All-time top scores</h3>
          {top.length ? (
            <ol className="leaderboard compact">
              {top.map((r, i) => (
                <li key={i}>
                  <span className="rank">{i + 1}</span>
                  <span className="name">
                    {r.name} <small className="muted">· {r.quiz}</small>
                  </span>
                  <span className="score">{r.score.toLocaleString()}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">No games played yet — be the first!</p>
          )}
        </div>
        <div className="card stats">
          <h3>Platform stats</h3>
          <div className="stat-row">
            <div><b data-testid="stat-games">{stats?.gamesPlayed ?? '–'}</b><span>games played</span></div>
            <div><b>{stats?.playersTotal ?? '–'}</b><span>players</span></div>
            <div><b>{stats?.quizzes ?? '–'}</b><span>quizzes</span></div>
          </div>
        </div>
      </section>

      <footer className="footer muted">React · Node.js · Socket.IO · PostgreSQL · Redis — on Kubernetes</footer>
    </div>
  );
}
