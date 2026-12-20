import { expect, test } from "@playwright/test";
import path from "node:path";

// Run with: npm run screenshots (sets SCREENSHOTS=1). Skipped in normal test runs.
test.skip(!process.env.SCREENSHOTS, "screenshots only when SCREENSHOTS=1");

const OUT = path.resolve(import.meta.dirname, "../docs/images");

const ANSWER =
  "At my previous company our team had a problem with slow releases, and every release took two days. " +
  "My goal was to cut release time in half before the next quarter. " +
  "First, I built an automated pipeline and I wrote the rollback scripts, then I trained the team on the new flow. " +
  "As a result, release time dropped by 60% and we shipped weekly. I learned to measure before changing anything.";

test.use({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1 });

test("capture screenshots", async ({ page }) => {
  await page.addInitScript(() => {
    for (const key of ["SpeechRecognition", "webkitSpeechRecognition"]) {
      Object.defineProperty(window, key, { value: undefined, configurable: true });
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: /Show a hint/ }).click();
  await page.screenshot({ path: path.join(OUT, "01-practice-ready.png") });

  await page.getByRole("button", { name: "Start session" }).click();
  await page.getByLabel("Your answer (transcript)").pressSequentially(ANSWER.slice(0, 160), { delay: 8 });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(OUT, "02-session-live.png") });

  await page.getByLabel("Your answer (transcript)").fill(ANSWER);
  await page.getByRole("button", { name: "Finish & get feedback" }).click();
  await expect(page.getByTestId("feedback")).toBeVisible();
  await page.screenshot({ path: path.join(OUT, "03-feedback.png"), fullPage: true });
  await page.getByRole("button", { name: "Save to history" }).click();

  await page.getByRole("navigation").getByRole("button", { name: /History/ }).click();
  await page.getByRole("button", { name: "Load sample session" }).click();
  const items = page.getByTestId("history-item");
  await items.filter({ hasText: "sample" }).nth(0).getByRole("checkbox").check();
  await items.filter({ hasText: "sample" }).nth(1).getByRole("checkbox").check();
  await expect(page.getByTestId("compare-panel")).toBeVisible();
  await page.screenshot({ path: path.join(OUT, "04-history-compare.png"), fullPage: true });

  await page.getByRole("button", { name: "Privacy & method" }).click();
  await page.screenshot({ path: path.join(OUT, "05-privacy.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("navigation").getByRole("button", { name: "Practice" }).click();
  await page.getByRole("button", { name: "Practice again" }).click();
  await page.screenshot({ path: path.join(OUT, "06-mobile.png") });
});
