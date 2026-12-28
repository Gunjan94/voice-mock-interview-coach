import { describe, expect, it } from "vitest";
import { analyzeAnswer } from "../src/lib/analysis";
import { getQuestion } from "../src/lib/questions";
import { summarizeAnalysis } from "../src/lib/summary";

/**
 * Labelled answers, checked in both directions: good answers must keep their parts and a fair score,
 * bad answers must not look structured. A fix for one phrasing that breaks another shows up here.
 */
interface Fixture {
  name: string;
  text: string;
  /** Parts that must be detected. */
  has?: string[];
  /** Parts that must not be detected. */
  lacks?: string[];
  /** Inclusive overall score band. */
  min?: number;
  max?: number;
  /** Words that must appear in the Action evidence. */
  evidence?: string[];
}

const FIXTURES: Fixture[] = [
  // Good answers in varied phrasing.
  {
    name: "textbook STAR",
    text: "At my previous company our payments API started timing out during peak hours. My responsibility was to restore it before the holiday sale. I profiled the slow queries, added an index, and wrote a load test to prove it. As a result p95 latency fell from 2 seconds to 300 milliseconds and we had no incidents all season.",
    has: ["situation", "task", "action", "result"],
    min: 70,
  },
  {
    name: "casual: dug into, rebuilt, ran",
    text: "So a few years back our onboarding flow was losing people at the signup step. I dug into the funnel data, rebuilt the form with fewer fields, and ran an A/B test for two weeks. Signups went up by 18 percent.",
    has: ["action", "result"],
    min: 40,
  },
  {
    name: "used, rebuilt, rewrote",
    text: "The nightly build took four hours. I used a remote cache, rebuilt the dependency graph and rewrote the slowest test suite. Build time dropped to 25 minutes, which let us ship daily.",
    has: ["action", "result"],
    evidence: ["i used", "rebuilt", "rewrote"],
  },
  {
    name: "short and strong",
    text: "I led the migration to Postgres and cut query costs 40%.",
    has: ["action", "result"],
  },
  {
    name: "we-heavy with some I",
    text: "Our team had a flaky release process and we kept missing deadlines. We agreed to automate it, and I wrote the deployment pipeline myself. We shipped weekly after that, and releases that used to take a day now took 10 minutes.",
    has: ["action", "result"],
    min: 45,
  },
  {
    name: "with no budget I built",
    text: "We had no budget for new tooling and the deadline was in two weeks. With no extra help I built a prototype in a weekend, then I presented it to the director. The result was a funded project and a team of three.",
    has: ["action", "result"],
    min: 45,
  },
  {
    name: "it was not easy so I led",
    text: "Last year our team inherited a legacy billing system. It was not easy so I led the rewrite, I split it into three services and I trained the support team. We ended up cutting billing errors by 90%.",
    has: ["situation", "action", "result"],
    min: 55,
  },
  {
    name: "I built not only X but Y",
    text: "At my last job a key customer threatened to leave over repeated outages. I built not only the fix but also a public postmortem. The customer renewed for two more years.",
    has: ["action"],
  },
  {
    name: "I, together with others, rolled back",
    text: "During the 2023 outage, I, together with two engineers, rolled back the release and rebuilt the cache. Recovery took 20 minutes instead of two hours.",
    has: ["action", "result"],
  },
  {
    name: "I not only fixed X but also wrote Y",
    text: "At my last job a key customer threatened to leave over repeated outages. I not only fixed the root cause but also wrote a public postmortem. The customer renewed for two more years.",
    has: ["action"],
  },
  {
    name: "nobody wanted it so I volunteered",
    text: "Nobody wanted to own the on-call rotation so I volunteered, built a runbook and tracked every page for a quarter. Pages dropped by half.",
    has: ["action"],
  },
  {
    name: "I did not hesitate and I led",
    text: "When the database failed over, I did not hesitate and I led the response. I rolled back the release and wrote the incident review. Recovery took 20 minutes instead of two hours.",
    has: ["action", "result"],
  },
  // Bad answers.
  {
    name: "negated STAR",
    text: "At my previous company our team had an incident. My responsibility was not to fix it. I did not diagnose anything, I never rolled back and I did not write a runbook. There was no result and nothing improved.",
    lacks: ["task", "action", "result"],
    max: 45,
  },
  {
    name: "cues repeated as soup",
    text: "when i was at my previous job my goal was i built as a result we reduced 50% ".repeat(3),
    max: 50,
  },
  {
    name: "problem described, no outcome",
    text: "At my previous company our team had a bug. A bad config resulted in an outage that lasted a day, which led to angry customers. The query result was empty and nobody knew why.",
    lacks: ["result", "action"],
  },
  {
    name: "built nothing, led no one",
    text: "I built nothing and I led no one. I did not reduce costs. We never improved the latency, and it didn't ship.",
    lacks: ["action", "result"],
    max: 45,
  },
  {
    name: "wants and hopes only",
    text: "I wanted to fix it. I needed more time. I hoped it would work. I felt worried and I realised it was hard.",
    lacks: ["action"],
    max: 45,
  },
  {
    name: "off topic",
    text: "Bananas are yellow and the sky is blue. The weather has been nice and the coffee here is good.",
    lacks: ["situation", "task", "action", "result"],
    max: 40,
  },
];

const question = getQuestion("b-conflict")!;

describe("labelled STAR fixtures", () => {
  for (const f of FIXTURES) {
    it(f.name, () => {
      const a = analyzeAnswer({ transcript: f.text, durationSeconds: 60, inputMode: "text", question });
      const s = summarizeAnalysis(a);
      const found = (key: string) => a.structure.components.find((c) => c.key === key)!;
      for (const key of f.has ?? []) expect(found(key).detected, `${key} should be detected`).toBe(true);
      for (const key of f.lacks ?? []) expect(found(key).detected, `${key} should not be detected`).toBe(false);
      if (f.min !== undefined) expect(s.overall).toBeGreaterThanOrEqual(f.min);
      if (f.max !== undefined) expect(s.overall).toBeLessThanOrEqual(f.max);
      for (const e of f.evidence ?? []) expect(found("action").evidence.join("|")).toContain(e);
    });
  }
});
