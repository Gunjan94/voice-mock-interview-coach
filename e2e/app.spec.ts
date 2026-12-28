import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const ANSWER =
  "At my previous company our team had a problem with slow releases. " +
  "My goal was to cut release time in half before the next quarter. " +
  "First, I built an automated pipeline and I wrote the rollback scripts, then I trained the team. " +
  "As a result, release time dropped by 60% and we shipped weekly. I learned to measure before changing anything.";

/** The production build ships a strict meta CSP. Any violation or blocked resource fails the test. */
let cspProblems: string[] = [];
test.beforeEach(({ page }) => {
  cspProblems = [];
  page.on("console", (m) => {
    if (/content security policy|refused to/i.test(m.text())) cspProblems.push(m.text());
  });
  page.on("pageerror", (e) => cspProblems.push(e.message));
});
test.afterEach(() => {
  expect(cspProblems).toEqual([]);
});

/** The microphone is opt-in. The checkbox sits under a styled slider, so click its label text. */
async function turnOnMic(page: Page) {
  await page.getByText("Use microphone (browser speech recognition)").click();
  await expect(page.getByLabel("Use microphone (browser speech recognition)")).toBeChecked();
}

/** Make the page behave like a browser without the Web Speech API. */
async function removeSpeech(page: Page) {
  await page.addInitScript(() => {
    for (const key of ["SpeechRecognition", "webkitSpeechRecognition"]) {
      Object.defineProperty(window, key, { value: undefined, configurable: true });
    }
  });
}

async function runTextSession(page: Page, answer = ANSWER) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByTestId("session-state")).toHaveText("Session live");
  await page.getByLabel("Your answer (transcript)").fill(answer);
  await page.getByRole("button", { name: "Finish & get feedback" }).click();
  await expect(page.getByTestId("feedback")).toBeVisible();
}

