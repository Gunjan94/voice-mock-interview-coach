# Limitations

## What the feedback is not

- **Not AI.** Feedback comes from phrase patterns, a filler list and counts. It cannot judge whether an answer is true, relevant, technically correct or persuasive.
- **No audio analysis.** The app does not detect emotion, tone, confidence, hesitation or vocal quality. It only sees text and the session timer.
- **A practice signal, not a prediction.** The 0-100 score does not predict interview outcomes.

## Structure detection

- STAR and design detection looks for wording. An answer can describe a result without any of the cue phrases and be marked "not detected". An answer can also use the cue phrases without saying anything useful and be marked "detected". Cue weights were tuned on a small set of example answers, not on real interview data.
- English only. If most letters are outside the Latin script, the app says "Feedback is English-only for now", does not score the answer, and still lets you save it. Other Latin-script languages are scored with English rules and will do badly.
- Negation is handled only by a simple rule: a Situation, Task or Result cue is dropped when not, never, no, nothing, without or n't sits within three words before it in the same clause. Action cues ("I built") are dropped only when a negator follows them ("I did not", "I never", "I built nothing"). Other ways of denying something ("far from", "hardly") still count, and a "no" near a real non-action cue can drop it by mistake.
- Any lowercase word after "I" counts as the action verb unless it is on a stop-list, so a present-tense or odd phrase such as "I work at" or "I ended up in meetings" can count as an action. Only first-person actions count; an answer written entirely with "we" has no Action.
- Numbers written as words ("ten minutes") are not recognised as numbers.
- A short answer can still score well on phrasing alone. Under 40 words the label is capped at Developing and the headline says "phrasing only", but the number itself is not lowered.
- The score measures phrasing and structure. A short answer that strings the cue phrases together can still look structured, and a good answer in unusual words can look weak. Repeating the same phrases is detected and does not count.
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

- The microphone option is off by default. Turning it on is the only way audio reaches a speech service. Leaving the Practice tab pauses the session and stops recognition.
- Depends on the Web Speech API: available in Chromium-based browsers and Safari, not in Firefox. Behaviour and accuracy differ per browser.
- In Chrome and Edge, audio may be sent to the browser vendor's service, and recognition can fail offline (`network` error).
- Recognition can stop on its own after silence. The app restarts it while a session runs, but a short gap is possible.
- Only `en-US` is requested. The language is not configurable in the UI.
- The microphone needs a secure context (`https://` or `localhost`).
- Voice input has been tested in this repository only against a stubbed API, not against a live recognizer in each browser.

## Data

- History lives in `localStorage` for one browser profile. It does not sync, and clearing site data deletes it. Private windows do not keep it. If the browser refuses the write (storage full or blocked), the app shows "Could not save" and nothing is added to history. Use the JSON download instead.
- Capped at 50 attempts. There is no import, only export.
- `localStorage` is not encrypted. Anyone with access to the browser profile can read saved transcripts.
- The sample attempts are scripted examples with fixed timings, not real recordings.

## Question bank

- 24 questions, written for this project. They are not taken from any company's interview process. Suggested word ranges and target times are rough guides.

## Not built

- No accounts, sync, or sharing.
- No server-side transcription or model-written feedback.
- No automated accessibility audit. Controls are labelled and keyboard reachable, but the app has not been tested with a screen reader.
