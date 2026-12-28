import { PACE_GOOD_RANGE } from "./analysis";
import type { Analysis, Attempt, Comparison, ScoreBreakdown, Summary } from "./types";

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

export const SCORE_WEIGHTS = { structure: 0.45, fillers: 0.2, length: 0.2, pace: 0.15 } as const;

export function scoreStructure(a: Analysis): number {
  const comps = a.structure.components;
  if (comps.length === 0) return 0;
  return Math.round(comps.reduce((sum, c) => sum + c.score, 0) / comps.length);
}

/** 100 at or below 1 filler per 100 words, falling linearly to 0 at 8 per 100. */
export function scoreFillers(a: Analysis): number {
  if (a.wordCount === 0) return 0;
  return Math.round(clamp(100 - ((a.fillers.per100Words - 1) / 7) * 100));
}

export function scoreLength(a: Analysis): number {
  const { label, words, idealWords } = a.length;
  const [min, max] = idealWords;
  if (label === "empty") return 0;
  if (label === "good") return 100;
  if (label === "too-short") return Math.round(clamp((words / min) * 100));
  return Math.round(clamp(100 - ((words - max) / max) * 100));
}

export function scorePace(a: Analysis): number | null {
  const { wpm, label } = a.pace;
  if (wpm === null || label === "not-graded" || label === "insufficient-data") return null;
  const [lo, hi] = PACE_GOOD_RANGE;
  const distance = wpm < lo ? lo - wpm : wpm > hi ? wpm - hi : 0;
  return Math.round(clamp(100 - distance * 2));
}

export function scoreBreakdown(a: Analysis): ScoreBreakdown {
  return {
    structure: scoreStructure(a),
    fillers: scoreFillers(a),
    length: scoreLength(a),
    pace: scorePace(a),
  };
}

export function overallScore(b: ScoreBreakdown): number {
  const parts: Array<[number, number]> = [
    [b.structure, SCORE_WEIGHTS.structure],
    [b.fillers, SCORE_WEIGHTS.fillers],
    [b.length, SCORE_WEIGHTS.length],
  ];
  if (b.pace !== null) parts.push([b.pace, SCORE_WEIGHTS.pace]);
  const totalWeight = parts.reduce((s, [, w]) => s + w, 0);
  return Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / totalWeight);
}

/** Under this many words a high score only reflects phrasing, so the label is capped at "Developing". */
export const SHORT_ANSWER_WORDS = 40;

function labelFor(score: number, empty: boolean, nonEnglish: boolean, short: boolean): Summary["label"] {
  if (empty) return "No answer";
  if (nonEnglish) return "Not scored";
  if (score >= 85 && !short) return "Strong";
  if (score >= 70 && !short) return "Solid";
  if (score >= 50) return "Developing";
  return "Needs work";
}

/** False for attempts without a score: no answer, or a non-English answer. They must not enter comparisons or trends. */
export function isScored(attempt: Attempt): boolean {
  return attempt.summary.label !== "No answer" && attempt.summary.label !== "Not scored";
}

export function summarizeAnalysis(a: Analysis): Summary {
  const empty = a.wordCount === 0;
  const nonEnglish = a.nonEnglish === true && !empty;
  const breakdown = scoreBreakdown(a);
  const overall = empty || nonEnglish ? 0 : overallScore(breakdown);
  const short = a.wordCount < SHORT_ANSWER_WORDS;
  const label = labelFor(overall, empty, nonEnglish, short);

  const strengths: string[] = [];
  if (!empty && !nonEnglish) {
    const detected = a.structure.components.filter((c) => c.detected).map((c) => c.label);
    if (a.structure.detectedCount === a.structure.total) {
      strengths.push(`All ${a.structure.total} structure parts detected: ${detected.join(", ")}.`);
    } else if (a.structure.detectedCount >= 2) {
      strengths.push(`Detected ${detected.join(", ")}.`);
    }
    if (a.wordCount >= 20 && a.fillers.per100Words < 2) {
      strengths.push(`Clean delivery: ${a.fillers.total} filler words (${a.fillers.per100Words} per 100 words).`);
    }
    if (a.pace.label === "good") strengths.push(`Pace of ${a.pace.wpm} words per minute is in the 120-170 range.`);
    if (a.length.label === "good") strengths.push(`Length of ${a.wordCount} words fits this question.`);
    if (a.hasNumbers && a.structure.kind === "star") strengths.push("Includes at least one concrete number.");
  }

  const headline = empty
    ? "No answer captured."
    : nonEnglish
      ? "Feedback is English-only for now. Your answer was captured and can be saved."
      : `${label}${short ? " (phrasing only, answer is short)" : ""}: ${overall}/100. ${a.structure.detectedCount} of ${a.structure.total} structure parts, ${a.fillers.total} filler words, ${a.wordCount} words.`;

  return { overall, label, headline, breakdown, strengths };
}

export function compareAttempts(before: Attempt, after: Attempt): Comparison {
  const scoreDelta = after.summary.overall - before.summary.overall;
  const wordDelta = after.analysis.wordCount - before.analysis.wordCount;
  const structureDelta = after.analysis.structure.detectedCount - before.analysis.structure.detectedCount;
  const fillersPer100Delta = Math.round((after.analysis.fillers.per100Words - before.analysis.fillers.per100Words) * 10) / 10;
  const bothSpoken = before.analysis.pace.basis === "spoken" && after.analysis.pace.basis === "spoken";
  const wpmDelta =
    bothSpoken && before.analysis.pace.wpm !== null && after.analysis.pace.wpm !== null
      ? after.analysis.pace.wpm - before.analysis.pace.wpm
      : null;

  let verdict: string;
  if (scoreDelta >= 5) verdict = `Improved by ${scoreDelta} points.`;
  else if (scoreDelta <= -5) verdict = `Down ${Math.abs(scoreDelta)} points.`;
  else verdict = "Roughly unchanged.";
  if (structureDelta > 0) verdict += ` ${structureDelta} more structure part${structureDelta === 1 ? "" : "s"} detected.`;
  else if (structureDelta < 0) verdict += ` ${Math.abs(structureDelta)} fewer structure part${structureDelta === -1 ? "" : "s"} detected.`;

  return { scoreDelta, wordDelta, structureDelta, fillersPer100Delta, wpmDelta, verdict };
}
