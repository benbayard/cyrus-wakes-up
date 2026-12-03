import { type Browser, devices, expect, type Page, test } from "@playwright/test";
// Brings the `window.__cyrusTestDriver` type into scope.
import type {} from "../apps/game/src/client/test-driver.ts";

/**
 * Two emulated phones (one iPhone-sized, one Android-sized) find each other through
 * matchmaking and start a round. Uses the preview-only test driver to steer and read
 * state instead of tapping on the 3D canvas.
 */

async function openPhone(browser: Browser, deviceName: "iPhone 15" | "Pixel 7", nickname: string, roleLabel: string) {
  const { defaultBrowserType: _ignoredBrowserType, ...deviceSettings } = devices[deviceName];
  const phoneContext = await browser.newContext({ ...deviceSettings });
  const phonePage = await phoneContext.newPage();
  await phonePage.goto("/");
  await phonePage.getByLabel("Your name").fill(nickname);
  await phonePage.getByRole("button", { name: roleLabel, exact: true }).click();
  // The driver installs itself after a quick health check; wait until it's there.
  await phonePage.waitForFunction(() => window.__cyrusTestDriver !== undefined);
  return phonePage;
}

/** Small typed wrappers around the in-page test driver (each runs inside the phone's browser). */
const driver = {
  getLocalPlayerPosition: (phonePage: Page) => phonePage.evaluate(() => window.__cyrusTestDriver!.getLocalPlayerPosition()),
  getRemotePlayerPosition: (phonePage: Page) => phonePage.evaluate(() => window.__cyrusTestDriver!.getRemotePlayerPosition()),
  holdStick: (phonePage: Page, stickX: number, stickY: number) =>
    phonePage.evaluate(([x, y]) => window.__cyrusTestDriver!.holdStick(x, y), [stickX, stickY] as const),
  releaseStick: (phonePage: Page) => phonePage.evaluate(() => window.__cyrusTestDriver!.releaseStick()),
};

test("two phones get matched, start the tidy-up rush, and see each other move", async ({ browser }) => {
  const parentPhone = await openPhone(browser, "iPhone 15", "Parent bot", "Parent");
  const cyrusPhone = await openPhone(browser, "Pixel 7", "Cyrus bot", "Cyrus");

  await parentPhone.getByTestId("play-button").click();
  await expect(parentPhone.getByTestId("waiting-for-match")).toBeVisible();
  await cyrusPhone.getByTestId("play-button").click();

  // Both phones land in the game during the 30-second tidy-up rush.
  for (const phonePage of [parentPhone, cyrusPhone]) {
    await expect(phonePage.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "tidyUpRush");
    await expect(phonePage.getByTestId("clock-banner")).toContainText("Cyrus is napping.");
  }
  await expect(parentPhone.getByText("You are the Parent")).toBeVisible();
  await expect(cyrusPhone.getByText("You are Cyrus")).toBeVisible();

  // The parent walks right for a second; Cyrus's phone should see it happen.
  const parentStartX = (await driver.getLocalPlayerPosition(parentPhone)).x;
  await driver.holdStick(parentPhone, 1, 0);
  await parentPhone.waitForTimeout(1_000);
  await driver.releaseStick(parentPhone);
  const parentEndX = (await driver.getLocalPlayerPosition(parentPhone)).x;
  expect(parentEndX).toBeGreaterThan(parentStartX + 1);

  await expect.poll(async () => (await driver.getRemotePlayerPosition(cyrusPhone))?.x ?? 0).toBeGreaterThan(parentStartX + 1);

  // Cyrus is still asleep, so pushing his stick must not move him.
  const cyrusStartPosition = await driver.getLocalPlayerPosition(cyrusPhone);
  await driver.holdStick(cyrusPhone, 0, 1);
  await cyrusPhone.waitForTimeout(500);
  await driver.releaseStick(cyrusPhone);
  expect(await driver.getLocalPlayerPosition(cyrusPhone)).toEqual(cyrusStartPosition);

  // A screenshot check that the 3D scene actually drew something.
  expect((await parentPhone.locator("canvas").screenshot()).byteLength).toBeGreaterThan(5_000);
});