test.describe("text fallback", () => {
  test.beforeEach(async ({ page }) => removeSpeech(page));

  test("shows a browser-support note, runs a timed session, and gives feedback", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("support-note")).toContainText("does not support the Web Speech API");
    await expect(page.getByLabel("Use microphone (browser speech recognition)")).toBeDisabled();

    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByTestId("session-state")).toHaveText("Session live");

    const box = page.getByLabel("Your answer (transcript)");
    await box.fill("My goal was to ship");
    await expect(page.getByTestId("word-count")).toHaveText("5");

    // Timer ticks while running and holds while paused.
    await expect(page.getByTestId("timer")).toHaveText("00:01", { timeout: 4000 });
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByTestId("session-state")).toHaveText("Paused");
    const frozen = await page.getByTestId("timer").textContent();
    await page.waitForTimeout(1300);
    await expect(page.getByTestId("timer")).toHaveText(frozen ?? "");
    await expect(box).toHaveJSProperty("readOnly", true);
    await page.getByRole("button", { name: "Resume" }).click();

    await box.fill(ANSWER);
    await page.getByRole("button", { name: "Finish & get feedback" }).click();

    await expect(page.getByTestId("feedback")).toBeVisible();
    await expect(page.getByTestId("structure-situation")).toContainText("detected");
    await expect(page.getByTestId("structure-task")).toContainText("detected");
    await expect(page.getByTestId("structure-action")).toContainText("detected");
    await expect(page.getByTestId("structure-result")).toContainText("detected");
    await expect(page.getByTestId("stat-words")).toHaveText("61");
    await expect(page.getByTestId("stat-fillers")).toHaveText("0");
    await expect(page.getByTestId("overall-score")).not.toHaveText("0");
    await expect(page.getByTestId("prompts").locator("li").first()).toBeVisible();
  });

  test("flags fillers and missing STAR parts for a weak answer", async ({ page }) => {
    await runTextSession(page, "Um, so basically we kind of fixed it, you know, and uh it was fine, like, I guess.");
    await expect(page.getByTestId("structure-result")).toContainText("not detected");
    await expect(page.getByTestId("stat-fillers")).not.toHaveText("0");
    await expect(page.getByTestId("transcript-view").locator("mark").first()).toBeVisible();
    await expect(page.getByTestId("prompts")).toContainText("filler");
  });

  test("saves to history, reopens it after a reload, and compares attempts", async ({ page }) => {
    await runTextSession(page);
    await page.getByRole("button", { name: "Save to history" }).click();
    await expect(page.getByRole("button", { name: "Saved to history ✓" })).toBeDisabled();
    await expect(page.getByTestId("history-count")).toHaveText("1");

    await page.reload();
    await page.getByRole("navigation").getByRole("button", { name: /History/ }).click();
    await expect(page.getByTestId("history-item")).toHaveCount(1);
    await expect(page.getByTestId("history-item")).toContainText("disagreed with a teammate");
    await page.getByRole("button", { name: "Open" }).click();
    await expect(page.getByTestId("feedback")).toContainText("Session feedback");
    await expect(page.getByTestId("stat-words")).toHaveText("61");
    await page.getByRole("button", { name: "Back to history" }).click();

    // Load the bundled sample pair and compare the two sample attempts.
    await page.getByRole("button", { name: "Load sample session" }).click();
    await expect(page.getByTestId("history-item")).toHaveCount(3);
    const items = page.getByTestId("history-item");
    await items.filter({ hasText: "sample" }).nth(0).getByRole("checkbox").check();
    await items.filter({ hasText: "sample" }).nth(1).getByRole("checkbox").check();
    await expect(page.getByTestId("compare-panel")).toContainText("Improved");

    // Delete removes an attempt and persists.
    await items.first().getByRole("button", { name: "Delete attempt" }).click();
    await expect(page.getByTestId("history-item")).toHaveCount(2);
  });

  test("downloads an HTML report and a JSON export", async ({ page }) => {
    await runTextSession(page);

    const [htmlDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download HTML report" }).click(),
    ]);
    expect(htmlDownload.suggestedFilename()).toMatch(/^interview-report-b-conflict-\d{4}-\d{2}-\d{2}\.html$/);
    const html = fs.readFileSync((await htmlDownload.path())!, "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("STAR structure");
    expect(html).toContain("does not record or upload audio");
    expect(html).toContain("No AI service is used");
    expect(html).not.toMatch(/<script/i);

    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download JSON" }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);
    const parsed = JSON.parse(fs.readFileSync((await jsonDownload.path())!, "utf8"));
    expect(parsed.schema).toBe("voice-mock-interview-coach/v1");
    expect(parsed.attempts).toHaveLength(1);
    expect(parsed.attempts[0].analysis.wordCount).toBe(61);
    expect(parsed.attempts[0].inputMode).toBe("text");
  });

  test("lets you switch to system design and reveal hints", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "System design" }).click();
    await expect(page.getByTestId("question-prompt")).toContainText("Design");
    await page.getByRole("button", { name: /Show a hint/ }).click();
    await expect(page.getByTestId("hint-list").locator("li")).toHaveCount(1);
    await page.getByRole("button", { name: "Start session" }).click();
    await page
      .getByLabel("Your answer (transcript)")
      .fill("Let me clarify the requirements first. Assume 10 million users and about 2000 requests per second. The API sits behind a load balancer with a cache and a database. The trade-off is consistency versus availability.");
    await page.getByRole("button", { name: "Finish & get feedback" }).click();
    await expect(page.getByTestId("feedback")).toContainText("Design structure");
    await expect(page.getByTestId("structure-requirements")).toContainText("detected");
    await expect(page.getByTestId("structure-tradeoffs")).toContainText("detected");
  });

  test("the built page carries a strict CSP and neutral wording", async ({ page }) => {
    await page.goto("/");
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("unsafe-inline");
    await expect(page).toHaveTitle("Booth — Mock interview coach");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /optional dictation/);
  });

  test("privacy page states that audio is not recorded or uploaded", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Privacy & method" }).click();
    await expect(page.getByTestId("privacy-note")).toContainText("does not record or upload audio");
    await expect(page.getByTestId("privacy-note")).toContainText("No AI service");
    await expect(page.getByTestId("browser-support")).toContainText("not available");
  });
});

