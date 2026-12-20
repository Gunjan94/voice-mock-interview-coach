import { analyzeAnswer } from "./analysis";
import { summarizeAnalysis } from "./summary";
import type { Attempt, InputMode, Question } from "./types";

export interface CreateAttemptInput {
  question: Question;
  transcript: string;
  durationSeconds: number;
  inputMode: InputMode;
  now?: Date;
  id?: string;
  sample?: boolean;
}

export function resolveInputMode(usedVoice: boolean, typedEdits: boolean): InputMode {
  if (usedVoice && typedEdits) return "mixed";
  return usedVoice ? "voice" : "text";
}

export function newAttemptId(now: Date = new Date()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `att_${now.getTime().toString(36)}_${rand}`;
}

export function createAttempt(input: CreateAttemptInput): Attempt {
  const now = input.now ?? new Date();
  const transcript = input.transcript.trim();
  const analysis = analyzeAnswer({
    transcript,
    durationSeconds: input.durationSeconds,
    inputMode: input.inputMode,
    question: input.question,
  });
  const attempt: Attempt = {
    id: input.id ?? newAttemptId(now),
    questionId: input.question.id,
    questionPrompt: input.question.prompt,
    category: input.question.category,
    difficulty: input.question.difficulty,
    createdAt: now.toISOString(),
    durationSeconds: analysis.durationSeconds,
    inputMode: input.inputMode,
    transcript,
    analysis,
    summary: summarizeAnalysis(analysis),
  };
  if (input.sample) attempt.sample = true;
  return attempt;
}
