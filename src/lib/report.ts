import { segmentTranscript } from "./analysis";
import { formatSeconds } from "./questions";
import { compareAttempts } from "./summary";
import type { Attempt } from "./types";

export const PRIVACY_NOTE =
  "Privacy: this app does not record or upload audio. If you use the microphone option, your browser's built-in speech recognition may send audio to the browser vendor's service to produce text; that is controlled by your browser, not by this app. Answers and history stay in this browser's local storage. No AI service is used.";

export const METHOD_NOTE =
  "Feedback comes from fixed, rule-based checks: keyword and phrase patterns for structure, a filler-word list, words per minute and word counts. It does not use an AI model and does not measure emotion, tone or confidence from audio. The score measures answer structure and phrasing, not whether the content is correct or good. A cue that follows a word such as \"not\" or \"never\" is ignored, but the rules cannot read meaning, and feedback is English-only.";

export const EXPORT_SCHEMA = "voice-mock-interview-coach/v1";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const LABELS: Record<string, string> = {
  "very-slow": "Very slow",
  slow: "Slow",
  good: "Good",
  fast: "Fast",
  "very-fast": "Very fast",
  "not-graded": "Not graded (typed)",
  "insufficient-data": "Too short to grade",
};

export function paceText(a: Attempt["analysis"]): string {
  if (a.pace.wpm === null) return LABELS[a.pace.label];
  return `${a.pace.wpm} wpm, ${LABELS[a.pace.label].toLowerCase()}`;
}

export function reportFileName(attempt: Attempt, ext: "html" | "json"): string {
  const day = attempt.createdAt.slice(0, 10);
  return `interview-report-${attempt.questionId}-${day}.${ext}`;
}

export function buildJsonExport(attempts: Attempt[], exportedAt: Date = new Date()): string {
  return JSON.stringify(
    {
      schema: EXPORT_SCHEMA,
      exportedAt: exportedAt.toISOString(),
      note: "Exported from a local browser app. Contains transcripts you typed or dictated.",
      attempts,
    },
    null,
    2,
  );
}

function bar(label: string, value: number | null): string {
  if (value === null) {
    return `<div class="bar"><span>${escapeHtml(label)}</span><div class="track"></div><b>n/a</b></div>`;
  }
  return `<div class="bar"><span>${escapeHtml(label)}</span><div class="track"><i style="width:${Math.max(0, Math.min(100, value))}%"></i></div><b>${value}</b></div>`;
}

function delta(n: number, unit = ""): string {
  const sign = n > 0 ? "+" : "";
  return `${sign}${n}${unit}`;
}

