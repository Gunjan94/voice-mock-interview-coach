import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

const ANSWER =
  "At my previous company our team had a problem with slow releases. " +
  "My goal was to cut release time in half before the next quarter. " +
  "First, I built an automated pipeline and I wrote the rollback scripts, then I trained the team. " +
  "As a result, release time dropped by 60% and we shipped weekly. I learned to measure before changing anything.";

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
    await expect(page.getByLabel("Use microphone (browser speech recognition)")).toBeChecked();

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
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByTestId("speech-notice")).toContainText("Microphone permission was denied");
    await page.getByLabel("Your answer (transcript)").fill("I typed this answer instead.");
    await expect(page.getByTestId("word-count")).toHaveText("5");
  });
});
