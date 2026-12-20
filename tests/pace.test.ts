import { describe, expect, it } from "vitest";
import { appendSpeech, checkLength, computePace, countWords } from "../src/lib/analysis";

describe("computePace", () => {
  it("computes words per minute and grades a good spoken pace", () => {
    expect(computePace(300, 120, "voice")).toEqual({ wpm: 150, label: "good", basis: "spoken" });
  });

  it("grades slow and fast boundaries", () => {
    expect(computePace(100, 60, "voice").label).toBe("slow");
    expect(computePace(80, 60, "voice").label).toBe("very-slow");
    expect(computePace(190, 60, "voice").label).toBe("fast");
    expect(computePace(230, 60, "voice").label).toBe("very-fast");
    expect(computePace(120, 60, "voice").label).toBe("good");
    expect(computePace(170, 60, "voice").label).toBe("good");
  });

  it("does not grade typed answers", () => {
    const p = computePace(120, 60, "text");
    expect(p.wpm).toBe(120);
    expect(p.label).toBe("not-graded");
    expect(p.basis).toBe("typed");
  });

  it("returns no pace for empty or very short sessions", () => {
    expect(computePace(0, 60, "voice").wpm).toBeNull();
    expect(computePace(20, 3, "voice").wpm).toBeNull();
    expect(computePace(20, 3, "text").label).toBe("not-graded");
  });

  it("marks short spoken samples as insufficient data", () => {
    expect(computePace(15, 10, "voice").label).toBe("insufficient-data");
  });
});

describe("checkLength", () => {
  const q = { idealWords: [100, 200] as [number, number], targetSeconds: 60 };

  it("labels empty, short, good and long answers", () => {
    expect(checkLength(0, 0, q, "voice").label).toBe("empty");
    expect(checkLength(50, 30, q, "voice").label).toBe("too-short");
    expect(checkLength(150, 60, q, "voice").label).toBe("good");
    expect(checkLength(250, 60, q, "voice").label).toBe("too-long");
  });

  it("flags over time only for spoken answers", () => {
    expect(checkLength(150, 100, q, "voice").overTime).toBe(true);
    expect(checkLength(150, 100, q, "text").overTime).toBe(false);
    expect(checkLength(150, 80, q, "voice").overTime).toBe(false);
  });
});

describe("text helpers", () => {
  it("counts contractions and hyphenated words as one word", () => {
    expect(countWords("It's a trade-off, isn't it?")).toBe(5);
    expect(countWords("   ")).toBe(0);
  });

  it("appends speech with single spacing", () => {
    expect(appendSpeech("", "hello there")).toBe("hello there");
    expect(appendSpeech("hello", " world ")).toBe("hello world");
    expect(appendSpeech("hello ", "world")).toBe("hello world");
    expect(appendSpeech("hello", "   ")).toBe("hello");
  });
});
