# Limitations

## What the feedback is not

- **Not AI.** Feedback comes from phrase patterns, a filler list and counts. It cannot judge whether an answer is true, relevant, technically correct or persuasive.
- **No audio analysis.** The app does not detect emotion, tone, confidence, hesitation or vocal quality. It only sees text and the session timer.
- **A practice signal, not a prediction.** The 0-100 score does not predict interview outcomes.

## Structure detection

- STAR and design detection looks for wording. An answer can describe a result without any of the cue phrases and be marked "not detected". An answer can also use the cue phrases without saying anything useful and be marked "detected". Cue weights were tuned on a small set of example answers, not on real interview data.
- English only.
- Phrases such as "my team" can appear anywhere, so Situation is easier to trigger than Result.
- Detection ignores order. A Result described first still counts.
- System design detection has no notion of whether the design is sound.

## Filler words

- "like", "kind of" and "sort of" use context rules, which miss some fillers and flag some legitimate uses. "actually", "basically" and similar words are counted every time they appear.
- Browsers usually do not transcribe "um" and "uh". Recognizers often drop them, so spoken sessions can under-count hesitation sounds. Typed text counts whatever you type.
- Punctuation from speech recognition is inconsistent, which affects the comma-based "like" rule.

## Pace and timing

- Words per minute uses the active timer, which includes pauses and thinking time. It is lower than articulation rate.
- Typed answers are not graded for pace, because typing speed says nothing about speaking speed. Pasted text gives a meaningless pace.
- Pausing the session stops the clock, but speech that is still being processed at the moment of the click can land after it.

## Speech recognition

- Depends on the Web Speech API: available in Chromium-based browsers and Safari, not in Firefox. Behaviour and accuracy differ per browser.
- In Chrome and Edge, audio may be sent to the browser vendor's service, and recognition can fail offline (`network` error).
- Recognition can stop on its own after silence. The app restarts it while a session runs, but a short gap is possible.
- Only `en-US` is requested. The language is not configurable in the UI.
- The microphone needs a secure context (`https://` or `localhost`).
- Voice input has been tested in this repository only against a stubbed API, not against a live recognizer in each browser.

## Data

- History lives in `localStorage` for one browser profile. It does not sync, and clearing site data deletes it. Private windows do not keep it.
- Capped at 50 attempts. There is no import, only export.
- `localStorage` is not encrypted. Anyone with access to the browser profile can read saved transcripts.
- The sample attempts are scripted examples with fixed timings, not real recordings.

## Question bank

- 24 questions, written for this project. They are not taken from any company's interview process. Suggested word ranges and target times are rough guides.

## Not built

- No accounts, sync, or sharing.
- No server-side transcription or model-written feedback. The AWS Transcribe and Bedrock design in [ARCHITECTURE.md](ARCHITECTURE.md) is a sketch only and is not built or deployed.
- No automated accessibility audit. Controls are labelled and keyboard reachable, but the app has not been tested with a screen reader.