test.describe("voice path with a stubbed Web Speech API", () => {
  test("appends recognised speech to the transcript and marks the attempt as voice", async ({ page }) => {
    await page.addInitScript(() => {
      class FakeRecognition {
        continuous = false;
        interimResults = false;
        lang = "";
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        private timers: number[] = [];
        private emit(text: string, isFinal: boolean) {
          const result = Object.assign([{ transcript: text }], { isFinal });
          this.onresult?.({ resultIndex: 0, results: [result] });
        }
        start() {
          this.timers.push(window.setTimeout(() => this.emit("um I led", false), 150));
          this.timers.push(window.setTimeout(() => this.emit("I led a migration of our billing service", true), 400));
          this.timers.push(window.setTimeout(() => this.emit("As a result we launched on time", true), 800));
        }
        stop() {
          this.timers.forEach((t) => clearTimeout(t));
          this.timers = [];
          setTimeout(() => this.onend?.(), 0);
        }
        abort() {
          this.stop();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", { value: FakeRecognition, configurable: true });
      Object.defineProperty(window, "webkitSpeechRecognition", { value: FakeRecognition, configurable: true });
    });

    await page.goto("/");
    await expect(page.getByTestId("support-note")).toContainText("Speech recognition is available");
    const mic = page.getByLabel("Use microphone (browser speech recognition)");
    await expect(mic).not.toBeChecked();
    await turnOnMic(page);

    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByText("Listening via browser speech recognition")).toBeVisible();
    await expect(page.getByTestId("interim")).toContainText("um I led");
    await expect(page.getByLabel("Your answer (transcript)")).toHaveValue(
      "I led a migration of our billing service As a result we launched on time",
      { timeout: 4000 },
    );
    await expect(page.getByTestId("word-count")).toHaveText("15");

    await page.getByRole("button", { name: "Finish & get feedback" }).click();
    await expect(page.getByTestId("feedback")).toContainText("voice input");
    await expect(page.getByTestId("stat-words")).toHaveText("15");
  });

  test("shows a clear message and keeps text input when microphone permission is denied", async ({ page }) => {
    await page.addInitScript(() => {
      class DeniedRecognition {
        continuous = false;
        interimResults = false;
        lang = "";
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: { error: string }) => void) | null = null;
        onend: (() => void) | null = null;
        start() {
          setTimeout(() => this.onerror?.({ error: "not-allowed" }), 100);
        }
        stop() {}
        abort() {}
      }
      Object.defineProperty(window, "webkitSpeechRecognition", { value: DeniedRecognition, configurable: true });
      Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    });
    await page.goto("/");
    await turnOnMic(page);
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByTestId("speech-notice")).toContainText("Microphone permission was denied");
    await page.getByLabel("Your answer (transcript)").fill("I typed this answer instead.");
    await expect(page.getByTestId("word-count")).toHaveText("5");
  });
});

