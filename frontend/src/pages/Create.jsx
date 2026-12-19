import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, TILES } from '../lib.js';
import Settings from '../components/Settings.jsx';

const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correctIndex: 0, timeLimit: 20 });

export default function Create() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [questions, setQuestions] = useState([blankQuestion()]);
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const update = (i, patch) => setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const updateOption = (i, oi, value) =>
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, options: q.options.map((o, k) => (k === oi ? value : o)) } : q)));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors([]);
    // drop empty trailing options (min 2)
    const cleaned = questions.map((q) => {
      const options = q.options.filter((o) => o.trim());
      return { ...q, options, correctIndex: Math.min(q.correctIndex, Math.max(options.length - 1, 0)) };
    });
    try {
      await api('/quizzes', { method: 'POST', body: { title, description, questions: cleaned } });
      navigate('/host');
    } catch (err) {
      setErrors(err.details || [err.message]);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page create">
      <nav className="topbar">
        <Link to="/" className="logo small">⚡ QuizBattle</Link>
        <div className="row">
          <Settings />
          <Link to="/host" className="btn ghost small">Cancel</Link>
        </div>
      </nav>

      <form onSubmit={save}>
        <h1 className="display sm">Create a quiz</h1>
        <div className="card">
          <label>
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Networking Week 5" maxLength={120} data-testid="quiz-title" />
          </label>
          <label>
            Description
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" maxLength={300} />
          </label>
        </div>

        {questions.map((q, i) => (
          <div className="card question-editor" key={i}>
            <div className="qe-head">
              <h3>Question {i + 1}</h3>
              <div className="row">
                <label className="inline">
                  Time
                  <select value={q.timeLimit} onChange={(e) => update(i, { timeLimit: Number(e.target.value) })}>
                    {[10, 15, 20, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>{s}s</option>
                    ))}
                  </select>
                </label>
                {questions.length > 1 && (
                  <button type="button" className="btn ghost small" onClick={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                )}
              </div>
            </div>
            <input value={q.text} onChange={(e) => update(i, { text: e.target.value })} placeholder="Type your question" maxLength={300} data-testid={`q-text-${i}`} />
            <div className="option-grid">
              {q.options.map((o, oi) => (
                <div key={oi} className={`option-input ${TILES[oi].color} ${q.correctIndex === oi ? 'is-correct' : ''}`}>
                  <span className="shape">{TILES[oi].shape}</span>
                  <input value={o} onChange={(e) => updateOption(i, oi, e.target.value)} placeholder={oi < 2 ? `Answer ${oi + 1}` : `Answer ${oi + 1} (optional)`} data-testid={`q-${i}-opt-${oi}`} />
                  <button type="button" className="correct-toggle" onClick={() => update(i, { correctIndex: oi })} title="Mark as correct" aria-label="Mark as correct">
                    {q.correctIndex === oi ? '✓' : '○'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}

        {errors.length > 0 && (
          <div className="toast error static" data-testid="create-errors">
            {errors.map((er) => <div key={er}>{er}</div>)}
          </div>
        )}

        <div className="row spread">
          <button type="button" className="btn ghost" onClick={() => setQuestions((qs) => [...qs, blankQuestion()])} disabled={questions.length >= 30}>
            + Add question
          </button>
          <button className="btn big" disabled={saving} data-testid="save-quiz">
            {saving ? 'Saving…' : 'Save quiz'}
          </button>
        </div>
      </form>
    </div>
  );
}
