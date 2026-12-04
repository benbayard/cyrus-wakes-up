import {
  clampPositionToApartmentBounds,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  pushPositionOutOfFurniture,
} from "../apartment/index.ts";
import { advanceCyrusAbilityTimers, getCyrusSpeedMultiplierFromAbilities, isCyrusRoaring } from "./cyrus-abilities.ts";
import {
  addRecentHappening,
  countMessItemsOnTheFloor,
  type GameState,
  getOpposingRole,
  isRoundInProgress,
  type PlayerRole,
  type RoundEndReason,
} from "./game-state.ts";
import { advanceHeldInteraction } from "./interactions.ts";
import { advanceContainment } from "./power-ups.ts";
import { advanceTaskTickets } from "./task-tickets.ts";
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
 * tidy-up → awake → nap-time transitions and every timer that runs while Cyrus is awake
 * (Uh-oh, wobble, carrying, cooldowns, mess). Time spent past a phase boundary carries
 * into the next phase so large steps (as in tests) land in the right place.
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
    const cyrusJustWokeUpState: GameState = addRecentHappening(
      { ...gameState, phase: "cyrusAwake", millisecondsElapsedInCurrentPhase: 0 },
      "Cyrus is awake!",
    );
    return advanceGameClock(cyrusJustWokeUpState, leftoverMillisecondsAfterCyrusWakes);
  }

  // phase is "cyrusAwake": run the timers for exactly the time left before nap time.
  const millisecondsUntilNapTime = gameTuning.awakeRoundDurationInRealMilliseconds - gameState.millisecondsElapsedInCurrentPhase;
  const millisecondsToSimulate = Math.min(elapsedMilliseconds, millisecondsUntilNapTime);
  const stateAfterTimers = advanceAwakeTimers(gameState, millisecondsToSimulate);
  if (stateAfterTimers.phase === "finished") {
    return stateAfterTimers;
  }
  if (millisecondsElapsedAfterStep >= gameTuning.awakeRoundDurationInRealMilliseconds) {
    // Boo-boos and morale end the round the instant they hit their limits, so if we got
    // here the parent has kept Cyrus safe enough and stayed above zero morale.
    return endRound(stateAfterTimers, "parent", "cyrusFellAsleepSafely");
  }
  return { ...stateAfterTimers, millisecondsElapsedInCurrentPhase: millisecondsElapsedAfterStep };
}

/** Everything that ticks while Cyrus is awake. */
function advanceAwakeTimers(gameState: GameState, elapsedMilliseconds: number): GameState {
  let updatedState = gameState;

  // Mess on the floor slowly wears the parent down.
  const messItemCount = countMessItemsOnTheFloor(updatedState);
  if (messItemCount > 0) {
    updatedState = changeParentMorale(
      updatedState,
      -messItemCount * gameTuning.parentMoraleDrainPerMessItemPerSecond * (elapsedMilliseconds / 1000),
    );
    if (updatedState.phase === "finished") {
      return updatedState;
    }
  }

  // Parent ability timers: the pick-up cooldown, and how much longer they can hold Cyrus.
  const { parentStatus } = updatedState;
  updatedState = {
    ...updatedState,
    parentStatus: {
      ...parentStatus,
      pickUpCooldownMillisecondsRemaining: Math.max(0, parentStatus.pickUpCooldownMillisecondsRemaining - elapsedMilliseconds),
      carryMillisecondsRemaining:
        parentStatus.carryMillisecondsRemaining === null
          ? null
          : Math.max(0, parentStatus.carryMillisecondsRemaining - elapsedMilliseconds),
    },
  };
  if (updatedState.parentStatus.carryMillisecondsRemaining === 0) {
    updatedState = addRecentHappening(putCyrusDownWherever(updatedState), "The parent's arms gave out. Cyrus is down!");
  }

  // The Uh-oh timer: something's in Cyrus's mouth and the parent hasn't fished it out.
  const { cyrusStatus } = updatedState;
  if (cyrusStatus.uhOhMillisecondsRemaining !== null && cyrusStatus.mouthedObjectIdentifier !== null) {
    const uhOhMillisecondsRemaining = cyrusStatus.uhOhMillisecondsRemaining - elapsedMilliseconds;
    if (uhOhMillisecondsRemaining > 0) {
      updatedState = { ...updatedState, cyrusStatus: { ...cyrusStatus, uhOhMillisecondsRemaining } };
    } else {
      const swallowedObjectIdentifier = cyrusStatus.mouthedObjectIdentifier;
      const swallowedObjectName = getInteractiveObjectDefinition(swallowedObjectIdentifier)?.displayName ?? "something";
      updatedState = {
        ...updatedState,
        objectStates: {
          ...updatedState.objectStates,
          [swallowedObjectIdentifier]: { objectKind: "mouthable", mouthableStatus: "eaten" },
        },
        cyrusStatus: { ...cyrusStatus, mouthedObjectIdentifier: null, uhOhMillisecondsRemaining: null },
      };
      updatedState = addRecentHappening(updatedState, `Cyrus ate the ${swallowedObjectName}. Boo-boo!`);
      updatedState = recordBooBoo(updatedState);
      if (updatedState.phase === "finished") {
        return updatedState;
      }
    }
  }

  // Cyrus's abilities: cooldowns, crying and diaper drains, gremlin roar and speed.
  updatedState = advanceCyrusAbilityTimers(updatedState, elapsedMilliseconds);
  if (updatedState.phase === "finished") {
    return updatedState;
  }

  // Task tickets: new ones arrive, open ones count down (missing one costs morale).
  updatedState = advanceTaskTickets(updatedState, elapsedMilliseconds);
  if (updatedState.phase === "finished") {
    return updatedState;
  }

  // Squeaky toy, high chair or playpen: he's let out when its timer runs out.
  updatedState = advanceContainment(updatedState, elapsedMilliseconds);

  // Whatever the parent is holding the button for (soothing, changing a diaper, a task step) fills up.
  updatedState = advanceHeldInteraction(updatedState, elapsedMilliseconds);

  // The wobble meter: standing on furniture fills it; full means a tumble.
  if (updatedState.cyrusStatus.climbingObjectIdentifier !== null) {
    const wobbleMeterFraction =
      updatedState.cyrusStatus.wobbleMeterFraction + elapsedMilliseconds / gameTuning.wobbleMeterFillDurationInMilliseconds;
    if (wobbleMeterFraction < 1) {
      updatedState = { ...updatedState, cyrusStatus: { ...updatedState.cyrusStatus, wobbleMeterFraction } };
    } else {
      updatedState = makeCyrusFallOffFurniture(updatedState);
    }
  }

  return updatedState;
}

