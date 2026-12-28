import { describe, expect, it } from "vitest";
import { analyzeAnswer } from "../src/lib/analysis";
import { QUESTIONS, getQuestion } from "../src/lib/questions";
import { SAMPLE_SECOND_TRANSCRIPT, makeSampleAttempts } from "../src/lib/sample";
import { createAttempt, resolveInputMode } from "../src/lib/session";
import { latestAttemptFor, previousAttemptFor } from "../src/lib/storage";
import { compareAttempts, isScored, overallScore, scoreFillers, scoreLength, scorePace, summarizeAnalysis } from "../src/lib/summary";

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
    const text =
      "At my previous company our team had a problem with slow releases and we needed to fix it. " +
      "We talked to our team about our options and we agreed on our plan. " +
      "We split our work, we checked our tests, and we met our manager every week. " +
      "We asked our partners for help and we shared our notes with our whole group. " +
      "Our team kept going until we felt our process was fine.";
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

describe("short answers (N4)", () => {
  const SHORT =
    "When I was at the beach my goal was sunscreen. I made lemonade. As a result 5 people drank it.";
  const summary = (text: string) =>
    summarizeAnalysis(analyzeAnswer({ transcript: text, durationSeconds: 60, inputMode: "text", question: conflict }));

  it("caps the label at Developing and says 'phrasing only' under about 40 words", () => {
    const s = summary(SHORT);
    expect(s.overall).toBeGreaterThanOrEqual(70);
    expect(s.label).toBe("Developing");
    expect(s.headline).toContain("phrasing only");
  });

  it("leaves full-length answers alone", () => {
    const s = summary(SAMPLE_SECOND_TRANSCRIPT);
    expect(s.label).toMatch(/Solid|Strong/);
    expect(s.headline).not.toContain("phrasing only");
  });
});

describe("attempts that were not scored (N5)", () => {
  const zh = createAttempt({
    question: conflict,
    transcript: "我之前在公司工作时遇到一个严重的问题，我的目标是解决它，我带领团队，结果减少了百分之五十的时间。",
    durationSeconds: 30,
    inputMode: "text",
    now: new Date("2026-02-01T09:00:00.000Z"),
    id: "zh",
  });
  const en = createAttempt({
    question: conflict,
    transcript: SAMPLE_SECOND_TRANSCRIPT,
    durationSeconds: 70,
    inputMode: "text",
    now: new Date("2026-02-02T09:00:00.000Z"),
    id: "en",
  });

  it("flags them", () => {
    expect(zh.summary.label).toBe("Not scored");
    expect(isScored(zh)).toBe(false);
    expect(isScored(en)).toBe(true);
  });

  it("are never the previous attempt used for comparison", () => {
    expect(previousAttemptFor([en, zh], en)).toBeUndefined();
    expect(latestAttemptFor([zh], conflict.id)).toBeUndefined();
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

describe("score honesty (F2, F3, F4)", () => {
  const score = (transcript: string) => {
    const a = analyzeAnswer({ transcript, durationSeconds: 60, inputMode: "text", question: conflict });
    return summarizeAnalysis(a);
  };

  it("does not score an answer that negates every part as Solid", () => {
    const s = score(
      "My responsibility was not to fix it. I did not diagnose anything, I never rolled back, and I did not write a runbook. " +
        "There was no result, nothing improved and we did not reduce anything.",
    );
    expect(s.overall).toBeLessThan(50);
    expect(s.label).toBe("Needs work");
  });

  it("scores keyword soup low", () => {
    const soup = "when i was at my previous job my goal was i built as a result we reduced 50% ".repeat(3);
    expect(score(soup).overall).toBeLessThan(50);
    expect(score("situation task action result ".repeat(40)).overall).toBeLessThan(50);
  });

  it("reports non-Latin text as English-only, not as an empty answer", () => {
    const a = analyzeAnswer({
      transcript: "我之前在公司工作时遇到一个严重的问题，我的目标是解决它，我带领团队，结果减少了百分之五十的时间。",
      durationSeconds: 30,
      inputMode: "text",
      question: conflict,
    });
    const s = summarizeAnalysis(a);
    expect(a.wordCount).toBeGreaterThan(0);
    expect(s.headline).toContain("Feedback is English-only for now");
    expect(s.label).not.toBe("No answer");
    expect(a.prompts.map((p) => p.id)).toEqual(["non-english"]);
  });
});
