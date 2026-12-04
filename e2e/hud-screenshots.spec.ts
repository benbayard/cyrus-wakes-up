import { type Browser, devices, expect, test } from "@playwright/test";
import type {} from "../apps/game/src/client/test-driver.ts";

/**
 * Not a pass/fail test: saves screenshots of the HUD on two landscape phones at a few moments
 * of a round, for checking the layout by eye. Skipped unless HUD_SCREENSHOT_FOLDER is set:
 *   HUD_SCREENSHOT_FOLDER=/tmp/hud pnpm e2e -g "HUD screenshots"
 */
const screenshotFolder = process.env.HUD_SCREENSHOT_FOLDER;

async function openLandscapePhone(
  browser: Browser,
  deviceName: "iPhone 15 landscape" | "Pixel 7 landscape",
  nickname: string,
  roleLabel: string,
) {
  const { defaultBrowserType: _ignoredBrowserType, ...deviceSettings } = devices[deviceName];
  const phoneContext = await browser.newContext({ ...deviceSettings });
  const phonePage = await phoneContext.newPage();
  await phonePage.goto("/");
  await phonePage.getByLabel("Your name").fill(nickname);
  await phonePage.getByRole("button", { name: roleLabel, exact: true }).click();
  await phonePage.waitForFunction(() => window.__cyrusTestDriver !== undefined);
  return { phoneContext, phonePage };
}

