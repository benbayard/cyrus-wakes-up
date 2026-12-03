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
  getGameState: (phonePage: Page) => phonePage.evaluate(() => window.__cyrusTestDriver!.getGameState()),
  pressContextButton: (phonePage: Page) => phonePage.evaluate(() => window.__cyrusTestDriver!.pressContextButton()),
};

/**
 * Steers a phone's player towards a spot with the virtual stick, like a person would.
 * Busy CI machines can lag between "hold stick" and "release stick", so it eases off near
 * the target, and re-checks after letting go, correcting any overshoot.
 */
async function walkTo(phonePage: Page, destination: { x: number; z: number }, closeEnoughInMetres = 0.4) {
  for (let approachAttempt = 0; approachAttempt < 4; approachAttempt += 1) {
    for (let steeringStep = 0; steeringStep < 120; steeringStep += 1) {
      const currentPosition = await driver.getLocalPlayerPosition(phonePage);
      const offsetAlongX = destination.x - currentPosition.x;
      const offsetAlongZ = destination.z - currentPosition.z;
      const remainingDistance = Math.hypot(offsetAlongX, offsetAlongZ);
      if (remainingDistance <= closeEnoughInMetres) {
        break;
      }
      const stickStrength = Math.min(1, Math.max(0.25, remainingDistance / 2.5));
      // Stick "up" walks north (towards -z), so flip z for the stick's y axis.
      await driver.holdStick(
        phonePage,
        (offsetAlongX / remainingDistance) * stickStrength,
        (-offsetAlongZ / remainingDistance) * stickStrength,
      );
      await phonePage.waitForTimeout(60);
    }
    await driver.releaseStick(phonePage);
    await phonePage.waitForTimeout(150);
    const settledPosition = await driver.getLocalPlayerPosition(phonePage);
    if (Math.hypot(destination.x - settledPosition.x, destination.z - settledPosition.z) <= closeEnoughInMetres + 0.3) {
      return;
    }
  }
}

test("two phones get matched, see each other move, and the parent tidies up", async ({ browser }) => {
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

  // The parent walks to the nearest piece of starting clutter and puts it away; Cyrus's phone sees it go.
  const gameStateAtStart = await driver.getGameState(cyrusPhone);
  const parentPosition = await driver.getLocalPlayerPosition(parentPhone);
  const nearestClutterItem = [...(gameStateAtStart?.clutterItems ?? [])].sort(
    (first, second) =>
      Math.hypot(first.position.x - parentPosition.x, first.position.z - parentPosition.z) -
      Math.hypot(second.position.x - parentPosition.x, second.position.z - parentPosition.z),
  )[0]!;
  await walkTo(parentPhone, nearestClutterItem.position);
  await expect(parentPhone.getByTestId("context-button")).toContainText("Put this away");
  const [interactionAboutToBePressed] = await parentPhone.evaluate(() => window.__cyrusTestDriver!.getAvailableInteractions());
  expect(interactionAboutToBePressed?.action).toBe("putClutterAway");
  // Keyboard players press E for the context button.
  await parentPhone.keyboard.press("KeyE");
  const pressedInteraction = interactionAboutToBePressed;
  await expect
    .poll(async () => {
      const cyrusViewOfTheGame = await driver.getGameState(cyrusPhone);
      return cyrusViewOfTheGame?.clutterItems.find(
        (clutterItem) => clutterItem.clutterItemIdentifier === pressedInteraction?.targetIdentifier,
      )?.isPutAway;
    })
    .toBe(true);

  // A screenshot check that the 3D scene actually drew something.
  expect((await parentPhone.locator("canvas").screenshot()).byteLength).toBeGreaterThan(5_000);
});

test("Cyrus cries with Space and the parent soothes him by holding E next to him", async ({ browser }) => {
  // Waits out the 30-second tidy-up rush, so this test needs more time than the default.
  test.setTimeout(120_000);
  const parentPhone = await openPhone(browser, "iPhone 15", "Soothing parent", "Parent");
  const cyrusPhone = await openPhone(browser, "Pixel 7", "Crying Cyrus", "Cyrus");
  await parentPhone.getByTestId("play-button").click();
  await expect(parentPhone.getByTestId("waiting-for-match")).toBeVisible();
  await cyrusPhone.getByTestId("play-button").click();

  // Cyrus's ability buttons are there (greyed out) while he naps, and light up once he's awake.
  await expect(cyrusPhone.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "tidyUpRush", { timeout: 15_000 });
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toContainText("Still napping");
  await expect(cyrusPhone.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "cyrusAwake", { timeout: 45_000 });
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toContainText("Cry");

  await cyrusPhone.keyboard.press("Space");
  await expect(parentPhone.getByTestId("crying-alert")).toBeVisible();
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toContainText("Already crying");

  // The parent walks over and holds E until Cyrus calms down.
  const cyrusPosition = await driver.getLocalPlayerPosition(cyrusPhone);
  await walkTo(parentPhone, cyrusPosition, 0.6);
  await expect(parentPhone.getByTestId("context-button")).toContainText("Hold to soothe");
  await parentPhone.keyboard.down("KeyE");
  await expect(parentPhone.getByTestId("crying-alert")).toBeHidden({ timeout: 5_000 });
  await parentPhone.keyboard.up("KeyE");
  await expect(cyrusPhone.getByTestId("happenings-feed")).toContainText("Cyrus is calm again");
});
