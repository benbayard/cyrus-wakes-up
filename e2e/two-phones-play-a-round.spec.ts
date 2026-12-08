import { type Browser, type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
// Brings the `window.__cyrusTestDriver` type into scope.
import type {} from "../apps/game/src/client/test-driver.ts";

/**
 * Two emulated phones (one iPhone-sized, one Android-sized) find each other through
 * matchmaking and start a round. Uses the preview-only test driver to steer and read
 * state instead of tapping on the 3D canvas.
 */

/**
 * Phones opened by the current test. Each test closes them at its end (so their 3D scenes stop
 * using the CPU before the next test starts). Done inside the test rather than in afterEach,
 * which would race with Playwright saving the failure trace.
 */
const phoneContextsOpenInThisTest: BrowserContext[] = [];
async function closeThisTestsPhones() {
  await Promise.all(phoneContextsOpenInThisTest.splice(0).map((phoneContext) => phoneContext.close()));
}

/**
 * Opens one phone, held sideways the way the game is played (held upright, the game shows
 * only a "turn your phone sideways" card).
 */
async function openPhone(
  browser: Browser,
  deviceName: "iPhone 15 landscape" | "Pixel 7 landscape",
  nickname: string,
  roleLabel: string,
) {
  const { defaultBrowserType: _ignoredBrowserType, ...deviceSettings } = devices[deviceName];
  // Same screen size and touch as the real phone, but drawn at 1 pixel per CSS pixel: the
  // GPU-less test machine renders 3D in software, and a 3x-density screen is nine times the
  // pixels, slowing both phones to a frame or two a second.
  const phoneContext = await browser.newContext({ ...deviceSettings, deviceScaleFactor: 1 });
  phoneContextsOpenInThisTest.push(phoneContext);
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
 * Each fresh phone sees the role intro card first; tap "I'm ready" on it. The round also starts
 * by itself after a few seconds, so on a slow machine the card may already be gone; that's fine.
 */
async function tapReadyOnRoleIntro(phonePage: Page) {
  await phonePage
    .getByTestId("ready-button")
    .click({ timeout: 6_000 })
    .catch(() => {});
}

/** Walks a phone's player to a spot (steering happens inside the page; see the test driver). */
async function walkTo(phonePage: Page, destination: { x: number; z: number }, closeEnoughInMetres = 0.4) {
  const hasArrived = await phonePage.evaluate(
    // Generous: walks go room to room through doorways (opening shut doors on the way), and
    // the test machine draws only a few frames a second.
    ([target, closeEnough]) => window.__cyrusTestDriver!.walkTo(target, closeEnough, 45_000),
    [destination, closeEnoughInMetres] as const,
  );
  // On failure, say where the player got stuck: a shut door or a wall corner shows up straight away.
  const stuckAt = hasArrived ? null : await phonePage.evaluate(() => window.__cyrusTestDriver!.getLocalPlayerPosition());
  expect(hasArrived, `walking to ${JSON.stringify(destination)}, got stuck at ${JSON.stringify(stuckAt)}`).toBe(true);
}

test("two phones get matched, see each other move, and the parent tidies up", async ({ browser }) => {
  // Finding a mess, carrying it across the apartment (clutter starts well away from its home)
  // and putting it away takes a while on the software renderer the tests use, so this test
  // gets more than the default minute.
  test.setTimeout(180_000);
  const parentPhone = await openPhone(browser, "iPhone 15 landscape", "Parent bot", "Parent");
  const cyrusPhone = await openPhone(browser, "Pixel 7 landscape", "Cyrus bot", "Cyrus");

  await parentPhone.getByTestId("play-button").click();
  await expect(parentPhone.getByTestId("waiting-for-match")).toBeVisible();
  await cyrusPhone.getByTestId("play-button").click();
  await tapReadyOnRoleIntro(parentPhone);
  await tapReadyOnRoleIntro(cyrusPhone);

  // Both phones land in the game during the 30-second tidy-up rush.
  for (const phonePage of [parentPhone, cyrusPhone]) {
    await expect(phonePage.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "tidyUpRush");
  }
  await expect(parentPhone.getByTestId("clock-banner")).toContainText("Cyrus is napping");
  await expect(cyrusPhone.getByTestId("clock-banner")).toContainText("You're napping");
  await expect(parentPhone.getByTestId("player-card")).toContainText("Parent vs Cyrus bot");
  await expect(cyrusPhone.getByTestId("player-card")).toContainText("Cyrus vs Parent bot");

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

  // The parent picks up the nearest loose item, carries it home (following the wayfinding
  // label), and puts it away; Cyrus's phone sees it go.
  const gameStateAtStart = await driver.getGameState(cyrusPhone);
  const parentPosition = await driver.getLocalPlayerPosition(parentPhone);
  const looseItemsOnTheFloor = (gameStateAtStart?.looseItems ?? []).flatMap((looseItem) =>
    looseItem.whereabouts.kind === "onFloor"
      ? [{ looseItemIdentifier: looseItem.looseItemIdentifier, position: looseItem.whereabouts.position }]
      : [],
  );
  const nearestLooseItem = looseItemsOnTheFloor.sort(
    (first, second) =>
      Math.hypot(first.position.x - parentPosition.x, first.position.z - parentPosition.z) -
      Math.hypot(second.position.x - parentPosition.x, second.position.z - parentPosition.z),
  )[0]!;
  await walkTo(parentPhone, nearestLooseItem.position);
  await expect(parentPhone.getByTestId("context-button")).toContainText("Pick up");
  const [interactionAboutToBePressed] = await parentPhone.evaluate(() => window.__cyrusTestDriver!.getAvailableInteractions());
  expect(interactionAboutToBePressed?.action).toBe("pickUpLooseItem");
  // Keyboard players press E for the context button.
  await parentPhone.keyboard.press("KeyE");
  await expect
    .poll(async () => (await driver.getGameState(cyrusPhone))?.parentStatus.carriedLooseItemIdentifier)
    .toBe(nearestLooseItem.looseItemIdentifier);
  // With something in hand, the parent's phone points at where it goes.
  await expect(parentPhone.getByTestId("wayfinding-home")).toBeAttached();

  const homeStandingSpot = await parentPhone.evaluate(() => window.__cyrusTestDriver!.getCarriedItemHomeStandingSpot());
  expect(homeStandingSpot).not.toBeNull();
  await walkTo(parentPhone, homeStandingSpot!, 0.3);
  await expect(parentPhone.getByTestId("context-button")).toContainText("Put away");
  await parentPhone.keyboard.press("KeyE");
  await expect
    .poll(async () => {
      const cyrusViewOfTheGame = await driver.getGameState(cyrusPhone);
      return cyrusViewOfTheGame?.looseItems.find(
        (looseItem) => looseItem.looseItemIdentifier === nearestLooseItem.looseItemIdentifier,
      )?.whereabouts.kind;
    })
    .toBe("putAway");

  // A screenshot check that the 3D scene actually drew something.
  expect((await parentPhone.locator("canvas").screenshot()).byteLength).toBeGreaterThan(5_000);
  await closeThisTestsPhones();
});

test("Cyrus cries with Space, the parent soothes him with E, then finishes a task step at a station", async ({ browser }) => {
  // Waits out the 30-second tidy-up rush and then walks between stations, so it needs more time.
  test.setTimeout(240_000);
  const parentPhone = await openPhone(browser, "iPhone 15 landscape", "Soothing parent", "Parent");
  const cyrusPhone = await openPhone(browser, "Pixel 7 landscape", "Crying Cyrus", "Cyrus");
  await parentPhone.getByTestId("play-button").click();
  await expect(parentPhone.getByTestId("waiting-for-match")).toBeVisible();
  await cyrusPhone.getByTestId("play-button").click();
  await tapReadyOnRoleIntro(parentPhone);
  await tapReadyOnRoleIntro(cyrusPhone);

  // Cyrus's ability buttons are there (greyed out) while he naps, and light up once he's awake.
  await expect(cyrusPhone.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "tidyUpRush", { timeout: 15_000 });
  // Like any parent, wait outside the nursery during the nap (its door is shut), so the walk to
  // a crying Cyrus is short and his crying doesn't drain all of the parent's sanity first.
  await walkTo(parentPhone, { x: 3.2, z: 4.4 }, 0.4);
  // Greyed out (not usable) under its own name: buttons never describe what's going on.
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toHaveAttribute("aria-disabled", "true");
  await expect(cyrusPhone.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "cyrusAwake", { timeout: 45_000 });
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toHaveAttribute("aria-disabled", "false");
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toContainText("Cry");

  await cyrusPhone.keyboard.press("Space");
  await expect(parentPhone.getByTestId("crying-alert")).toBeVisible();
  await expect(parentPhone.getByTestId("crying-alert")).toContainText("Go to him");
  // While he cries the Cry button is greyed out again (he's already crying).
  await expect(cyrusPhone.getByTestId("ability-button-cry")).toHaveAttribute("aria-disabled", "true");

  // The parent walks over and taps E once: soothing fills its bar by itself, and the button
  // reads "Stop" while it does.
  const cyrusPosition = await driver.getLocalPlayerPosition(cyrusPhone);
  await walkTo(parentPhone, cyrusPosition, 0.6);
  await expect(parentPhone.getByTestId("context-button")).toContainText("Soothe");
  await parentPhone.keyboard.press("KeyE");
  await expect(parentPhone.getByTestId("context-button")).toContainText("Stop");
  // Optional: a picture of the labelled progress bar over the parent's head, for checking by eye.
  if (process.env.HUD_SCREENSHOT_FOLDER) {
    await expect(parentPhone.getByTestId("progress-over-parent")).toBeVisible({ timeout: 5_000 });
    await parentPhone.screenshot({ path: `${process.env.HUD_SCREENSHOT_FOLDER}/4-parent-soothing.png` });
    await cyrusPhone.screenshot({ path: `${process.env.HUD_SCREENSHOT_FOLDER}/4-cyrus-sees-soothing.png` });
  }
  await expect(parentPhone.getByTestId("crying-alert")).toBeHidden({ timeout: 5_000 });
  await expect(cyrusPhone.getByTestId("happenings-feed")).toContainText("Cyrus is calm again");

  // Then the parent finishes a step of a task ticket: walk to the station, tap E. (Earning a
  // whole ticket's power-up is covered by the rule tests; on the slow, GPU-less test machine a
  // full multi-station ticket often runs out first.) If the oldest ticket expires on the way,
  // try the next one.
  await expect(parentPhone.getByTestId("task-ticket").first()).toBeVisible({ timeout: 25_000 });
  let hasFinishedATaskStep = false;
  for (let ticketAttempt = 0; ticketAttempt < 5 && !hasFinishedATaskStep; ticketAttempt += 1) {
    // Clutter lands somewhere new every round; if a press of E picked something up instead of
    // doing the chore, drop it (Space) first, as a player would: chores need empty hands.
    if ((await driver.getGameState(parentPhone))?.parentStatus.carriedLooseItemIdentifier) {
      await parentPhone.keyboard.press("Space");
      await expect
        .poll(async () => (await driver.getGameState(parentPhone))?.parentStatus.carriedLooseItemIdentifier ?? null)
        .toBeNull();
    }
    const nextStep = await parentPhone.evaluate(() => window.__cyrusTestDriver!.getOldestTicketNextStep());
    if (!nextStep) {
      await parentPhone.waitForTimeout(1_000);
      continue;
    }
    await walkTo(parentPhone, nextStep.standingSpot, 0.35);
    await parentPhone.keyboard.press("KeyE");
    // Done when this ticket's step count goes up (or the ticket completes and pays out).
    const outcome = await parentPhone
      .waitForFunction(
        (stepBefore) => {
          const stepNow = window.__cyrusTestDriver!.getOldestTicketNextStep();
          const powerUpSlots = window.__cyrusTestDriver!.getGameState()?.parentStatus.powerUpSlots ?? [];
          if (powerUpSlots.some((slot) => slot !== null)) {
            return "finished";
          }
          if (stepNow?.ticketNumber === stepBefore.ticketNumber) {
            return stepNow.completedStepCount > stepBefore.completedStepCount ? "finished" : false;
          }
          return "ticketGone";
        },
        nextStep,
        { timeout: 12_000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => "timedOut");
    // A step still going (its ticket ran out from under it) is stopped with another tap.
    if ((await driver.getGameState(parentPhone))?.parentStatus.heldInteraction) {
      await parentPhone.keyboard.press("KeyE");
    }
    hasFinishedATaskStep = outcome === "finished";
  }
  expect(hasFinishedATaskStep, "the parent finished a task step").toBe(true);
  await closeThisTestsPhones();
});
