import { useCallback, useState } from "react";
import { About } from "./components/About";
import { History } from "./components/History";
import { Practice } from "./components/Practice";
import { addAttempt, loadHistory, removeAttempt, saveHistory } from "./lib/storage";
import type { Attempt } from "./lib/types";

type View = "practice" | "history" | "about";

function Logo() {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#121620" stroke="#232a3a" />
      {[8, 13, 18, 23, 28, 33].map((x, i) => {
        const hs = [8, 18, 26, 14, 20, 6];
        return (
          <rect key={x} x={x - 1.5} y={20 - hs[i] / 2} width="3" height={hs[i]} rx="1.5" fill={i < 4 ? "#2dd4bf" : "#ff6b57"} />
        );
      })}
    </svg>
  );
}

export default function App() {
  const [view, setView] = useState<View>("practice");
  const [history, setHistory] = useState<Attempt[]>(() => loadHistory());

  const [saveError, setSaveError] = useState(false);

  /** Update state only when the write reaches storage, so the screen never shows data that a reload would lose. */
  const commit = useCallback((next: Attempt[]) => {
    if (saveHistory(next)) {
      setHistory(next);
      setSaveError(false);
    } else {
      setSaveError(true);
    }
  }, []);

  const handleSave = (attempt: Attempt) => commit(addAttempt(history, attempt));
  const handleAddMany = (attempts: Attempt[]) => commit(attempts.reduce((h, a) => addAttempt(h, a), history));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <h1>Booth</h1>
            <p>Mock interview coach</p>
          </div>
        </div>
        <nav aria-label="Main">
          {(
            [
              ["practice", "Practice"],
              ["history", "History"],
              ["about", "Privacy & method"],
            ] as Array<[View, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={view === id ? "on" : ""}
              aria-current={view === id ? "page" : undefined}
              onClick={() => {
                setView(id);
                setSaveError(false);
              }}
            >
              {label}
              {id === "history" && history.length > 0 && <span className="count" data-testid="history-count">{history.length}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {saveError && (
          <p className="notice" role="alert" data-testid="save-error">
            Could not save (storage full or blocked). Download the JSON instead.
          </p>
        )}
        <div hidden={view !== "practice"}>
          <Practice history={history} onSave={handleSave} active={view === "practice"} />
        </div>
        {view === "history" && (
          <History
            history={history}
            onAdd={handleAddMany}
            onRemove={(id) => commit(removeAttempt(history, id))}
            onClear={() => commit([])}
          />
        )}
        {view === "about" && <About />}
      </main>

      <footer className="footer">
        Rule-based feedback, no AI service. Audio is never recorded or uploaded by this app. Typed answers stay in this browser; if you turn on the mic, your browser's speech service handles the audio.
      </footer>
    </div>
  );
}
