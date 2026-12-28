# Booth: voice mock interview coach

Practice behavioral and system design interview answers by typing, or by dictating with your browser's speech recognition, with a timer and deterministic feedback on structure, filler words, pace and answer length. The app is a static page with no backend. Typed answers stay in your browser. If you turn on the microphone, your browser's speech service handles the audio.

This is not an AI product. Feedback comes from fixed rules and word lists you can read in [`src/lib/analysis.ts`](src/lib/analysis.ts). The app does not detect emotion, tone or confidence from audio.

![Session in progress](docs/images/02-session-live.png)

| | |
|---|---|
| ![Feedback](docs/images/03-feedback.png) | ![History comparison](docs/images/04-history-compare.png) |

More screenshots: [practice ready](docs/images/01-practice-ready.png), [privacy page](docs/images/05-privacy.png), [mobile](docs/images/06-mobile.png).

## Features

- **Question bank:** 12 behavioral and 12 system design prompts, each with a difficulty, a target time, a suggested answer length and three hints.
- **Session controls:** start, pause, resume and finish, with a timer ring against the target time and a live word, filler and pace readout.
- **Dictation or text:** the microphone is off until you turn it on. It then uses the browser's Web Speech API where it exists. A text box is always available, and the app says plainly when voice is unsupported or the microphone is denied.
- **Deterministic feedback:**
  - STAR detection (Situation, Task, Action, Result) for behavioral questions, with the matched phrases shown as evidence.
  - A requirements / scale / core design / trade-offs check for system design questions.
  - Filler word count and rate per 100 words, with fillers highlighted in the transcript.
  - Words per minute, graded for spoken answers only (typed answers show no pace grade).
  - Answer length against the question's suggested range, plus ownership ("I" versus "we") and "no numbers" prompts.
  - Up to six short, prioritised improvement prompts and a 0-100 practice score.
- **History:** attempts are saved to `localStorage`, can be reopened, deleted, charted as a trend and compared two at a time.
- **Export:** a standalone HTML report (no scripts, no external requests) and JSON, for one attempt or the whole history.
- **Sample session:** "Load sample session" in History adds two attempts on the same question (a loose answer and a structured one) so comparison can be tried straight away.

## Run it

Requires Node 20 or newer. Packages come from the public npm registry.

```bash
npm install
npm run dev        # http://127.0.0.1:5176
```

## Checks

```bash
npm run lint         # tsc --noEmit
npm test             # vitest unit tests (123)
npm run build        # type-check and production build
npm run test:e2e     # Playwright browser tests (16), builds the app and tests the preview server
npm run screenshots  # regenerate docs/images (needs Chromium from Playwright)
```

First time only: `npx playwright install chromium`.

The unit tests cover STAR and design detection, filler words, pace and length, scoring and session summaries, the HTML and JSON report, history storage, and a table of labelled good and bad answers that must keep their detected parts and score band. The browser tests use the text fallback by default (the Web Speech API is removed from the page) for: starting, pausing and finishing a session, saving and reopening history after a reload, comparing attempts, and downloading the HTML and JSON reports. Further tests stub the Web Speech API to cover the voice path, a denied microphone and the opt-in default, and check the negation, non-English, storage-failure and discard-confirmation behaviour. Every browser test fails on a Content Security Policy violation.

## Privacy

- The app does not record or upload audio, and it opens no microphone stream of its own.
- The microphone is off by default. If you switch it on, the **browser's** speech recognition runs. In Chrome and Edge it may send audio to the browser vendor's service. That is the browser's behaviour, not this app's.
- Transcripts and history stay in this browser's local storage. Exports are files you download.
- No AI service, analytics or network calls for your answers.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Limitations](docs/LIMITATIONS.md)

## License

MIT, see [LICENSE](LICENSE).
