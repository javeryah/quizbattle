export default function Leaderboard({ rows, highlight, limit = 10 }) {
  if (!rows?.length) return <p className="muted">No players yet.</p>;
  return (
    <ol className="leaderboard" data-testid="leaderboard">
      {rows.slice(0, limit).map((r, i) => (
        <li key={r.id || r.name + i} className={r.name === highlight ? 'me' : ''} style={{ animationDelay: `${i * 60}ms` }}>
          <span className="rank">{r.rank ?? i + 1}</span>
          <span className="name">
            {r.name}
            {r.streak >= 2 && <span className="streak" title={`${r.streak} correct in a row`}>🔥{r.streak}</span>}
          </span>
          <span className="score">{r.score.toLocaleString()}</span>
        </li>
      ))}
    </ol>
  );
}
