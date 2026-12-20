import { describe, expect, it } from "vitest";
import { analyzeAnswer } from "../src/lib/analysis";
import { QUESTIONS, getQuestion } from "../src/lib/questions";
import { makeSampleAttempts } from "../src/lib/sample";
import { createAttempt, resolveInputMode } from "../src/lib/session";
import { compareAttempts, overallScore, scoreFillers, scoreLength, scorePace, summarizeAnalysis } from "../src/lib/summary";

const conflict = getQuestion("b-conflict")!;

describe("summarizeAnalysis", () => {
  it("returns a zero score and an empty-answer prompt for no transcript", () => {
    const a = analyzeAnswer({ transcript: "", durationSeconds: 10, inputMode: "text", question: conflict });
    const s = summarizeAnalysis(a);
    expect(s.overall).toBe(0);
    expect(s.label).toBe("No answer");
    expect(a.prompts[0].id).toBe("empty");
  });

  it("scores the second sample higher than the first, with matching labels", () => {
    const [first, second] = makeSampleAttempts();
    expect(second.summary.overall).toBeGreaterThan(first.summary.overall + 15);
    expect(first.summary.overall).toBeLessThan(70);
    expect(second.summary.overall).toBeGreaterThanOrEqual(70);
    expect(first.analysis.fillers.total).toBeGreaterThanOrEqual(6);
    expect(second.analysis.fillers.total).toBe(0);
    expect(second.analysis.structure.detectedCount).toBe(4);
  });

  it("generates concise prompts for missing parts and fillers", () => {
    const [first] = makeSampleAttempts();
    const ids = first.analysis.prompts.map((p) => p.id);
    expect(ids).toContain("fillers");
    expect(ids.some((id) => id.startsWith("missing-"))).toBe(true);
    expect(first.analysis.prompts.length).toBeLessThanOrEqual(6);
  });

  it("renormalises weights when pace is not graded", () => {
    expect(overallScore({ structure: 100, fillers: 100, length: 100, pace: null })).toBe(100);
    expect(overallScore({ structure: 100, fillers: 100, length: 100, pace: 0 })).toBe(85);
  });

  it("maps component scores", () => {
    const base = analyzeAnswer({
      transcript: "um ".repeat(10) + "word ".repeat(90),
      durationSeconds: 60,
      inputMode: "voice",
      question: conflict,
    });
    expect(scoreFillers(base)).toBe(0); // 10 per 100 words is past the 8 per 100 floor
    expect(scoreLength(base)).toBeLessThan(100);
    expect(scorePace(base)).not.toBeNull();
    const typed = analyzeAnswer({ transcript: "word ".repeat(200), durationSeconds: 60, inputMode: "text", question: conflict });
    expect(scorePace(typed)).toBeNull();
  });

  it("suggests ownership and numbers improvements for we-heavy, number-free answers", () => {
    const text = "We had a problem and we fixed it. " + "We talked to our team and we agreed on our plan. ".repeat(6);
    const a = analyzeAnswer({ transcript: text, durationSeconds: 60, inputMode: "text", question: conflict });
    const ids = a.prompts.map((p) => p.id);
    expect(ids).toContain("ownership");
    expect(ids).toContain("numbers");
  });

  it("flags heavy fillers even in a short answer", () => {
    const text = "Um, so basically we kind of fixed it, you know, and uh it was fine, like, I guess.";
    const a = analyzeAnswer({ transcript: text, durationSeconds: 15, inputMode: "text", question: conflict });
    expect(a.fillers.total).toBeGreaterThanOrEqual(5);
    expect(a.prompts.some((p) => p.id === "fillers" && p.severity === "high")).toBe(true);
  });

  it("uses design prompts for system design questions", () => {
    const q = getQuestion("s-url-shortener")!;
    const a = analyzeAnswer({ transcript: "I would use a database.", durationSeconds: 20, inputMode: "text", question: q });
    expect(a.structure.kind).toBe("design");
    expect(a.prompts.some((p) => p.id === "missing-requirements")).toBe(true);
  });

  it("is deterministic", () => {
    const run = () =>
      analyzeAnswer({ transcript: "I built a thing. It saved 20% time.", durationSeconds: 30, inputMode: "voice", question: conflict });
    expect(run()).toEqual(run());
  });
});

describe("compareAttempts", () => {
  it("reports improvement between the sample attempts", () => {
    const [first, second] = makeSampleAttempts();
    const c = compareAttempts(first, second);
    expect(c.scoreDelta).toBeGreaterThan(0);
    expect(c.structureDelta).toBeGreaterThan(0);
    expect(c.fillersPer100Delta).toBeLessThan(0);
    expect(c.verdict).toMatch(/Improved/);
  });

  it("omits wpm delta when either attempt is typed", () => {
    const [first, second] = makeSampleAttempts();
    const typed = createAttempt({ question: conflict, transcript: second.transcript, durationSeconds: 100, inputMode: "text" });
    expect(compareAttempts(first, typed).wpmDelta).toBeNull();
  });
});

describe("session helpers and question bank", () => {
  it("resolves input mode", () => {
    expect(resolveInputMode(false, false)).toBe("text");
    expect(resolveInputMode(true, false)).toBe("voice");
    expect(resolveInputMode(true, true)).toBe("mixed");
    expect(resolveInputMode(false, true)).toBe("text");
  });

  it("has behavioral and system design questions with hints and unique ids", () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const cat of ["behavioral", "system-design"] as const) {
      expect(QUESTIONS.filter((q) => q.category === cat).length).toBeGreaterThanOrEqual(10);
    }
    for (const q of QUESTIONS) {
      expect(q.hints.length).toBeGreaterThanOrEqual(3);
      expect(q.idealWords[0]).toBeLessThan(q.idealWords[1]);
    }
    expect(new Set(QUESTIONS.map((q) => q.difficulty))).toEqual(new Set(["easy", "medium", "hard"]));
  });
});