test.describe("audit regressions", () => {
  test("leaving the Practice view stops the recognizer and pauses the timer", async ({ page }) => {
    await page.addInitScript(() => {
      const state = { running: false, starts: 0 };
      (window as unknown as { __rec: typeof state }).__rec = state;
      class StubRecognition {
        continuous = false;
        interimResults = false;
        lang = "";
        onresult: ((e: unknown) => void) | null = null;
        onerror: ((e: unknown) => void) | null = null;
        onend: (() => void) | null = null;
        start() {
          state.running = true;
          state.starts += 1;
        }
        stop() {
          state.running = false;
          setTimeout(() => this.onend?.(), 0);
        }
        abort() {
          this.stop();
        }
      }
      Object.defineProperty(window, "SpeechRecognition", { value: StubRecognition, configurable: true });
      Object.defineProperty(window, "webkitSpeechRecognition", { value: StubRecognition, configurable: true });
    });
    const running = () => page.evaluate(() => (window as unknown as { __rec: { running: boolean } }).__rec.running);

    await page.goto("/");
    await turnOnMic(page);
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByText("Listening via browser speech recognition")).toBeVisible();
    expect(await running()).toBe(true);

    await page.getByRole("navigation").getByRole("button", { name: /History/ }).click();
    await expect.poll(running).toBe(false);

    await page.getByRole("navigation").getByRole("button", { name: "Practice" }).click();
    await expect(page.getByTestId("session-state")).toHaveText("Paused");
    await expect(page.getByText("Listening via browser speech recognition")).toHaveCount(0);
  });

  test("the microphone is off by default and the footer says who handles audio", async ({ page }) => {
    await page.addInitScript(() => {
      class Stub {
        start() {}
        stop() {}
        abort() {}
      }
      Object.defineProperty(window, "SpeechRecognition", { value: Stub, configurable: true });
    });
    await page.goto("/");
    await expect(page.getByLabel("Use microphone (browser speech recognition)")).not.toBeChecked();
    await expect(page.locator("footer")).toContainText(
      "Typed answers stay in this browser; if you turn on the mic, your browser's speech service handles the audio",
    );
  });

  test("non-Latin answers get an English-only notice, not 'No answer', and can be saved", async ({ page }) => {
    await removeSpeech(page);
    await runTextSession(page, "我之前在公司工作时遇到一个严重的问题，我的目标是解决它，我带领团队，结果减少了百分之五十的时间。");
    await expect(page.getByTestId("headline")).toContainText("Feedback is English-only for now");
    await expect(page.getByTestId("prompts")).toContainText("English-only");
    await expect(page.getByTestId("feedback")).not.toContainText("No answer");
    // Nothing numeric is shown for an answer that was not scored.
    await expect(page.getByTestId("score-gauge")).toHaveCount(0);
    await expect(page.getByTestId("structure-list")).toHaveCount(0);
    await expect(page.getByTestId("stat-fillers")).toHaveCount(0);
    await page.getByRole("button", { name: "Save to history" }).click();
    await expect(page.getByRole("button", { name: "Saved to history ✓" })).toBeDisabled();
  });

  test("a saved 'Not scored' attempt is left out of comparisons and shows a dash in History", async ({ page }) => {
    await removeSpeech(page);
    await runTextSession(page, "我之前在公司工作时遇到一个严重的问题，我的目标是解决它，我带领团队，结果减少了百分之五十的时间。");
    await page.getByRole("button", { name: "Save to history" }).click();
    await expect(page.getByTestId("history-count")).toHaveText("1");

    await runTextSession(page);
    await expect(page.getByTestId("overall-score")).toBeVisible();
    await expect(page.getByTestId("comparison")).toHaveCount(0);
    await expect(page.getByTestId("feedback")).not.toContainText("Improved by");
    await page.getByRole("button", { name: "Save to history" }).click();

    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: /History/ }).click();
    const scores = page.locator("[data-testid=history-item] .attempt-score");
    await expect(scores).toHaveCount(2);
    await expect(scores.nth(1)).toHaveText("–");
    await expect(page.getByTestId("history-item").nth(1).getByRole("checkbox")).toBeDisabled();
  });

  test("a failed storage write is reported instead of 'Saved'", async ({ page }) => {
    await removeSpeech(page);
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await runTextSession(page);
    await page.getByRole("button", { name: "Save to history" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "Could not save (storage full or blocked). Download the JSON instead.",
    );
    await expect(page.getByRole("button", { name: "Save to history" })).toBeEnabled();
    await expect(page.getByTestId("history-count")).toHaveCount(0);

    // The error belongs to the Practice screen and goes away when you leave it.
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("save-error")).toHaveCount(0);
  });

  test("'Practice again' asks before discarding an unsaved attempt", async ({ page }) => {
    await removeSpeech(page);
    await runTextSession(page);

    let message = "";
    page.once("dialog", (d) => {
      message = d.message();
      void d.dismiss();
    });
    await page.getByRole("button", { name: "Practice again" }).click();
    await expect(page.getByTestId("feedback")).toBeVisible();
    expect(message).toContain("not saved");

    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Practice again" }).click();
    await expect(page.getByTestId("session-state")).toHaveText("Ready");
  });

  test("a negated answer does not look structured in the UI", async ({ page }) => {
    await removeSpeech(page);
    await runTextSession(
      page,
      "My responsibility was not to fix it. I did not diagnose anything, I never rolled back, and I did not write a runbook. " +
        "There was no result, nothing improved and we did not reduce anything.",
    );
    await expect(page.getByTestId("structure-action")).toContainText("not detected");
    await expect(page.getByTestId("structure-result")).toContainText("not detected");
    await expect(page.getByTestId("headline")).not.toContainText("Solid");
  });
});
