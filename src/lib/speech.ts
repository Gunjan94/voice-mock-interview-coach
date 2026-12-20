/** Minimal typings for the Web Speech API, which is not in lib.dom.d.ts. */
interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
  length: number;
}
interface SpeechResultList {
  length: number;
  [index: number]: SpeechResult;
}
interface SpeechResultEvent {
  resultIndex: number;
  results: SpeechResultList;
}
interface SpeechErrorEvent {
  error: string;
}
export interface RecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export interface RecognizerHandlers {
  onFinal: (text: string) => void;
  onInterim: (text: string) => void;
  /** `fatal` means recognition has stopped and will not restart on its own. */
  onError: (message: string, fatal: boolean) => void;
}

export interface Recognizer {
  start(): void;
  stop(): void;
}

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Microphone permission was denied. Continue by typing, or allow the microphone and start again.",
  "service-not-allowed": "This browser blocked its speech service. Continue by typing.",
  "audio-capture": "No microphone was found. Continue by typing.",
  network: "The browser's speech service could not be reached. Continue by typing.",
  "language-not-supported": "This browser does not support English speech recognition. Continue by typing.",
};

export function createRecognizer(handlers: RecognizerHandlers, lang = "en-US"): Recognizer | null {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = lang;

  let wantRunning = false;

  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      const text = result[0]?.transcript ?? "";
      if (result.isFinal) handlers.onFinal(text.trim());
      else interim += text;
    }
    handlers.onInterim(interim.trim());
  };

  rec.onerror = (e) => {
    if (e.error === "no-speech" || e.error === "aborted") return;
    const message = ERROR_MESSAGES[e.error] ?? `Speech recognition stopped (${e.error}). Continue by typing.`;
    wantRunning = false;
    handlers.onInterim("");
    handlers.onError(message, true);
  };

  // Browsers end continuous recognition after a stretch of silence; restart while the session runs.
  rec.onend = () => {
    handlers.onInterim("");
    if (!wantRunning) return;
    setTimeout(() => {
      if (!wantRunning) return;
      try {
        rec.start();
      } catch {
        // start() throws if already started; ignore.
      }
    }, 150);
  };

  return {
    start() {
      wantRunning = true;
      try {
        rec.start();
      } catch {
        // Already started.
      }
    },
    stop() {
      wantRunning = false;
      try {
        rec.stop();
      } catch {
        // Already stopped.
      }
    },
  };
}
