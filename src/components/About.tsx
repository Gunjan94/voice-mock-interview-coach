import { isSpeechSupported } from "../lib/speech";
import { METHOD_NOTE, PRIVACY_NOTE } from "../lib/report";
import { SCORE_WEIGHTS } from "../lib/summary";

export function About() {
  const supported = isSpeechSupported();
  return (
    <section className="about" aria-labelledby="about-title">
      <header className="section-head">
        <div>
          <p className="eyebrow">Privacy and method</p>
          <h2 id="about-title">How this works</h2>
        </div>
      </header>

      <div className="about-grid">
        <div className="panel" data-testid="privacy-note">
          <h3>Privacy</h3>
          <p>{PRIVACY_NOTE}</p>
          <ul className="plain">
            <li>No audio is recorded, saved or uploaded by this app.</li>
            <li>The app opens no microphone stream of its own. Only the browser's speech recognition uses the microphone, and only if you turn it on.</li>
            <li>History lives in this browser's local storage. Clear it from the History tab.</li>
            <li>No AI service, analytics or network calls for your answers. The one exception is the browser's own speech service, if you turn the microphone on.</li>
          </ul>
        </div>

        <div className="panel">
          <h3>This browser</h3>
          <p className={supported ? "ok-text" : "warn-text"} data-testid="browser-support">
            {supported
              ? "Web Speech API available: voice input can be used."
              : "Web Speech API not available: use text input. Everything else works."}
          </p>
          <p className="muted small-text">
            Support varies. Chromium-based browsers and Safari expose speech recognition; Firefox does not. Recognition
            accuracy and where audio is processed depend on the browser.
          </p>
        </div>

        <div className="panel">
          <h3>What the feedback is</h3>
          <p>{METHOD_NOTE}</p>
          <ul className="plain">
            <li>
              <b>Behavioral:</b> looks for Situation, Task, Action and Result phrasing (for example "my goal was",
              "I built", "as a result", numbers with units).
            </li>
            <li>
              <b>System design:</b> looks for requirements, scale estimates, core components and trade-offs.
            </li>
            <li>
              <b>Fillers:</b> counts um, uh, er, hmm, you know, I mean, basically, literally, honestly, actually, and "like", "kind of", "sort of" in filler contexts.
            </li>
            <li>
              <b>Pace:</b> words per minute over the active timer. 120-170 is treated as good. Typed answers are not
              graded for pace.
            </li>
          </ul>
        </div>

        <div className="panel">
          <h3>Score weights</h3>
          <table className="compare-table">
            <tbody>
              <tr>
                <td>Structure</td>
                <td>{Math.round(SCORE_WEIGHTS.structure * 100)}%</td>
              </tr>
              <tr>
                <td>Filler words</td>
                <td>{Math.round(SCORE_WEIGHTS.fillers * 100)}%</td>
              </tr>
              <tr>
                <td>Length</td>
                <td>{Math.round(SCORE_WEIGHTS.length * 100)}%</td>
              </tr>
              <tr>
                <td>Pace (voice only)</td>
                <td>{Math.round(SCORE_WEIGHTS.pace * 100)}%</td>
              </tr>
            </tbody>
          </table>
          <p className="muted small-text">
            When pace is not graded, the other weights are rescaled. The score is a practice signal, not a prediction
            of interview outcomes.
          </p>
        </div>
      </div>
    </section>
  );
}
