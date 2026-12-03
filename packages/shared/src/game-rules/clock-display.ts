import type { GameState } from "./game-state.ts";
import { gameTuning } from "./tuning.ts";

/**
 * Turns real elapsed time into the in-game clock the players see, and decides which
 * Majora's Mask-style banner to show.
 */

export function getRemainingInGameMinutes(gameState: GameState): number {
  switch (gameState.phase) {
    case "waitingForPlayers":
    case "tidyUpRush":
      return gameTuning.awakeRoundDurationInInGameMinutes;
    case "finished":
      return 0;
    case "cyrusAwake": {
      const fractionOfAwakeTimeUsed =
        gameState.millisecondsElapsedInCurrentPhase / gameTuning.awakeRoundDurationInRealMilliseconds;
      return Math.max(0, gameTuning.awakeRoundDurationInInGameMinutes * (1 - fractionOfAwakeTimeUsed));
    }
  }
}

export function getRemainingTidyUpRushSeconds(gameState: GameState): number {
  if (gameState.phase !== "tidyUpRush") {
    return 0;
  }
  return Math.max(
    0,
    Math.ceil((gameTuning.tidyUpRushDurationInMilliseconds - gameState.millisecondsElapsedInCurrentPhase) / 1000),
  );
}

export interface ClockBanner {
  readonly headline: string;
  readonly subtitle: string;
}

/**
 * The big full-screen text cards. Returns the banner that should be showing for the
 * current state, or null when no banner is due (the HUD clock is enough).
 * The client shows each banner for a few seconds when it first appears.
 */
export function getClockBannerForGameState(gameState: GameState): ClockBanner | null {
  if (gameState.phase === "tidyUpRush") {
    return { headline: "Cyrus is napping.", subtitle: `— ${getRemainingTidyUpRushSeconds(gameState)} Seconds —` };
  }
  if (gameState.phase !== "cyrusAwake") {
    return null;
  }
  const remainingInGameMinutes = getRemainingInGameMinutes(gameState);
  if (remainingInGameMinutes > 115) {
    return { headline: "Cyrus wakes up.", subtitle: "— 2 Hours Remain —" };
  }
  if (remainingInGameMinutes <= 60 && remainingInGameMinutes > 57) {
    return { headline: "", subtitle: "— 1 Hour Remains —" };
  }
  if (remainingInGameMinutes <= 30 && remainingInGameMinutes > 28) {
    return { headline: "", subtitle: "— 30 Minutes Remain —" };
  }
  if (remainingInGameMinutes <= 10 && remainingInGameMinutes > 9) {
    return { headline: "", subtitle: "— 10 Minutes Remain —" };
  }
  return null;
}

/** "1:23" style label of in-game time left, for the HUD clock arc. */
export function formatRemainingInGameTime(gameState: GameState): string {
  const remainingWholeMinutes = Math.ceil(getRemainingInGameMinutes(gameState));
  const remainingHours = Math.floor(remainingWholeMinutes / 60);
  const remainingMinutesWithinHour = remainingWholeMinutes % 60;
  return `${remainingHours}:${String(remainingMinutesWithinHour).padStart(2, "0")}`;
}