test("HUD screenshots on landscape phones", async ({ browser }) => {
  test.skip(!screenshotFolder, "Set HUD_SCREENSHOT_FOLDER to save HUD screenshots.");
  test.setTimeout(240_000);
  const parent = await openLandscapePhone(browser, "iPhone 15 landscape", "Mum", "Parent");
  const cyrus = await openLandscapePhone(browser, "Pixel 7 landscape", "Cyrus", "Cyrus");
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/0-lobby.png` });
  await parent.phonePage.getByTestId("play-button").click();
  await expect(parent.phonePage.getByTestId("waiting-for-match")).toBeVisible();
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/0-waiting.png` });
  await cyrus.phonePage.getByTestId("play-button").click();
  await expect(parent.phonePage.getByTestId("role-intro")).toBeVisible({ timeout: 15_000 });
  await parent.phonePage.waitForTimeout(600);
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/0-role-intro-parent.png` });
  await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/0-role-intro-cyrus.png` });
  // The round also starts by itself after a few seconds, so a missed tap is fine.
  for (const phonePage of [parent.phonePage, cyrus.phonePage]) {
    await phonePage
      .getByTestId("ready-button")
      .click({ timeout: 6_000 })
      .catch(() => {});
  }

  await expect(cyrus.phonePage.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "tidyUpRush", {
    timeout: 20_000,
  });
  await parent.phonePage.waitForTimeout(1_500);
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/1-parent-tidy-up.png` });
  await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/1-cyrus-tidy-up.png` });

  // The parent picks up the nearest mess: hands full, the wayfinding label points at its home.
  const tidyUpState = await parent.phonePage.evaluate(() => window.__cyrusTestDriver!.getGameState());
  const parentStart = await parent.phonePage.evaluate(() => window.__cyrusTestDriver!.getLocalPlayerPosition());
  const nearestMessPosition = (tidyUpState?.looseItems ?? [])
    .flatMap((looseItem) => (looseItem.whereabouts.kind === "onFloor" ? [looseItem.whereabouts.position] : []))
    .sort(
      (first, second) =>
        Math.hypot(first.x - parentStart.x, first.z - parentStart.z) -
        Math.hypot(second.x - parentStart.x, second.z - parentStart.z),
    )[0];
  if (nearestMessPosition) {
    await parent.phonePage.evaluate(
      (destination) => window.__cyrusTestDriver!.walkTo(destination, 0.4, 10_000),
      nearestMessPosition,
    );
    await parent.phonePage.keyboard.press("KeyE");
    await parent.phonePage.waitForTimeout(800);
    await parent.phonePage.screenshot({ path: `${screenshotFolder}/1-parent-carrying.png` });
  }

  await expect(cyrus.phonePage.getByTestId("game-hud")).toHaveAttribute("data-game-phase", "cyrusAwake", {
    timeout: 45_000,
  });
  await parent.phonePage.waitForTimeout(1_500);
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/2-parent-awake.png` });
  await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/2-cyrus-awake.png` });
  // The bare 3D scene, no HUD, as a backdrop for design mockups.
  for (const { phonePage, roleName } of [
    { phonePage: parent.phonePage, roleName: "parent" },
    { phonePage: cyrus.phonePage, roleName: "cyrus" },
  ]) {
    const hideHudStyle = await phonePage.addStyleTag({
      content: ".hud-layer, .joystick-touch-area, .action-bar { visibility: hidden !important; }",
    });
    await phonePage.screenshot({ path: `${screenshotFolder}/scene-${roleName}.png` });
    await hideHudStyle.evaluate((styleElement) => (styleElement as HTMLStyleElement).remove());
  }

  // Cyrus climbs the couch: he teeters, the couch rocks, "Wobbling!" fills over his head.
  await cyrus.phonePage.evaluate(() => window.__cyrusTestDriver!.walkTo({ x: 1.6, z: 1.6 }, 0.35, 15_000));
  await cyrus.phonePage.evaluate(() => {
    const climbInteraction = window
      .__cyrusTestDriver!.getAvailableInteractions()
      .find((availableInteraction) => availableInteraction.action === "climbOnto");
    return climbInteraction ? window.__cyrusTestDriver!.pressContextButton() : null;
  });
  await cyrus.phonePage.waitForTimeout(2_000);
  await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/5-cyrus-wobbling.png` });
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/5-parent-sees-wobbling.png` });
  await cyrus.phonePage.waitForTimeout(2_500);

  // Then he crawls to something small and grabs it: "Grabbing…" over his head, an alert and an arrow for the parent.
  const awakeState = await cyrus.phonePage.evaluate(() => window.__cyrusTestDriver!.getGameState());
  const cyrusPosition = await cyrus.phonePage.evaluate(() => window.__cyrusTestDriver!.getLocalPlayerPosition());
  const mouthableSpots = ["livingRoomCrayon", "hallwaySock", "kitchenDogKibble", "nurseryBlocks", "bathroomToiletPaper"];
  const nearestMouthablePosition = (awakeState?.looseItems ?? [])
    .flatMap((looseItem) =>
      looseItem.whereabouts.kind === "onFloor" && mouthableSpots.includes(looseItem.looseItemIdentifier)
        ? [looseItem.whereabouts.position]
        : [],
    )
    .sort(
      (first, second) =>
        Math.hypot(first.x - cyrusPosition.x, first.z - cyrusPosition.z) -
        Math.hypot(second.x - cyrusPosition.x, second.z - cyrusPosition.z),
    )[0];
  if (nearestMouthablePosition) {
    await cyrus.phonePage.evaluate(
      (destination) => window.__cyrusTestDriver!.walkTo(destination, 0.4, 15_000),
      nearestMouthablePosition,
    );
    await cyrus.phonePage.evaluate(() => {
      const grabInteraction = window.__cyrusTestDriver!.getAvailableInteractions()[0];
      return grabInteraction?.action === "grabLooseItem" ? window.__cyrusTestDriver!.pressContextButton() : null;
    });
    await cyrus.phonePage.waitForTimeout(900);
    await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/6-cyrus-grabbing.png` });
    await parent.phonePage.screenshot({ path: `${screenshotFolder}/6-parent-sees-grabbing.png` });
    await cyrus.phonePage.waitForTimeout(2_000);
    await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/7-cyrus-chewing.png` });
  }

  // A busy moment: Cyrus cries and soils his diaper, tickets have arrived.
  await cyrus.phonePage.keyboard.press("Space");
  await cyrus.phonePage.keyboard.press("Digit1");
  await expect(parent.phonePage.getByTestId("task-ticket").first()).toBeVisible({ timeout: 25_000 });
  await parent.phonePage.waitForTimeout(1_000);
  await parent.phonePage.screenshot({ path: `${screenshotFolder}/3-parent-busy.png` });
  await cyrus.phonePage.screenshot({ path: `${screenshotFolder}/3-cyrus-busy.png` });

  await parent.phoneContext.close();
  await cyrus.phoneContext.close();
});
