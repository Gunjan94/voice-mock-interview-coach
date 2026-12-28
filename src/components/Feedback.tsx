import { segmentTranscript } from "../lib/analysis";
import { downloadText } from "../lib/download";
import { CATEGORY_LABEL, formatSeconds } from "../lib/questions";
import { buildHtmlReport, buildJsonExport, paceText, reportFileName } from "../lib/report";
import { compareAttempts, isScored } from "../lib/summary";
import type { Attempt } from "../lib/types";

interface Props {
  attempt: Attempt;
  previous?: Attempt;
  saved: boolean;
  onSave?: () => void;
  onClose: () => void;
  closeLabel: string;
}

const R = 54;
const CIRC = 2 * Math.PI * R;

export function ScoreGauge({ score, label }: { score: number; label: string }) {
  const tone = score >= 70 ? "good" : score >= 50 ? "mid" : "low";
  return (
    <div className={`gauge ${tone}`} data-testid="score-gauge">
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <circle cx="70" cy="70" r={R} className="gauge-track" />
        <circle
          cx="70"
          cy="70"
          r={R}
          className="gauge-fill"
          strokeDasharray={`${(CIRC * score) / 100} ${CIRC}`}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div className="gauge-text">
        <b data-testid="overall-score">{score}</b>
        <span>{label}</span>
      </div>
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="meter-row">
      <span>{label}</span>
      <div className={`meter ${value === null ? "off" : value >= 70 ? "good" : value >= 50 ? "mid" : "low"}`}>
        <i style={{ width: `${value ?? 0}%` }} />
      </div>
      <b>{value === null ? "n/a" : value}</b>
    </div>
  );
}

function Delta({ n, unit = "", goodWhen }: { n: number | null; unit?: string; goodWhen: "up" | "down" }) {
  if (n === null) return <span className="delta flat">n/a</span>;
  const good = n === 0 ? null : goodWhen === "up" ? n > 0 : n < 0;
  const cls = good === null ? "flat" : good ? "up" : "down";
  return (
    <span className={`delta ${cls}`}>
      {n > 0 ? "+" : ""}
      {n}
      {unit}
    </span>
  );
}

