# Architecture

Booth is a static single-page app: React 19, TypeScript and Vite. There is no backend. All analysis is pure TypeScript that runs in the browser and is covered by unit tests.

## Layout

```
src/
  lib/                    pure logic, no React, no DOM except where noted
    types.ts              shared types (Question, Analysis, Attempt, Summary)
    questions.ts          question bank, filters, time formatting
    analysis.ts           STAR + design detection, fillers, pace, length, prompts
    summary.ts            component scores, overall score, attempt comparison
    session.ts            createAttempt(): analysis + summary + metadata
    sample.ts             two bundled sample attempts
    report.ts             standalone HTML report, JSON export, privacy/method text
    storage.ts            localStorage history (validated on load)
    speech.ts             Web Speech API wrapper (browser only)
    download.ts           Blob download helper (browser only)
  components/             Practice, Feedback, History, About, Waveform, TimerRing
  App.tsx                 tab shell and history state
tests/                    vitest unit tests for src/lib
e2e/                      Playwright browser tests and screenshot script
```

## Data flow

```
Practice (UI)
  timer (performance.now, pausable) ─────────────┐
  textarea (typing)  ──┐                         │
  speech.ts (optional) ┴─> transcript string     │
                                                 v
                       createAttempt({question, transcript, durationSeconds, inputMode})
                                                 │
                         analysis.ts ── analyzeAnswer() ──> Analysis
                         summary.ts  ── summarizeAnalysis() ──> Summary
                                                 │
                                       Attempt (plain JSON)
                       ┌─────────────────────────┼───────────────────────┐
                       v                         v                       v
                 Feedback view          storage.ts -> localStorage   report.ts -> HTML / JSON download
```

An `Attempt` is plain JSON that already contains its analysis and summary, so saved history never needs to be re-analysed and exports are self-describing.

## Analysis rules

All checks are deterministic: the same transcript, duration and mode always give the same result.

- **Structure cues.** Each component (for example Result) has a list of weighted regular-expression cues. A component counts as detected when matched cue weight reaches 1. Weak cues (such as "my team") carry 0.5 and stop counting after a cap. Identical phrases count once. If most word triples in the answer are repeats, cue weight is scaled down towards zero, so repeating cue phrases does not read as structure. A single first-person past-tense verb ("I built") is enough for Action, and verbs coordinated after it in the same sentence ("I diagnosed X, rolled back Y and wrote Z") are listed as evidence. A stop-list excludes non-actions ("I wanted", "I needed"). Result needs outcome phrasing ("as a result", "ended up", "which led to"), not the bare word "result".
- **Negation.** A cue is ignored when not, never, no, nothing, without or a word ending in n't sits within three words before it in the same clause, or directly after it.
- **Non-English.** If most letters are outside the Latin script, the answer is not scored and the feedback says it is English-only. Words are counted with Unicode letters and digits.
- **Fillers.** A word list (um, uh, er, hmm, you know, I mean, basically, literally, honestly, actually, obviously, or whatever, and stuff). "like", "kind of" and "sort of" count only in filler contexts: next to a comma, after "was", "so", "and" and similar, and not after determiners such as "this kind of".
- **Pace.** Words divided by active timer minutes. Spoken answers are graded: under 90 very slow, 90-119 slow, 120-170 good, 171-200 fast, above 200 very fast. Typed answers report a number but are not graded. Under 20 seconds or 20 words a spoken answer is "too short to grade".
- **Length.** Each question carries a suggested word range. Over-time is flagged at 1.5 times the target (spoken answers only).
- **Score.** Weighted average: structure 45%, fillers 20%, length 20%, pace 15%. When pace is not graded the other weights are rescaled. Score bands: 85+ Strong, 70+ Solid, 50+ Developing, below that Needs work.

## Speech input

`speech.ts` wraps `SpeechRecognition` / `webkitSpeechRecognition` with `continuous` and `interimResults`. Final results are appended to the transcript; interim results are shown below the text box. Browsers end recognition after silence, so the wrapper restarts it while a session is running. Errors such as `not-allowed` or `network` stop voice input, show a message and leave typing available.

The app never calls `getUserMedia`. The waveform on the practice screen is decorative: it is driven by session state and by text or speech events arriving, not by audio levels.

Input mode is recorded as `voice` (speech only), `text` (typing only) or `mixed` (both).

## Persistence

History is stored under `vmic.history.v1` in `localStorage`, newest first, capped at 50 attempts. On load, corrupt JSON is ignored and each entry is shape-checked, so a bad entry cannot crash the app.

## Report

`buildHtmlReport()` returns one HTML document with inline CSS. It contains no scripts and makes no network requests. All text from the user is HTML-escaped. The report includes the privacy and method notes.

## Testing

- `tests/*.test.ts`: unit tests for the pure logic in `src/lib`.
- `e2e/app.spec.ts`: Playwright against the production build served by `vite preview`, in Chromium. The Web Speech API is removed from the page for the text-fallback tests. Four tests inject a stub `SpeechRecognition` to cover the voice path, the microphone default and releasing the microphone when the Practice tab is left.
- CI (`.github/workflows/ci.yml`) runs type-check, unit tests, build and browser tests.

## Not built: server-side transcription

Speech-to-text comes only from the browser's Web Speech API. Server-side transcription or model-written feedback would send audio off the device and make scores non-deterministic, so it is out of scope.
