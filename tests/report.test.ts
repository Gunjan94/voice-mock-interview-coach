import { describe, expect, it } from "vitest";
import { getQuestion } from "../src/lib/questions";
import { PRIVACY_NOTE, buildHtmlReport, buildJsonExport, escapeHtml, reportFileName } from "../src/lib/report";
import { makeSampleAttempts } from "../src/lib/sample";
import { createAttempt } from "../src/lib/session";
import {
  HISTORY_KEY,
  addAttempt,
  latestAttemptFor,
  loadHistory,
  previousAttemptFor,
  removeAttempt,
  saveHistory,
} from "../src/lib/storage";

const GENERATED = new Date("2026-02-01T00:00:00.000Z");

describe("buildHtmlReport", () => {
  const [first, second] = makeSampleAttempts();

  it("produces a standalone document with score, structure, privacy and method notes", () => {
    const html = buildHtmlReport(second, { generatedAt: GENERATED });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain(`${second.summary.overall}<small>/100</small>`);
    expect(html).toContain("STAR structure");
    expect(html).toContain("Situation: detected");
    expect(html).toContain("does not record or upload audio");
    expect(html).toContain("No AI service is used");
    expect(html).toContain("does not use an AI model");
    expect(html).toContain("sample session");
  });

  it("is self-contained: no scripts and no external resources", () => {
    const html = buildHtmlReport(first, { generatedAt: GENERATED });
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/(?:src|href)\s*=\s*["']https?:/i);
    expect(html).not.toMatch(/@import|url\(/i);
  });

  it("escapes transcript and question text", () => {
    const q = getQuestion("b-conflict")!;
    const evil = createAttempt({
      question: q,
      transcript: "<script>alert(1)</script> I built \"x\" & y",
      durationSeconds: 30,
      inputMode: "text",
      now: GENERATED,
    });
    const html = buildHtmlReport(evil, { generatedAt: GENERATED });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
  });

  it("highlights filler words and includes the comparison section", () => {
    const html = buildHtmlReport(second, { previous: first, generatedAt: GENERATED });
    const firstHtml = buildHtmlReport(first, { generatedAt: GENERATED });
    expect(firstHtml).toContain("<mark>");
    expect(html).toContain("Compared with previous attempt");
    expect(html).toContain("Improved by");
  });

  it("is deterministic for the same input", () => {
    expect(buildHtmlReport(first, { generatedAt: GENERATED })).toBe(buildHtmlReport(first, { generatedAt: GENERATED }));
  });

  it("builds stable file names", () => {
    expect(reportFileName(first, "html")).toBe("interview-report-b-conflict-2026-01-12.html");
    expect(reportFileName(first, "json")).toBe("interview-report-b-conflict-2026-01-12.json");
  });

  it("states the privacy note consistently", () => {
    expect(PRIVACY_NOTE).toMatch(/may send audio to the browser vendor/);
  });
});

describe("buildJsonExport", () => {
  it("wraps attempts with a schema marker and round-trips", () => {
    const attempts = makeSampleAttempts();
    const parsed = JSON.parse(buildJsonExport(attempts, GENERATED));
    expect(parsed.schema).toBe("voice-mock-interview-coach/v1");
    expect(parsed.exportedAt).toBe("2026-02-01T00:00:00.000Z");
    expect(parsed.attempts).toHaveLength(2);
    expect(parsed.attempts[1].summary.overall).toBe(attempts[1].summary.overall);
  });
});

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("history storage", () => {
  it("saves, loads newest first, and removes attempts", () => {
    const store = memoryStorage();
    const [first, second] = makeSampleAttempts();
    let history = addAttempt([], first);
    history = addAttempt(history, second);
    expect(saveHistory(history, store)).toBe(true);
    const loaded = loadHistory(store);
    expect(loaded.map((a) => a.id)).toEqual([second.id, first.id]);
    expect(removeAttempt(loaded, first.id)).toHaveLength(1);
  });

  it("replaces an attempt with the same id instead of duplicating it", () => {
    const [first] = makeSampleAttempts();
    expect(addAttempt(addAttempt([], first), first)).toHaveLength(1);
  });

  it("ignores corrupt JSON and malformed entries", () => {
    const store = memoryStorage();
    store.setItem(HISTORY_KEY, "{not json");
    expect(loadHistory(store)).toEqual([]);
    const [first] = makeSampleAttempts();
    store.setItem(HISTORY_KEY, JSON.stringify([first, { id: "bad" }, 7, null]));
    expect(loadHistory(store).map((a) => a.id)).toEqual([first.id]);
  });

  it("finds previous and latest attempts for the same question", () => {
    const [first, second] = makeSampleAttempts();
    const history = [second, first];
    expect(previousAttemptFor(history, second)?.id).toBe(first.id);
    expect(previousAttemptFor(history, first)).toBeUndefined();
    expect(latestAttemptFor(history, "b-conflict")?.id).toBe(second.id);
    expect(latestAttemptFor(history, "nope")).toBeUndefined();
  });

  it("survives a missing storage backend", () => {
    expect(loadHistory(null)).toEqual([]);
    expect(saveHistory([], null)).toBe(false);
  });
});

describe("report for an attempt that was not scored (N5)", () => {
  it("shows no score, breakdown or structure", () => {
    const attempt = createAttempt({
      question: getQuestion("b-conflict")!,
      transcript: "我之前在公司工作时遇到一个严重的问题，我的目标是解决它，我带领团队，结果减少了百分之五十的时间。",
      durationSeconds: 30,
      inputMode: "text",
    });
    const html = buildHtmlReport(attempt, { generatedAt: GENERATED });
    expect(html).toContain("Not scored");
    expect(html).not.toContain("/100");
    expect(html).not.toContain("Score breakdown");
    expect(html).not.toContain("not detected");
  });
});