export function Feedback({ attempt, previous, saved, onSave, onClose, closeLabel }: Props) {
  const { analysis: a, summary: s } = attempt;
  const notScored = s.label === "Not scored";
  const comparison = previous && isScored(attempt) ? compareAttempts(previous, attempt) : null;
  const segments = segmentTranscript(attempt.transcript);
  const fillerEntries = Object.entries(a.fillers.byPhrase).sort((x, y) => y[1] - x[1]);
  const extraWide = [comparison, Object.keys(a.fillers.byPhrase).length > 0].filter(Boolean).length === 1 ? " wide" : "";
  const structureTitle = a.structure.kind === "star" ? "STAR structure" : "Design structure";

  return (
    <section className="feedback" aria-labelledby="feedback-title" data-testid="feedback">
      <header className="feedback-head">
        <div>
          <p className="eyebrow">
            {CATEGORY_LABEL[attempt.category]} · {attempt.difficulty} · {attempt.inputMode} input
            {attempt.sample ? " · sample session" : ""}
          </p>
          <h2 id="feedback-title">Session feedback</h2>
          <p className="prompt-quote">{attempt.questionPrompt}</p>
          <p className="muted small-text" data-testid="score-scope">
            The score measures answer structure and phrasing (cue phrases, fillers, length, pace). It does not measure
            whether the content is correct or good.
          </p>
        </div>
        <div className="feedback-actions">
          {onSave && (
            <button type="button" className="btn primary" onClick={onSave} disabled={saved || a.wordCount === 0}>
              {saved ? "Saved to history ✓" : "Save to history"}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() =>
              downloadText(reportFileName(attempt, "html"), "text/html", buildHtmlReport(attempt, { previous }))
            }
          >
            Download HTML report
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => downloadText(reportFileName(attempt, "json"), "application/json", buildJsonExport([attempt]))}
          >
            Download JSON
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            {closeLabel}
          </button>
        </div>
      </header>

      <div className="feedback-grid">
        <div className="panel score-panel">
          {notScored ? (
            <p className="headline" data-testid="headline">
              {s.headline}
            </p>
          ) : (
            <>
              <ScoreGauge score={s.overall} label={s.label} />
              <div className="score-copy">
                <p className="headline" data-testid="headline">
                  {s.headline}
                </p>
                <div className="meters">
                  <Meter label="Structure" value={s.breakdown.structure} />
                  <Meter label="Fillers" value={s.breakdown.fillers} />
                  <Meter label="Length" value={s.breakdown.length} />
                  <Meter label="Pace" value={s.breakdown.pace} />
                </div>
              </div>
            </>
          )}
        </div>

        <div className="panel stats-panel">
          <div className="stat">
            <span>Words</span>
            <b data-testid="stat-words">{a.wordCount}</b>
            <small>
              ideal {a.length.idealWords[0]}-{a.length.idealWords[1]}
            </small>
          </div>
          <div className="stat">
            <span>Duration</span>
            <b data-testid="stat-duration">{formatSeconds(a.durationSeconds)}</b>
            <small>target {formatSeconds(a.length.targetSeconds)}</small>
          </div>
          <div className="stat">
            <span>Pace</span>
            <b>{a.pace.basis === "typed" ? "n/a" : (a.pace.wpm ?? "n/a")}</b>
            <small>{a.pace.basis === "typed" ? "typed input is not graded" : paceText(a)}</small>
          </div>
          {!notScored && (
            <div className="stat">
              <span>Filler words</span>
              <b data-testid="stat-fillers">{a.fillers.total}</b>
              <small>{a.fillers.per100Words} per 100 words</small>
            </div>
          )}
        </div>

        {!notScored && (
          <div className="panel">
            <h3>{structureTitle}</h3>
            <ul className="structure-list" data-testid="structure-list">
              {a.structure.components.map((c) => (
                <li key={c.key} className={c.detected ? "hit" : "miss"} data-testid={`structure-${c.key}`}>
                  <span className="dot" aria-hidden="true" />
                  <div>
                    <b>{c.label}</b> <em>{c.detected ? "detected" : "not detected"}</em>
                    {c.evidence.length > 0 && <p className="evidence">{c.evidence.map((e) => `"${e}"`).join(" · ")}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="panel">
          <h3>What to improve</h3>
          <ul className="prompts" data-testid="prompts">
            {a.prompts.map((p) => (
              <li key={p.id} className={`sev-${p.severity}`}>
                {p.text}
              </li>
            ))}
          </ul>
          {s.strengths.length > 0 && (
            <>
              <h3 className="spaced">What worked</h3>
              <ul className="prompts good">
                {s.strengths.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        {comparison && previous && (
          <div className={`panel${extraWide}`} data-testid="comparison">
            <h3>Compared with your previous attempt</h3>
            <p className="muted">
              {previous.createdAt.slice(0, 10)} · {previous.summary.overall}/100. {comparison.verdict}
            </p>
            <dl className="delta-list">
              <dt>Score</dt>
              <dd>
                <Delta n={comparison.scoreDelta} goodWhen="up" />
              </dd>
              <dt>Structure parts</dt>
              <dd>
                <Delta n={comparison.structureDelta} goodWhen="up" />
              </dd>
              <dt>Fillers per 100 words</dt>
              <dd>
                <Delta n={comparison.fillersPer100Delta} goodWhen="down" />
              </dd>
              <dt>Words per minute</dt>
              <dd>
                <Delta n={comparison.wpmDelta} goodWhen="up" />
              </dd>
            </dl>
          </div>
        )}

        {!notScored && fillerEntries.length > 0 && (
          <div className={`panel${extraWide}`}>
            <h3>Filler words</h3>
            <div className="chips">
              {fillerEntries.map(([phrase, n]) => (
                <span key={phrase} className="chip coral">
                  {phrase} <b>×{n}</b>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="panel wide">
          <h3>Transcript</h3>
          <p className="transcript-view" data-testid="transcript-view">
            {attempt.transcript
              ? segments.map((seg, i) => (seg.filler ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>))
              : "No transcript captured."}
          </p>
        </div>
      </div>

      <p className="fineprint">
        Rule-based checks only: phrase patterns, a filler-word list, word counts and words per minute. No AI service is
        used, and the app does not measure emotion, tone or confidence from audio.
      </p>
    </section>
  );
}