/** Cyrus's wobble meter filled up: he tumbles off the side of the furniture he was on. */
function makeCyrusFallOffFurniture(gameState: GameState): GameState {
  const climbedObject = gameState.cyrusStatus.climbingObjectIdentifier
    ? getInteractiveObjectDefinition(gameState.cyrusStatus.climbingObjectIdentifier)
    : undefined;
  const landingPosition =
    climbedObject && "footprint" in climbedObject
      ? clampPositionToApartmentBounds({
          x: gameState.playerPositions.cyrus.x,
          z: climbedObject.footprint.centre.z + climbedObject.footprint.depthAlongZ / 2 + 0.35,
        })
      : gameState.playerPositions.cyrus;
  const stateAfterFall: GameState = {
    ...gameState,
    playerPositions: { ...gameState.playerPositions, cyrus: landingPosition },
    cyrusStatus: { ...gameState.cyrusStatus, climbingObjectIdentifier: null, wobbleMeterFraction: 0 },
  };
  return recordBooBoo(
    addRecentHappening(stateAfterFall, `Cyrus tumbled off the ${climbedObject?.displayName ?? "furniture"}. Boo-boo!`),
  );
}

/** Releases Cyrus at the parent's feet (used when the carry timer runs out, and by "Put down"). */
export function putCyrusDownWherever(gameState: GameState): GameState {
  return {
    ...gameState,
    playerPositions: {
      ...gameState.playerPositions,
      cyrus: pushPositionOutOfFurniture(
        gameState.playerPositions.parent,
        0.25,
        getBlockingFootprints({ exceptClimbableIdentifier: null }),
      ),
    },
    cyrusStatus: { ...gameState.cyrusStatus, isBeingCarried: false },
    parentStatus: {
      ...gameState.parentStatus,
      carryMillisecondsRemaining: null,
      // A free rescue off furniture doesn't use up the pick-up ability.
      pickUpCooldownMillisecondsRemaining: gameState.parentStatus.isCurrentCarryAFreeRescue
        ? gameState.parentStatus.pickUpCooldownMillisecondsRemaining
        : gameTuning.parentPickUpCooldownInMilliseconds,
      isCurrentCarryAFreeRescue: false,
    },
  };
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
export function forfeitRound(
  gameState: GameState,
  forfeitingRole: PlayerRole,
  howTheyLeft: "disconnected" | "leftTheGame" = "disconnected",
): GameState {
  if (!isRoundInProgress(gameState)) {
    return gameState;
  }
  const roundEndReasons = {
    disconnected: { parent: "parentForfeitedByDisconnecting", cyrus: "cyrusForfeitedByDisconnecting" },
    leftTheGame: { parent: "parentLeftTheGame", cyrus: "cyrusLeftTheGame" },
  } as const;
  return endRound(gameState, getOpposingRole(forfeitingRole), roundEndReasons[howTheyLeft][forfeitingRole]);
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
    return gameTuning.cyrusBaseCrawlingSpeedInMetresPerSecond * getCyrusSpeedMultiplierFromAbilities(gameState.cyrusStatus);
  }
  const carryingSlowdown = gameState.cyrusStatus.isBeingCarried ? gameTuning.parentCarryingSpeedMultiplier : 1;
  return (
    gameTuning.parentBaseWalkingSpeedInMetresPerSecond *
    getParentMoraleSpeedBand(gameState.parentMorale).speedMultiplier *
    carryingSlowdown
  );
}

/** Cyrus sleeps through the tidy-up rush, can't crawl while carried, and freezes mid-roar. */
export function canRoleMoveInCurrentPhase(role: PlayerRole, gameState: GameState): boolean {
  // He can't crawl while carried or contained (squeaky toy, high chair, playpen), and stands still mid-roar.
  if (
    role === "cyrus" &&
    (gameState.cyrusStatus.isBeingCarried || gameState.cyrusStatus.containment !== null || isCyrusRoaring(gameState.cyrusStatus))
  ) {
    return false;
  }
  if (gameState.phase === "cyrusAwake") {
    return true;
  }
  return gameState.phase === "tidyUpRush" && role === "parent";
}
