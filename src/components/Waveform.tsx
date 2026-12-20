import { useEffect, useRef, type MutableRefObject } from "react";

export type WaveState = "idle" | "running" | "paused";

interface Props {
  state: WaveState;
  /** Bumped to 1 by the parent when text or speech arrives; decays each frame. */
  energyRef: MutableRefObject<number>;
}

const BARS = 76;

/**
 * Decorative activity visual. It reacts to session state and to text or speech
 * arriving, not to microphone audio: the app never opens an audio stream.
 */
export function Waveform({ state, energyRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<WaveState>(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let raf = 0;
    let t = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) {
        raf = requestAnimationFrame(draw);
        return;
      }
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const s = stateRef.current;
      energyRef.current = energyRef.current < 0.002 ? 0 : energyRef.current * 0.96;
      const e = energyRef.current;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      if (s === "paused") {
        grad.addColorStop(0, "#4b5469");
        grad.addColorStop(1, "#4b5469");
      } else {
        grad.addColorStop(0, "#2dd4bf");
        grad.addColorStop(0.55, "#2dd4bf");
        grad.addColorStop(1, "#ff6b57");
      }
      ctx.fillStyle = grad;

      const gap = 3;
      const bw = Math.max(2, (w - gap * (BARS - 1)) / BARS);
      for (let i = 0; i < BARS; i++) {
        const pos = i / (BARS - 1);
        const envelope = Math.pow(Math.sin(pos * Math.PI), 0.7);
        const a = Math.abs(Math.sin(t * 2 + i * 0.45) + Math.sin(t * 3.1 + i * 0.21) * 0.6) / 1.6;
        const b = Math.abs(Math.sin(t * 4.3 + i * 0.9));
        let amp: number;
        if (s === "running") amp = 0.1 + 0.22 * a + e * 0.6 * b;
        else if (s === "paused") amp = 0.04;
        else amp = 0.05 + 0.03 * Math.abs(Math.sin(i * 0.5));
        const bh = Math.max(3, h * amp * (0.35 + 0.65 * envelope) * 2);
        const x = i * (bw + gap);
        const y = (h - bh) / 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, bw, bh, Math.min(bw / 2, 3));
        else ctx.rect(x, y, bw, bh);
        ctx.fill();
      }

      if (s === "running" && !reduceMotion) t += 0.035;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [energyRef]);

  return <canvas ref={canvasRef} className="waveform" aria-hidden="true" data-state={state} />;
}
