import { formatSeconds } from "../lib/questions";

interface Props {
  elapsedSeconds: number;
  targetSeconds: number;
  state: "idle" | "running" | "paused" | "finished";
}

const R = 86;
const CIRC = 2 * Math.PI * R;

export function TimerRing({ elapsedSeconds, targetSeconds, state }: Props) {
  const ratio = targetSeconds > 0 ? elapsedSeconds / targetSeconds : 0;
  const over = ratio > 1;
  const dash = CIRC * Math.min(1, ratio);
  return (
    <div className={`timer-ring ${over ? "over" : ""}`} data-state={state}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r={R} className="ring-track" />
        <circle
          cx="100"
          cy="100"
          r={R}
          className="ring-fill"
          strokeDasharray={`${dash} ${CIRC}`}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className="timer-readout">
        <span className="timer-time" role="timer" aria-label="Elapsed time" data-testid="timer">
          {formatSeconds(elapsedSeconds)}
        </span>
        <span className="timer-target">target {formatSeconds(targetSeconds)}</span>
      </div>
    </div>
  );
}
