export type Category = "behavioral" | "system-design";
export type Difficulty = "easy" | "medium" | "hard";
export type InputMode = "voice" | "text" | "mixed";

export interface Question {
  id: string;
  category: Category;
  difficulty: Difficulty;
  prompt: string;
  hints: string[];
  /** Suggested answer time in seconds. */
  targetSeconds: number;
  /** Inclusive word-count range considered a well-sized answer. */
  idealWords: [number, number];
}

export interface StructureComponent {
  key: string;
  label: string;
  detected: boolean;
  /** 0-100. Reaches 100 once the cue weight threshold is met. */
  score: number;
  /** Matched cue phrases, deduplicated, at most four. */
  evidence: string[];
}

export interface StructureResult {
  kind: "star" | "design";
  components: StructureComponent[];
  detectedCount: number;
  total: number;
}

export interface FillerResult {
  total: number;
  byPhrase: Record<string, number>;
  per100Words: number;
}

export type PaceLabel = "very-slow" | "slow" | "good" | "fast" | "very-fast" | "not-graded" | "insufficient-data";

export interface PaceResult {
  /** Words per minute, or null when the duration is too short to compute. */
  wpm: number | null;
  label: PaceLabel;
  /** "spoken" paces are graded. "typed" paces are shown for information only. */
  basis: "spoken" | "typed";
}

export type LengthLabel = "empty" | "too-short" | "good" | "too-long";

export interface LengthResult {
  label: LengthLabel;
  words: number;
  idealWords: [number, number];
  targetSeconds: number;
  durationSeconds: number;
  overTime: boolean;
}

export interface OwnershipResult {
  i: number;
  we: number;
}

export type Severity = "high" | "medium" | "low";

export interface ImprovementPrompt {
  id: string;
  severity: Severity;
  text: string;
}

export interface Analysis {
  wordCount: number;
  durationSeconds: number;
  inputMode: InputMode;
  structure: StructureResult;
  fillers: FillerResult;
  pace: PaceResult;
  length: LengthResult;
  ownership: OwnershipResult;
  hasNumbers: boolean;
  /** True when the answer is mostly non-Latin text. Absent in attempts saved before this check existed. */
  nonEnglish?: boolean;
  prompts: ImprovementPrompt[];
}

export interface ScoreBreakdown {
  structure: number;
  fillers: number;
  length: number;
  /** Null when pace is not graded (typed answers or very short durations). */
  pace: number | null;
}

export interface Summary {
  overall: number;
  label: "No answer" | "Not scored" | "Needs work" | "Developing" | "Solid" | "Strong";
  headline: string;
  breakdown: ScoreBreakdown;
  strengths: string[];
}

export interface Attempt {
  id: string;
  questionId: string;
  questionPrompt: string;
  category: Category;
  difficulty: Difficulty;
  createdAt: string;
  durationSeconds: number;
  inputMode: InputMode;
  transcript: string;
  analysis: Analysis;
  summary: Summary;
  /** True for the bundled sample sessions. */
  sample?: boolean;
}

export interface Comparison {
  scoreDelta: number;
  wordDelta: number;
  structureDelta: number;
  fillersPer100Delta: number;
  wpmDelta: number | null;
  verdict: string;
}
