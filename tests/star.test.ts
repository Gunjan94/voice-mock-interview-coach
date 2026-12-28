import { describe, expect, it } from "vitest";
import { countWords, detectDesign, detectStar } from "../src/lib/analysis";
import { SAMPLE_FIRST_TRANSCRIPT, SAMPLE_SECOND_TRANSCRIPT } from "../src/lib/sample";

const keys = (r: ReturnType<typeof detectStar>) =>
  Object.fromEntries(r.components.map((c) => [c.key, c.detected]));

describe("detectStar", () => {
  it("reads explicit STAR labels used when practising", () => {
    const r = detectStar("Situation: outage at 2am. Task: restore service. I rolled back the release and wrote the postmortem. Result: back up in 9 minutes.");
    expect(keys(r)).toEqual({ situation: true, task: true, action: true, result: true });
  });

  it("does not treat hyphenated words such as goal-oriented as a label", () => {
    const r = detectStar("I am a goal-oriented, context-aware person with a strong background-check habit.");
    expect(keys(r)).toEqual({ situation: false, task: false, action: false, result: false });
  });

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

describe("action detection (F1)", () => {
  const action = (text: string) => detectStar(text).components.find((c) => c.key === "action")!;

  it("detects a single first-person action verb", () => {
    expect(action("I led a migration of the billing service.").detected).toBe(true);
  });

  it("lists every verb in a coordinated action sentence as evidence", () => {
    const a = action("I diagnosed the leak, rolled back the release, wrote a runbook and built a canary check.");
    expect(a.detected).toBe(true);
    expect(a.evidence).toEqual(expect.arrayContaining(["i diagnosed", "rolled", "wrote", "built"]));
  });
});

describe("negation (F2)", () => {
  const NEGATED =
    "My responsibility was not to fix it. I did not diagnose anything, I never rolled back, and I did not write a runbook. " +
    "There was no result, nothing improved and we did not reduce anything.";

  it("does not count cues that are negated", () => {
    const r = detectStar(NEGATED);
    expect(r.detectedCount).toBe(0);
  });

  it("does not count 'I didn't' or 'never' as actions", () => {
    const r = detectStar("I did not lead the project. I never built anything. I didn't write a plan and it didn't improve.");
    expect(r.components.find((c) => c.key === "action")!.detected).toBe(false);
    expect(r.components.find((c) => c.key === "result")!.detected).toBe(false);
  });

  it("still counts the same cues without negation", () => {
    const r = detectStar("My responsibility was to fix it. I diagnosed the leak and rolled back the release. As a result we reduced errors by 40%.");
    expect(r.components.find((c) => c.key === "task")!.detected).toBe(true);
    expect(r.components.find((c) => c.key === "action")!.detected).toBe(true);
    expect(r.components.find((c) => c.key === "result")!.detected).toBe(true);
  });

  it("keeps a cue after a negation in an earlier clause", () => {
    const r = detectStar("There was no time to plan, so I redesigned the pipeline.");
    expect(r.components.find((c) => c.key === "action")!.detected).toBe(true);
  });
});

describe("result cue and repetition (F3)", () => {
  const result = (text: string) => detectStar(text).components.find((c) => c.key === "result")!;

  it("does not treat the bare word 'result' as a Result", () => {
    expect(result("situation task action result situation task action result").detected).toBe(false);
    expect(result("The test result is attached.").detected).toBe(false);
  });

  it("accepts outcome phrasing", () => {
    expect(result("As a result, we launched on time.").detected).toBe(true);
    expect(result("We ended up cutting the cost.").detected).toBe(true);
    expect(result("The result was fewer pages and a calmer rota.").detected).toBe(true);
  });

  it("counts a repeated identical cue only once", () => {
    const text = "we shipped. ".repeat(20) + "we shipped.";
    expect(result(text).score).toBeLessThan(100);
  });
});

describe("unicode word counting (F4)", () => {
  it("counts accented words once each", () => {
    expect(countWords("naïve café résumé")).toBe(3);
  });

  it("counts non-Latin text as words", () => {
    expect(countWords("我之前在公司工作时遇到一个严重的问题，我的目标是解决它")).toBeGreaterThan(0);
    expect(countWords("Привет мир")).toBe(2);
  });
});

describe("action verbs outside a fixed list (N1)", () => {
  const action = (text: string) => detectStar(text).components.find((c) => c.key === "action")!;

  it("detects used, rebuilt and rewrote in one sentence", () => {
    const a = action("I used a remote cache, rebuilt the dependency graph and rewrote the slowest test suite.");
    expect(a.detected).toBe(true);
    expect(a.evidence).toEqual(expect.arrayContaining(["i used", "rebuilt", "rewrote"]));
  });

  it.each(["dug", "drew", "sold", "spent", "kept", "told", "saw", "fed", "won", "paid", "read", "stood", "bought", "grew"])(
    "detects 'I %s'",
    (verb) => {
      expect(action(`I ${verb} it.`).detected).toBe(true);
    },
  );

  it("detects a verb that is in no list", () => {
    expect(action("I spun up a staging cluster.").detected).toBe(true);
    expect(action("I dealt with the vendor.").detected).toBe(true);
    expect(action("I swept the backlog.").detected).toBe(true);
  });

  it("still ignores auxiliaries, modals and states", () => {
    expect(action("I was there. I am sure. I have a plan. I would help. I can try. I think so. I know it. I don't know.").detected).toBe(
      false,
    );
  });
});

describe("negation does not hide first-person actions (N2)", () => {
  const action = (text: string) => detectStar(text).components.find((c) => c.key === "action")!;

  it.each([
    "With no budget I built a prototype.",
    "It wasn't easy so I led the effort.",
    "There was no time so I rolled back the release.",
    "Without any help I built the service.",
    "I built not only the API but the UI.",
    "I did not hesitate and I led the response.",
    "I not only fixed the root cause but also wrote a postmortem.",
    "I, together with two engineers, rolled back the release.",
  ])("detects Action in: %s", (text) => {
    expect(action(text).detected).toBe(true);
  });

  it.each([
    "I did not diagnose anything.",
    "I never rolled back.",
    "I didn't write a plan.",
    "I never built anything.",
    "I built nothing and I led no one.",
  ])(
    "does not detect Action in: %s",
    (text) => {
      expect(action(text).detected).toBe(false);
    },
  );

  it("still applies the look-back to non-action cues", () => {
    const r = detectStar("There was no result and nothing improved.");
    expect(r.components.find((c) => c.key === "result")!.detected).toBe(false);
  });
});

describe("problem descriptions are not results (N3)", () => {
  const result = (text: string) => detectStar(text).components.find((c) => c.key === "result")!;

  it("does not count 'resulted in' or 'which led to' for a problem", () => {
    expect(result("A missing index resulted in a slow checkout.").detected).toBe(false);
    expect(result("The launch slipped, which led to missed revenue.").detected).toBe(false);
  });

  it("still counts explicit outcome phrasing", () => {
    expect(result("As a result, the rota calmed down.").detected).toBe(true);
    expect(result("The result was a calmer rota.").detected).toBe(true);
    expect(result("We ended up with fewer pages.").detected).toBe(true);
  });
});