const REPORT_CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:#0b0d12;color:#e8ebf2;font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:32px 16px}
main{max-width:820px;margin:0 auto}
h1{font-size:22px;margin:0 0 4px}
h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#8b93a7;margin:28px 0 10px}
.card{background:#131720;border:1px solid #232938;border-radius:14px;padding:18px}
.muted{color:#8b93a7}
.hero{display:flex;gap:20px;align-items:center;flex-wrap:wrap}
.score{font:700 54px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#2dd4bf}
.score small{font-size:18px;color:#8b93a7}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;border:1px solid #2b3347;margin:0 6px 6px 0}
.pill.ok{border-color:#2dd4bf;color:#2dd4bf}
.pill.miss{border-color:#ff6b57;color:#ff6b57}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.stat b{display:block;font:600 22px ui-monospace,Menlo,monospace}
.bar{display:grid;grid-template-columns:110px 1fr 44px;gap:10px;align-items:center;margin:6px 0}
.track{height:8px;background:#1d2332;border-radius:99px;overflow:hidden}
.track i{display:block;height:100%;background:linear-gradient(90deg,#2dd4bf,#ff6b57);border-radius:99px}
ul{margin:0;padding-left:20px}
li{margin:4px 0}
mark{background:rgba(255,107,87,.25);color:#ffb3a8;border-radius:4px;padding:0 2px}
.transcript{white-space:pre-wrap}
.note{font-size:13px;color:#8b93a7}
table{border-collapse:collapse;width:100%}
td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #232938;font-size:14px}
@media print{body{background:#fff;color:#111}.card{background:#fff;border-color:#ccc}.muted,.note,h2{color:#555}.score{color:#0a7a6c}mark{background:#fde2dd;color:#8a2c20}.track{background:#eee}}
`;

/** Build a self-contained HTML report. No scripts, no external requests. */
export function buildHtmlReport(attempt: Attempt, options: { previous?: Attempt; generatedAt?: Date } = {}): string {
  const { analysis: a, summary: s } = attempt;
  const generatedAt = (options.generatedAt ?? new Date()).toISOString();
  const transcriptHtml = attempt.transcript
    ? segmentTranscript(attempt.transcript)
        .map((seg) => (seg.filler ? `<mark>${escapeHtml(seg.text)}</mark>` : escapeHtml(seg.text)))
        .join("")
    : "<span class=\"muted\">No transcript captured.</span>";

  const structureTitle = a.structure.kind === "star" ? "STAR structure" : "Design structure";
  const structurePills = a.structure.components
    .map((c) => {
      const ev = c.evidence.length ? ` <span class="muted">(${c.evidence.map(escapeHtml).join(", ")})</span>` : "";
      return `<div><span class="pill ${c.detected ? "ok" : "miss"}">${escapeHtml(c.label)}: ${c.detected ? "detected" : "not detected"}</span>${ev}</div>`;
    })
    .join("");

  const fillerRows = Object.entries(a.fillers.byPhrase)
    .sort((x, y) => y[1] - x[1])
    .map(([phrase, n]) => `<tr><td>${escapeHtml(phrase)}</td><td>${n}</td></tr>`)
    .join("");

  const notScored = s.label === "Not scored";
  let comparison = "";
  if (options.previous && !notScored) {
    const c = compareAttempts(options.previous, attempt);
    comparison = `<h2>Compared with previous attempt (${escapeHtml(options.previous.createdAt.slice(0, 10))})</h2>
<div class="card"><p>${escapeHtml(c.verdict)}</p>
<table><tr><th>Measure</th><th>Change</th></tr>
<tr><td>Overall score</td><td>${delta(c.scoreDelta)}</td></tr>
<tr><td>Structure parts detected</td><td>${delta(c.structureDelta)}</td></tr>
<tr><td>Filler words per 100 words</td><td>${delta(c.fillersPer100Delta)}</td></tr>
<tr><td>Words</td><td>${delta(c.wordDelta)}</td></tr>
<tr><td>Words per minute</td><td>${c.wpmDelta === null ? "n/a" : delta(c.wpmDelta)}</td></tr></table></div>`;
  }

  const prompts = a.prompts.map((p) => `<li>${escapeHtml(p.text)}</li>`).join("");
  const strengths = s.strengths.length ? s.strengths.map((t) => `<li>${escapeHtml(t)}</li>`).join("") : "<li class=\"muted\">None detected yet.</li>";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Interview practice report: ${escapeHtml(attempt.questionId)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<main>
<p class="muted">Voice Mock Interview Coach · generated ${escapeHtml(generatedAt)}${attempt.sample ? " · sample session" : ""}</p>
<h1>${escapeHtml(attempt.questionPrompt)}</h1>
<p class="muted">${escapeHtml(attempt.category === "behavioral" ? "Behavioral" : "System design")} · ${escapeHtml(attempt.difficulty)} · attempted ${escapeHtml(attempt.createdAt)} · input: ${escapeHtml(attempt.inputMode)}</p>

<div class="card hero">
<div class="score">${notScored ? "–" : `${s.overall}<small>/100</small>`}</div>
<div><strong>${escapeHtml(s.label)}</strong><br><span class="muted">${escapeHtml(s.headline)}</span></div>
</div>

${
  notScored
    ? ""
    : `<h2>Score breakdown</h2>
<div class="card">
${bar("Structure", s.breakdown.structure)}
${bar("Filler words", s.breakdown.fillers)}
${bar("Length", s.breakdown.length)}
${bar("Pace", s.breakdown.pace)}
</div>

<h2>${structureTitle}</h2>
<div class="card">${structurePills}</div>
`
}
<h2>Numbers</h2>
<div class="grid">
<div class="card stat"><span class="muted">Words</span><b>${a.wordCount}</b></div>
<div class="card stat"><span class="muted">Duration</span><b>${formatSeconds(a.durationSeconds)}</b></div>
<div class="card stat"><span class="muted">Pace</span><b>${a.pace.wpm ?? "n/a"}</b><span class="muted">${escapeHtml(paceText(a))}</span></div>
<div class="card stat"><span class="muted">Filler words</span><b>${a.fillers.total}</b><span class="muted">${a.fillers.per100Words} per 100 words</span></div>
</div>

<h2>What to improve</h2>
<div class="card"><ul>${prompts}</ul></div>

<h2>What worked</h2>
<div class="card"><ul>${strengths}</ul></div>
${fillerRows ? `<h2>Filler words</h2><div class="card"><table><tr><th>Word or phrase</th><th>Count</th></tr>${fillerRows}</table></div>` : ""}
${comparison}

<h2>Transcript</h2>
<div class="card transcript">${transcriptHtml}</div>

<h2>About this report</h2>
<p class="note">${escapeHtml(METHOD_NOTE)}</p>
<p class="note">${escapeHtml(PRIVACY_NOTE)}</p>
</main>
</body>
</html>
`;
}
