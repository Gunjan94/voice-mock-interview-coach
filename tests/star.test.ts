import { describe, expect, it } from "vitest";
import { detectDesign, detectStar } from "../src/lib/analysis";
import { SAMPLE_FIRST_TRANSCRIPT, SAMPLE_SECOND_TRANSCRIPT } from "../src/lib/sample";

const keys = (r: ReturnType<typeof detectStar>) =>
  Object.fromEntries(r.components.map((c) => [c.key, c.detected]));

describe("detectStar", () => {
  it("detects all four parts in a well-structured answer", () => {
    const text =
      "At my previous company our team had a problem with slow releases. " +
      "My goal was to cut release time in half. " +
      "I built an automated pipeline and I wrote the rollback scripts, then I trained the team. " +
      "As a result, release time dropped by 60% and we learned to ship weekly.";
    const r = detectStar(text);
    expect(r.kind).toBe("star");
    expect(r.total).toBe(4);
    expect(keys(r)).toEqual({ situation: true, task: true, action: true, result: true });
    expect(r.detectedCount).toBe(4);
  });

  it("reports missing result and task when only context and actions are given", () => {
    const text =
      "When I was on the payments team, there was an outage. I investigated the logs, I fixed the config and I restarted the service.";
    const r = detectStar(text);
    expect(keys(r).situation).toBe(true);
    expect(keys(r).action).toBe(true);
    expect(keys(r).task).toBe(false);
    expect(keys(r).result).toBe(false);
  });

  it("returns nothing detected for empty or unrelated text", () => {
    expect(detectStar("").detectedCount).toBe(0);
    expect(detectStar("Bananas are yellow and the sky is blue.").detectedCount).toBe(0);
  });

  it("does not treat wants and feelings as actions", () => {
    const r = detectStar("I wanted to help. I needed more time. I worried about it. I hoped it worked.");
    expect(keys(r).action).toBe(false);
  });

  it("captures evidence phrases, at most four per part", () => {
    const r = detectStar("I built a tool. I wrote docs. I designed a schema. I implemented a cache. I organized training.");
    const action = r.components.find((c) => c.key === "action")!;
    expect(action.evidence.length).toBeGreaterThan(0);
    expect(action.evidence.length).toBeLessThanOrEqual(4);
  });

  it("is deterministic", () => {
    expect(detectStar(SAMPLE_SECOND_TRANSCRIPT)).toEqual(detectStar(SAMPLE_SECOND_TRANSCRIPT));
  });

  it("scores the sample answers as intended", () => {
    expect(detectStar(SAMPLE_FIRST_TRANSCRIPT).detectedCount).toBeLessThanOrEqual(2);
    expect(detectStar(SAMPLE_SECOND_TRANSCRIPT).detectedCount).toBe(4);
  });
});

describe("detectDesign", () => {
  it("detects requirements, scale, design and trade-offs", () => {
    const text =
      "First let me clarify the requirements and assume 10 million users. " +
      "That is roughly 2000 requests per second at peak. " +
      "The API sits behind a load balancer, with a cache in front of the database and a queue for writes. " +
      "The main trade-off is consistency versus availability, and the bottleneck is the database.";
    const r = detectDesign(text);
    expect(r.kind).toBe("design");
    expect(r.detectedCount).toBe(4);
  });

  it("flags missing scale and trade-offs", () => {
    const r = detectDesign("The API calls a service which writes to the database and fills a cache.");
    const byKey = Object.fromEntries(r.components.map((c) => [c.key, c.detected]));
    expect(byKey.design).toBe(true);
    expect(byKey.scale).toBe(false);
    expect(byKey.tradeoffs).toBe(false);
  });
});
