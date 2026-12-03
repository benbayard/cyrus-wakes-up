import { type GameState, getOpposingRole, isRoundInProgress, type PlayerRole, type RoundEndReason } from "./game-state.ts";
import { gameTuning, parentMoraleSpeedBands } from "./tuning.ts";

/**
 * Pure round rules. Every function takes a GameState and returns a new one; nothing here
 * reads the real clock, touches the network or mutates its input. The game room server
 * calls these, and so do the tests, which is what makes whole rounds testable in
 * milliseconds.
 */

function endRound(gameState: GameState, winningRole: PlayerRole, roundEndReason: RoundEndReason): GameState {
  return {
    ...gameState,
    phase: "finished",
    millisecondsElapsedInCurrentPhase: 0,
    winningRole,
    roundEndReason,
  };
}

/** Both players are connected: start the 30-second tidy-up rush. */
export function startRound(gameState: GameState): GameState {
  if (gameState.phase !== "waitingForPlayers") {
    return gameState;
  }
  return { ...gameState, phase: "tidyUpRush", millisecondsElapsedInCurrentPhase: 0 };
}

/**
 * Moves the round forward by `elapsedMilliseconds` of real time, handling the
 * tidy-up → awake → nap-time transitions. Time spent past a phase boundary carries into
 * the next phase so large steps (as in tests) land in the right place.
 */
export function advanceGameClock(gameState: GameState, elapsedMilliseconds: number): GameState {
  if (!isRoundInProgress(gameState) || elapsedMilliseconds <= 0) {
    return gameState;
  }

  const millisecondsElapsedAfterStep = gameState.millisecondsElapsedInCurrentPhase + elapsedMilliseconds;

  if (gameState.phase === "tidyUpRush") {
    if (millisecondsElapsedAfterStep < gameTuning.tidyUpRushDurationInMilliseconds) {
      return { ...gameState, millisecondsElapsedInCurrentPhase: millisecondsElapsedAfterStep };
    }
    const leftoverMillisecondsAfterCyrusWakes = millisecondsElapsedAfterStep - gameTuning.tidyUpRushDurationInMilliseconds;
    const cyrusJustWokeUpState: GameState = { ...gameState, phase: "cyrusAwake", millisecondsElapsedInCurrentPhase: 0 };
    return advanceGameClock(cyrusJustWokeUpState, leftoverMillisecondsAfterCyrusWakes);
  }

  // phase is "cyrusAwake": reaching the end of the awake period means nap time.
  if (millisecondsElapsedAfterStep >= gameTuning.awakeRoundDurationInRealMilliseconds) {
    // Boo-boos and morale end the round the instant they hit their limits, so if we got
    // here the parent has kept Cyrus safe enough and stayed above zero morale.
    return endRound(gameState, "parent", "cyrusFellAsleepSafely");
  }
  return { ...gameState, millisecondsElapsedInCurrentPhase: millisecondsElapsedAfterStep };
}

/** Cyrus got hurt. Costs morale and can end the round immediately. */
export function recordBooBoo(gameState: GameState): GameState {
  if (gameState.phase !== "cyrusAwake") {
    return gameState;
  }
  const booBooCountAfterThisOne = gameState.booBooCount + 1;
  const stateWithBooBoo = changeParentMorale(
    { ...gameState, booBooCount: booBooCountAfterThisOne },
    -gameTuning.parentMoraleLostPerBooBoo,
  );
  if (stateWithBooBoo.phase === "finished") {
    // Morale running out from this same boo-boo already ended the round.
    return stateWithBooBoo;
  }
  if (booBooCountAfterThisOne >= gameTuning.booBooCountThatEndsTheRound) {
    return endRound(stateWithBooBoo, "cyrus", "tooManyBooBoos");
  }
  return stateWithBooBoo;
}

/** Raises or lowers parent morale, clamped to 0–100. Hitting 0 while Cyrus is awake ends the round. */
export function changeParentMorale(gameState: GameState, moraleChange: number): GameState {
  if (!isRoundInProgress(gameState)) {
    return gameState;
  }
  const clampedMorale = Math.min(gameTuning.maximumParentMorale, Math.max(0, gameState.parentMorale + moraleChange));
  const stateWithNewMorale: GameState = { ...gameState, parentMorale: clampedMorale };
  if (clampedMorale <= 0 && gameState.phase === "cyrusAwake") {
    return endRound(stateWithNewMorale, "cyrus", "parentMoraleRanOut");
  }
  return stateWithNewMorale;
}

/** A player stayed disconnected past the grace period; the other player wins. */
export function forfeitRound(gameState: GameState, forfeitingRole: PlayerRole): GameState {
  if (!isRoundInProgress(gameState)) {
    return gameState;
  }
  return endRound(
    gameState,
    getOpposingRole(forfeitingRole),
    forfeitingRole === "parent" ? "parentForfeitedByDisconnecting" : "cyrusForfeitedByDisconnecting",
  );
}

/** The parent puts one piece of starting clutter away (tidy-up rush or later). */
export function putClutterItemAway(gameState: GameState, clutterItemIdentifier: string): GameState {
  if (!isRoundInProgress(gameState)) {
    return gameState;
  }
  return {
    ...gameState,
    clutterItems: gameState.clutterItems.map((clutterItem) =>
      clutterItem.clutterItemIdentifier === clutterItemIdentifier ? { ...clutterItem, isPutAway: true } : clutterItem,
    ),
  };
}

export function getParentMoraleSpeedBand(parentMorale: number): (typeof parentMoraleSpeedBands)[number] {
  return (
    parentMoraleSpeedBands.find((speedBand) => parentMorale >= speedBand.minimumMorale) ??
    // Morale is clamped at 0, so the last band always matches; this is only for the type checker.
    parentMoraleSpeedBands[parentMoraleSpeedBands.length - 1]!
  );
}

export function getMaximumMovementSpeedInMetresPerSecond(role: PlayerRole, gameState: GameState): number {
  if (role === "cyrus") {
    return gameTuning.cyrusBaseCrawlingSpeedInMetresPerSecond;
  }
  return gameTuning.parentBaseWalkingSpeedInMetresPerSecond * getParentMoraleSpeedBand(gameState.parentMorale).speedMultiplier;
}

/** Cyrus sleeps through the tidy-up rush, so only the parent may move during it. */
export function canRoleMoveInCurrentPhase(role: PlayerRole, gameState: GameState): boolean {
  if (gameState.phase === "cyrusAwake") {
    return true;
  }
  return gameState.phase === "tidyUpRush" && role === "parent";
}
