import { describe, expect, it } from "vitest";
import { countFillers, countWords, findFillers, segmentTranscript } from "../src/lib/analysis";

describe("countFillers", () => {
  it("counts hesitation sounds and phrases", () => {
    const r = countFillers("Um, I think, you know, it was basically uh fine. I mean, actually, yes.");
    expect(r.byPhrase).toEqual({ um: 1, uh: 1, "you know": 1, basically: 1, "i mean": 1, actually: 1 });
    expect(r.total).toBe(6);
  });

  it("returns zero for clean text", () => {
    const r = countFillers("We migrated the service to a new queue and measured latency.");
    expect(r.total).toBe(0);
    expect(r.per100Words).toBe(0);
  });

  it("counts like only as a filler, not as a verb or comparison", () => {
    expect(countFillers("I like this design, it looks like the earlier one.").total).toBe(0);
    expect(countFillers("It was, like, really slow and I was like totally lost.").byPhrase.like).toBe(2);
  });

  it("ignores kind of and sort of when used as nouns", () => {
    expect(countFillers("This kind of problem needs a queue.").total).toBe(0);
    expect(countFillers("It was kind of slow and sort of broken.").byPhrase).toEqual({ "kind of": 1, "sort of": 1 });
  });

  it("does not flag you know when it introduces a clause", () => {
    expect(countFillers("You know what, that worked.").total).toBe(0);
  });

  it("computes fillers per 100 words", () => {
    const text = "um " + "word ".repeat(19); // 20 words, 1 filler
    const r = countFillers(text);
    expect(countWords(text)).toBe(20);
    expect(r.per100Words).toBe(5);
  });

  it("handles repeated and elongated hesitations", () => {
    expect(countFillers("ummm uhhh hmm").total).toBe(3);
  });

  it("returns offsets that slice back to the matched filler", () => {
    const text = "So, Um, it works.";
    const [hit] = findFillers(text);
    expect(text.slice(hit.start, hit.end)).toBe("Um");
  });

  it("segments a transcript without losing characters", () => {
    const text = "Well, um, I basically did it.";
    const segs = segmentTranscript(text);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.filler).map((s) => s.text.toLowerCase())).toEqual(["um", "basically"]);
  });
});
