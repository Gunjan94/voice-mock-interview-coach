import { getQuestion } from "./questions";
import { createAttempt } from "./session";
import type { Attempt } from "./types";

/** First sample attempt: loose, filler-heavy, no clear result. Spoken over 52 seconds. */
export const SAMPLE_FIRST_TRANSCRIPT =
  "So um, there was this time at my last job where me and another engineer, we kind of disagreed about the database. " +
  "Like, he wanted to use one thing and I wanted another, and it was basically a big discussion. " +
  "Uh, I mean we talked about it a few times and, you know, tried to figure it out. " +
  "I think we both had good points, honestly. We sort of went back and forth, and um, eventually we just picked one and moved on. " +
  "It was fine, I guess. Yeah, so that's basically how we handled it.";

/** Second sample attempt: the same question with clear STAR structure. Spoken over 72 seconds. */
export const SAMPLE_SECOND_TRANSCRIPT =
  "At my previous company, our team was choosing a database for a new billing service, and a senior colleague and I disagreed. " +
  "He wanted DynamoDB for scale, and I preferred PostgreSQL because the billing queries needed joins. " +
  "My goal was to reach a decision we could both defend before the design review, which was five days away. " +
  "First, I asked him to write down the three access patterns he cared most about, and I did the same. " +
  "Then I built a small benchmark with both databases using one week of anonymised billing data. " +
  "I shared the results in a short document and we walked through them together. " +
  "The benchmark showed that PostgreSQL handled our expected load of 200 requests per second with room to spare, " +
  "and that the join-heavy reports were four times faster. " +
  "As a result, he agreed to PostgreSQL, and we added a note on when to revisit the choice. " +
  "The service launched on time and I learned to settle technical disagreements with data before opinions.";

export function makeSampleAttempts(): Attempt[] {
  const question = getQuestion("b-conflict");
  if (!question) throw new Error("Sample question missing from bank");
  const first = createAttempt({
    question,
    transcript: SAMPLE_FIRST_TRANSCRIPT,
    durationSeconds: 52,
    inputMode: "voice",
    now: new Date("2026-01-12T09:30:00.000Z"),
    id: "sample-attempt-1",
    sample: true,
  });
  const second = createAttempt({
    question,
    transcript: SAMPLE_SECOND_TRANSCRIPT,
    durationSeconds: 72,
    inputMode: "voice",
    now: new Date("2026-01-14T09:30:00.000Z"),
    id: "sample-attempt-2",
    sample: true,
  });
  return [first, second];
}
