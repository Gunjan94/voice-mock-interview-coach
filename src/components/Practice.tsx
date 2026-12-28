import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appendSpeech, countFillers, countWords } from "../lib/analysis";
import {
  CATEGORY_LABEL,
  DIFFICULTY_ORDER,
  filterQuestions,
  formatSeconds,
  getQuestion,
  QUESTIONS,
} from "../lib/questions";
import { createAttempt, resolveInputMode } from "../lib/session";
import { createRecognizer, isSpeechSupported, type Recognizer } from "../lib/speech";
import { previousAttemptFor } from "../lib/storage";
import type { Attempt, Category, Difficulty } from "../lib/types";
import { Feedback } from "./Feedback";
import { TimerRing } from "./TimerRing";
import { Waveform } from "./Waveform";

type Phase = "idle" | "running" | "paused" | "finished";

interface Props {
  history: Attempt[];
  onSave: (attempt: Attempt) => void;
  /** False while another tab is shown. A running session is paused so the microphone is released. */
  active: boolean;
}

function useStopwatch() {
  const [elapsedMs, setElapsedMs] = useState(0);
  const acc = useRef(0);
  const since = useRef<number | null>(null);

  const read = useCallback(() => acc.current + (since.current !== null ? performance.now() - since.current : 0), []);

  useEffect(() => {
    const id = setInterval(() => {
      if (since.current !== null) setElapsedMs(read());
    }, 200);
    return () => clearInterval(id);
  }, [read]);

  return {
    elapsedMs,
    read,
    start() {
      if (since.current === null) since.current = performance.now();
    },
    pause() {
      if (since.current !== null) {
        acc.current += performance.now() - since.current;
        since.current = null;
      }
      setElapsedMs(acc.current);
    },
    reset() {
      acc.current = 0;
      since.current = null;
      setElapsedMs(0);
    },
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Practice({ history, onSave, active }: Props) {
  const speechSupported = useMemo(() => isSpeechSupported(), []);
  const [category, setCategory] = useState<Category>("behavioral");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");
  const [questionId, setQuestionId] = useState(QUESTIONS[0].id);
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [micOn, setMicOn] = useState(false);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [hintCount, setHintCount] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [finishing, setFinishing] = useState(false);

  const clock = useStopwatch();
  const transcriptRef = useRef("");
  const usedVoice = useRef(false);
  const typedEdits = useRef(false);
  const recognizer = useRef<Recognizer | null>(null);
  const energy = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const questions = filterQuestions(category, difficulty);
  const question = getQuestion(questionId) ?? questions[0];
  const busy = phase === "running" || phase === "paused" || finishing;

  const setText = useCallback((next: string) => {
    transcriptRef.current = next;
    setTranscript(next);
  }, []);

  useEffect(
    () => () => {
      recognizer.current?.stop();
    },
    [],
  );

  const startRecognizer = useCallback(() => {
    if (!micOn || !speechSupported) return;
    if (!recognizer.current) {
      recognizer.current = createRecognizer({
        onFinal: (text) => {
          if (!text) return;
          usedVoice.current = true;
          energy.current = 1;
          setText(appendSpeech(transcriptRef.current, text));
        },
        onInterim: (text) => {
          setInterim(text);
          if (text) energy.current = Math.max(energy.current, 0.8);
        },
        onError: (message, fatal) => {
          setNotice(message);
          if (fatal) setListening(false);
        },
      });
    }
    if (recognizer.current) {
      recognizer.current.start();
      setListening(true);
    }
  }, [micOn, speechSupported, setText]);

  const stopRecognizer = useCallback(() => {
    recognizer.current?.stop();
    setListening(false);
  }, []);

  const chooseCategory = (c: Category) => {
    setCategory(c);
    const list = filterQuestions(c, difficulty);
    const fallback = filterQuestions(c, "all");
    setQuestionId((list[0] ?? fallback[0]).id);
    setHintCount(0);
  };

  const chooseDifficulty = (d: Difficulty | "all") => {
    setDifficulty(d);
    const list = filterQuestions(category, d);
    if (!list.some((q) => q.id === questionId) && list[0]) setQuestionId(list[0].id);
    setHintCount(0);
  };

  const chooseQuestion = (id: string) => {
    if (busy) return;
    if (phase === "finished") resetSession();
    setQuestionId(id);
    setHintCount(0);
  };

  function resetSession() {
    setAttempt(null);
    setPhase("idle");
    setText("");
    setInterim("");
    setNotice(null);
    clock.reset();
  }

  const start = () => {
    setText("");
    setInterim("");
    setNotice(null);
    usedVoice.current = false;
    typedEdits.current = false;
    energy.current = 0.6;
    clock.reset();
    clock.start();
    setPhase("running");
    startRecognizer();
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const pause = () => {
    clock.pause();
    stopRecognizer();
    setInterim("");
    setPhase("paused");
  };

  const resume = () => {
    clock.start();
    startRecognizer();
    setPhase("running");
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!active && phase === "running") pause();
    // Runs only when the view changes.
  }, [active]);

  const finish = async () => {
    setFinishing(true);
    clock.pause();
    const wasListening = listening;
    stopRecognizer();
    // Browsers deliver a last final result shortly after stop().
    if (wasListening || usedVoice.current) await sleep(450);
    const mode = resolveInputMode(usedVoice.current, typedEdits.current);
    const result = createAttempt({
      question,
      transcript: transcriptRef.current,
      durationSeconds: clock.read() / 1000,
      inputMode: mode,
    });
    setInterim("");
    setAttempt(result);
    setPhase("finished");
    setFinishing(false);
  };

  const onType = (value: string) => {
    typedEdits.current = true;
    energy.current = Math.max(energy.current, 0.55);
    setText(value);
  };

  const elapsedSeconds = clock.elapsedMs / 1000;
  const words = countWords(transcript);
  const liveFillers = useMemo(() => countFillers(transcript).total, [transcript]);
  const livePace =
    usedVoice.current && elapsedSeconds >= 10 && words > 0 ? Math.round(words / (elapsedSeconds / 60)) : null;
  const pendingWords = countWords(interim);
  const waveState = phase === "running" ? "running" : phase === "paused" ? "paused" : "idle";

  if (phase === "finished" && attempt) {
    return (
      <Feedback
        attempt={attempt}
        previous={previousAttemptFor(history, attempt)}
        saved={history.some((h) => h.id === attempt.id)}
        onSave={() => onSave(attempt)}
        onClose={() => {
          const unsaved = !history.some((h) => h.id === attempt.id) && attempt.analysis.wordCount > 0;
          if (unsaved && !window.confirm("This attempt is not saved. Practice again and discard it?")) return;
          resetSession();
        }}
        closeLabel="Practice again"
      />
    );
  }

  return (
    <div className="practice">
      <aside className="question-rail" aria-label="Question bank">
        <div className="seg" role="group" aria-label="Question type">
          {(["behavioral", "system-design"] as Category[]).map((c) => (
            <button
              key={c}
              type="button"
              className={category === c ? "on" : ""}
              aria-pressed={category === c}
              disabled={busy}
              onClick={() => chooseCategory(c)}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="chips filter" role="group" aria-label="Difficulty">
          {(["all", ...DIFFICULTY_ORDER] as Array<Difficulty | "all">).map((d) => (
            <button
              key={d}
              type="button"
              className={`chip ${difficulty === d ? "on" : ""}`}
              aria-pressed={difficulty === d}
              disabled={busy}
              onClick={() => chooseDifficulty(d)}
            >
              {d}
            </button>
          ))}
        </div>
        <ul className="question-list">
          {questions.map((q) => (
            <li key={q.id}>
              <button
                type="button"
                className={`q-card ${q.id === question.id ? "on" : ""}`}
                aria-current={q.id === question.id}
                disabled={busy}
                onClick={() => chooseQuestion(q.id)}
              >
                <span className={`badge ${q.difficulty}`}>{q.difficulty}</span>
                <span className="q-text">{q.prompt}</span>
                <span className="q-time">{formatSeconds(q.targetSeconds)}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="stage" aria-label="Practice stage">
        <div className="stage-head">
          <p className="eyebrow">
            {CATEGORY_LABEL[question.category]} · {question.difficulty}
          </p>
          <h2 data-testid="question-prompt">{question.prompt}</h2>
          <div className="hints">
            {hintCount < question.hints.length ? (
              <button type="button" className="btn small ghost" onClick={() => setHintCount((n) => n + 1)}>
                {hintCount === 0 ? "Show a hint" : "Show another hint"} ({hintCount}/{question.hints.length})
              </button>
            ) : (
              <span className="muted small-text">All hints shown</span>
            )}
            {hintCount > 0 && (
              <ol className="hint-list" data-testid="hint-list">
                {question.hints.slice(0, hintCount).map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="console" data-state={phase}>
          <div className="console-top">
            <span className={`live-light ${phase === "running" ? "on" : ""}`} data-testid="session-state">
              {phase === "running" ? "Session live" : phase === "paused" ? "Paused" : "Ready"}
            </span>
            {listening && <span className="listening">Listening via browser speech recognition</span>}
          </div>
          <div className="console-body">
            <TimerRing elapsedSeconds={elapsedSeconds} targetSeconds={question.targetSeconds} state={phase} />
            <div className="console-side">
              <Waveform state={waveState} energyRef={energy} />
              <p className="wave-caption">Activity visual. It moves with your session and input, not with audio levels.</p>
              <div className="controls">
                {phase === "idle" && (
                  <button type="button" className="btn primary big" onClick={start}>
                    Start session
                  </button>
                )}
                {phase === "running" && (
                  <button type="button" className="btn big" onClick={pause}>
                    Pause
                  </button>
                )}
                {phase === "paused" && (
                  <button type="button" className="btn primary big" onClick={resume}>
                    Resume
                  </button>
                )}
                {(phase === "running" || phase === "paused") && (
                  <button type="button" className="btn coral big" onClick={finish} disabled={finishing}>
                    {finishing ? "Finishing..." : "Finish & get feedback"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mic-row">
          <label className={`switch ${!speechSupported ? "disabled" : ""}`}>
            <input
              type="checkbox"
              checked={micOn && speechSupported}
              disabled={!speechSupported || busy}
              onChange={(e) => setMicOn(e.target.checked)}
            />
            <span className="slider" aria-hidden="true" />
            <span>Use microphone (browser speech recognition)</span>
          </label>
          <p className="support-note" data-testid="support-note">
            {speechSupported
              ? "Speech recognition is available in this browser and the microphone is off until you turn it on. If you do, your browser may send audio to its vendor's speech service to produce text. This app does not record or upload audio. You can always type instead."
              : "This browser does not support the Web Speech API (Firefox is one example), so voice input is off. Type your answer below; timing and feedback work the same."}
          </p>
          {notice && (
            <p className="notice" role="status" data-testid="speech-notice">
              {notice}
            </p>
          )}
        </div>

        <div className="transcript-panel">
          <div className="transcript-head">
            <label htmlFor="transcript">Your answer (transcript)</label>
            <div className="live-stats" aria-live="off">
              <span>
                <b data-testid="word-count">{words}</b> words
                {pendingWords > 0 ? ` (+${pendingWords} pending)` : ""}
              </span>
              <span>
                <b>{liveFillers}</b> fillers
              </span>
              <span>
                <b>{livePace ?? "–"}</b> wpm
              </span>
            </div>
          </div>
          <textarea
            id="transcript"
            ref={textareaRef}
            value={transcript}
            readOnly={phase !== "running"}
            onChange={(e) => onType(e.target.value)}
            placeholder={
              phase === "idle"
                ? "Press Start session, then speak or type your answer here."
                : phase === "paused"
                  ? "Paused. Resume to keep answering."
                  : "Speak or type your answer..."
            }
            rows={9}
            spellCheck
          />
          {interim && (
            <p className="interim" data-testid="interim">
              {interim}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
