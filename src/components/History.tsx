import { useMemo, useState } from "react";
import { downloadText } from "../lib/download";
import { CATEGORY_LABEL, formatSeconds } from "../lib/questions";
import { buildJsonExport } from "../lib/report";
import { makeSampleAttempts } from "../lib/sample";
import { previousAttemptFor } from "../lib/storage";
import { compareAttempts, isScored } from "../lib/summary";
import type { Attempt } from "../lib/types";
import { Feedback } from "./Feedback";

interface Props {
  history: Attempt[];
  onAdd: (attempts: Attempt[]) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function Sparkline({ attempts }: { attempts: Attempt[] }) {
  const ordered = attempts.filter(isScored).reverse();
  if (ordered.length < 2) return null;
  const w = 260;
  const h = 56;
  const pts = ordered.map((a, i) => {
    const x = (i / (ordered.length - 1)) * (w - 12) + 6;
    const y = h - 6 - (a.summary.overall / 100) * (h - 12);
    return [x, y] as const;
  });
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Score trend across saved attempts">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="url(#sg)" strokeWidth="2.5" />
      <defs>
        <linearGradient id="sg" x1="0" x2="1">
          <stop offset="0" stopColor="#ff6b57" />
          <stop offset="1" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.5" fill="#0a0c11" stroke="#2dd4bf" strokeWidth="2" />
      ))}
    </svg>
  );
}

export function History({ history, onAdd, onRemove, onClear }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const opened = history.find((a) => a.id === openId) ?? null;
  const pair = useMemo(() => {
    const picks = selected.map((id) => history.find((a) => a.id === id)).filter((a): a is Attempt => !!a);
    if (picks.length !== 2) return null;
    const [before, after] = [...picks].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { before, after, result: compareAttempts(before, after) };
  }, [selected, history]);

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-2)));

  if (opened) {
    return (
      <Feedback
        attempt={opened}
        previous={previousAttemptFor(history, opened)}
        saved
        onClose={() => setOpenId(null)}
        closeLabel="Back to history"
      />
    );
  }

  return (
    <section className="history" aria-labelledby="history-title">
      <header className="section-head">
        <div>
          <p className="eyebrow">Stored in this browser only</p>
          <h2 id="history-title">History</h2>
        </div>
        <div className="feedback-actions">
          <button type="button" className="btn" onClick={() => onAdd(makeSampleAttempts())}>
            Load sample session
          </button>
          <button
            type="button"
            className="btn"
            disabled={history.length === 0}
            onClick={() => downloadText("interview-history.json", "application/json", buildJsonExport(history))}
          >
            Export all (JSON)
          </button>
          {confirmClear ? (
            <>
              <button
                type="button"
                className="btn coral"
                onClick={() => {
                  onClear();
                  setSelected([]);
                  setConfirmClear(false);
                }}
              >
                Confirm delete all
              </button>
              <button type="button" className="btn ghost" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="btn ghost" disabled={history.length === 0} onClick={() => setConfirmClear(true)}>
              Clear history
            </button>
          )}
        </div>
      </header>

      {history.length === 0 ? (
        <div className="empty panel" data-testid="history-empty">
          <h3>No saved attempts yet</h3>
          <p className="muted">
            Finish a practice session and choose "Save to history", or load the sample session to see how scores and
            comparisons look.
          </p>
        </div>
      ) : (
        <>
          <div className="panel trend">
            <div>
              <h3>Score trend</h3>
              <p className="muted small-text">
                {history.length} saved attempt{history.length === 1 ? "" : "s"}. Select two to compare.
              </p>
            </div>
            <Sparkline attempts={history} />
          </div>

          {pair && (
            <div className="panel compare" data-testid="compare-panel">
              <h3>Comparison</h3>
              <p className="muted">
                {pair.before.createdAt.slice(0, 10)} ({pair.before.summary.overall}) to {pair.after.createdAt.slice(0, 10)} (
                {pair.after.summary.overall}). {pair.result.verdict}
              </p>
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th>Earlier</th>
                    <th>Later</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Score</td>
                    <td>{pair.before.summary.overall}</td>
                    <td>{pair.after.summary.overall}</td>
                    <td>{pair.result.scoreDelta > 0 ? "+" : ""}{pair.result.scoreDelta}</td>
                  </tr>
                  <tr>
                    <td>Structure parts</td>
                    <td>{pair.before.analysis.structure.detectedCount}</td>
                    <td>{pair.after.analysis.structure.detectedCount}</td>
                    <td>{pair.result.structureDelta > 0 ? "+" : ""}{pair.result.structureDelta}</td>
                  </tr>
                  <tr>
                    <td>Fillers per 100 words</td>
                    <td>{pair.before.analysis.fillers.per100Words}</td>
                    <td>{pair.after.analysis.fillers.per100Words}</td>
                    <td>{pair.result.fillersPer100Delta > 0 ? "+" : ""}{pair.result.fillersPer100Delta}</td>
                  </tr>
                  <tr>
                    <td>Words</td>
                    <td>{pair.before.analysis.wordCount}</td>
                    <td>{pair.after.analysis.wordCount}</td>
                    <td>{pair.result.wordDelta > 0 ? "+" : ""}{pair.result.wordDelta}</td>
                  </tr>
                  <tr>
                    <td>Words per minute</td>
                    <td>{pair.before.analysis.pace.wpm ?? "n/a"}</td>
                    <td>{pair.after.analysis.pace.wpm ?? "n/a"}</td>
                    <td>{pair.result.wpmDelta === null ? "n/a" : `${pair.result.wpmDelta > 0 ? "+" : ""}${pair.result.wpmDelta}`}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <ul className="attempt-list" data-testid="history-list">
            {history.map((a) => (
              <li key={a.id} className={`attempt ${selected.includes(a.id) ? "picked" : ""}`} data-testid="history-item">
                <label className="pick">
                  <input
                    type="checkbox"
                    checked={selected.includes(a.id)}
                    onChange={() => toggle(a.id)}
                    disabled={!isScored(a)}
                    aria-label={`Select attempt from ${a.createdAt.slice(0, 10)} for comparison`}
                  />
                </label>
                <div className="attempt-score" data-tone={!isScored(a) ? "none" : a.summary.overall >= 70 ? "good" : a.summary.overall >= 50 ? "mid" : "low"}>
                  {isScored(a) ? a.summary.overall : "–"}
                </div>
                <div className="attempt-main">
                  <p className="attempt-q">{a.questionPrompt}</p>
                  <p className="muted small-text">
                    {CATEGORY_LABEL[a.category]} · {a.difficulty} · {new Date(a.createdAt).toLocaleString()} ·{" "}
                    {formatSeconds(a.durationSeconds)} · {a.analysis.wordCount} words · {a.inputMode}
                    {a.sample ? " · sample" : ""}
                  </p>
                </div>
                <div className="attempt-actions">
                  <button type="button" className="btn small" onClick={() => setOpenId(a.id)}>
                    Open
                  </button>
                  <button type="button" className="btn small ghost" onClick={() => onRemove(a.id)} aria-label="Delete attempt">
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
