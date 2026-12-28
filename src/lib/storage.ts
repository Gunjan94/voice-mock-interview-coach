import { isScored } from "./summary";
import type { Attempt } from "./types";

export const HISTORY_KEY = "vmic.history.v1";
export const MAX_ATTEMPTS = 50;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function isAttempt(value: unknown): value is Attempt {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const analysis = v.analysis as Record<string, unknown> | undefined;
  const summary = v.summary as Record<string, unknown> | undefined;
  return (
    typeof v.id === "string" &&
    typeof v.questionId === "string" &&
    typeof v.questionPrompt === "string" &&
    typeof v.createdAt === "string" &&
    typeof v.transcript === "string" &&
    typeof v.durationSeconds === "number" &&
    (v.category === "behavioral" || v.category === "system-design") &&
    !!analysis &&
    typeof analysis.wordCount === "number" &&
    !!analysis.structure &&
    !!analysis.fillers &&
    !!analysis.pace &&
    !!analysis.length &&
    Array.isArray(analysis.prompts) &&
    !!summary &&
    typeof summary.overall === "number"
  );
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Load saved attempts, newest first. Corrupt entries and corrupt JSON are dropped. */
export function loadHistory(storage: StorageLike | null = defaultStorage()): Attempt[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAttempt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export function saveHistory(attempts: Attempt[], storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(attempts.slice(0, MAX_ATTEMPTS)));
    return true;
  } catch {
    return false;
  }
}

/** Add an attempt (replacing any with the same id), keep newest first, cap the list. */
export function addAttempt(history: Attempt[], attempt: Attempt): Attempt[] {
  const rest = history.filter((a) => a.id !== attempt.id);
  return [attempt, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_ATTEMPTS);
}

export function removeAttempt(history: Attempt[], id: string): Attempt[] {
  return history.filter((a) => a.id !== id);
}

/** The most recent scored attempt on the same question that was created before the given one. */
export function previousAttemptFor(history: Attempt[], attempt: Attempt): Attempt | undefined {
  return history
    .filter((a) => isScored(a) && a.questionId === attempt.questionId && a.id !== attempt.id && a.createdAt < attempt.createdAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** The most recent scored, saved attempt on a question (used to compare a fresh, unsaved attempt). */
export function latestAttemptFor(history: Attempt[], questionId: string): Attempt | undefined {
  return history
    .filter((a) => isScored(a) && a.questionId === questionId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
