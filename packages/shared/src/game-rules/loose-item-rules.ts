import {
  clampPositionToApartmentBounds,
  type FloorFootprint,
  type FloorPosition,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  getLooseItemHomeDefinition,
  pushPositionOutOfFurniture,
} from "../apartment/index.ts";
import {
  freshlyCarriedItemCooldownKey,
  getBlockingFootprintsInGameState,
  startDoItAgainCooldown,
  startTroubleBreather,
} from "./doors-and-climbing.ts";
import { addRecentHappening, type GameState, type LooseItemState, type LooseItemWhereabouts } from "./game-state.ts";
import { changeParentSanity, recordBooBoo } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * The rules for loose items (see apartment/loose-items.ts for the items themselves).
 *
 * The loop: the parent picks an item up and carries it to its home. Cyrus takes things
 * back out and spreads them around the apartment, or grabs something mouthable and starts
 * chewing. Taking an item off Cyrus
 * leaves it in the parent's hands, so the parent has to walk it home while Cyrus crawls
 * off to the next bit of mischief.
 *
 * Which of these actions is available, and when, lives in interactions.ts with every
 * other button. This file only changes the state.
 */

export function getLooseItemState(gameState: GameState, looseItemIdentifier: string): LooseItemState | undefined {
  return gameState.looseItems.find((looseItem) => looseItem.looseItemIdentifier === looseItemIdentifier);
}

export function getLooseItemDisplayName(looseItemIdentifier: string): string {
  return getLooseItemDefinition(looseItemIdentifier)?.displayName ?? "thing";
}

/** The home's footprint on the floor (homes are all real objects in interactive-objects.ts). */
export function getLooseItemHomeFootprint(homeIdentifier: string): FloorFootprint | undefined {
  const homeObject = getInteractiveObjectDefinition(homeIdentifier);
  return homeObject && "footprint" in homeObject ? homeObject.footprint : undefined;
}

/** True when Cyrus can reach into a home right now: it's within his reach (not the sink), and any door on it is open. */
export function isLooseItemHomeOpenToCyrus(gameState: GameState, homeIdentifier: string): boolean {
  if (!getLooseItemHomeDefinition(homeIdentifier)?.cyrusCanReachInside) {
    return false;
  }
  const homeObjectState = gameState.objectStates[homeIdentifier];
  return homeObjectState?.objectKind !== "openable" || homeObjectState.isOpen;
}

export function countLooseItemsPutAwayInHome(gameState: GameState, homeIdentifier: string): number {
  return gameState.looseItems.filter(
    (looseItem) =>
      looseItem.whereabouts.kind === "putAway" &&
      getLooseItemDefinition(looseItem.looseItemIdentifier)?.homeIdentifier === homeIdentifier,
  ).length;
}

function setLooseItemWhereabouts(
  gameState: GameState,
  looseItemIdentifier: string,
  whereabouts: LooseItemWhereabouts,
): GameState {
  return {
    ...gameState,
    looseItems: gameState.looseItems.map((looseItem) =>
      looseItem.looseItemIdentifier === looseItemIdentifier ? { ...looseItem, whereabouts } : looseItem,
    ),
  };
}

/** A spot on open floor near `position`, so dropped and dumped items never end up inside furniture. */
function findOpenFloorNear(gameState: GameState, position: FloorPosition): FloorPosition {
  return clampPositionToApartmentBounds(pushPositionOutOfFurniture(position, 0.15, getBlockingFootprintsInGameState(gameState)));
}

// ── The parent ────────────────────────────────────────────────────────────────

export function pickUpLooseItem(gameState: GameState, looseItemIdentifier: string): GameState {
  return {
    ...setLooseItemWhereabouts(gameState, looseItemIdentifier, { kind: "carriedByParent" }),
    parentStatus: { ...gameState.parentStatus, carriedLooseItemIdentifier: looseItemIdentifier },
  };
}

export function putCarriedLooseItemAway(gameState: GameState): GameState {
  const carriedLooseItemIdentifier = gameState.parentStatus.carriedLooseItemIdentifier;
  if (carriedLooseItemIdentifier === null) {
    return gameState;
  }
  const stateWithItemPutAway: GameState = {
    ...setLooseItemWhereabouts(gameState, carriedLooseItemIdentifier, { kind: "putAway" }),
    parentStatus: { ...gameState.parentStatus, carriedLooseItemIdentifier: null },
  };
  return changeParentSanity(stateWithItemPutAway, gameTuning.parentSanityGainedForPuttingItemAway);
}

/** Puts whatever the parent is carrying down at their feet (they need their hands for something else). */
export function dropCarriedLooseItem(gameState: GameState): GameState {
  const carriedLooseItemIdentifier = gameState.parentStatus.carriedLooseItemIdentifier;
  if (carriedLooseItemIdentifier === null) {
    return gameState;
  }
  return {
    ...setLooseItemWhereabouts(gameState, carriedLooseItemIdentifier, {
      kind: "onFloor",
      position: findOpenFloorNear(gameState, gameState.playerPositions.parent),
    }),
    parentStatus: { ...gameState.parentStatus, carriedLooseItemIdentifier: null },
  };
}

/**
 * The parent takes whatever Cyrus is grabbing or chewing. It ends up in the parent's
 * hands, ready to be put away. Anything the parent was already carrying gets dropped.
 */
export function takeLooseItemFromCyrus(gameState: GameState): GameState {
  const itemInCyrusHands = gameState.cyrusStatus.itemInCyrusHands;
  if (itemInCyrusHands === null) {
    return gameState;
  }
  const stateWithParentHandsFree = dropCarriedLooseItem(gameState);
  const stateWithItemTaken: GameState = {
    ...setLooseItemWhereabouts(stateWithParentHandsFree, itemInCyrusHands.looseItemIdentifier, { kind: "carriedByParent" }),
    cyrusStatus: { ...stateWithParentHandsFree.cyrusStatus, itemInCyrusHands: null },
    parentStatus: {
      ...stateWithParentHandsFree.parentStatus,
      carriedLooseItemIdentifier: itemInCyrusHands.looseItemIdentifier,
    },
  };
  return addRecentHappening(
    changeParentSanity(stateWithItemTaken, gameTuning.parentSanityGainedForTakingItemFromCyrus),
    `Got the ${getLooseItemDisplayName(itemInCyrusHands.looseItemIdentifier)} back. Put it away!`,
  );
}

// ── Cyrus ─────────────────────────────────────────────────────────────────────

export function startGrabbingLooseItem(gameState: GameState, looseItemIdentifier: string): GameState {
  // Trouble's begun: the breather before the next bit of trouble starts now (see doors-and-climbing.ts).
  const stateWithBreather = startTroubleBreather(gameState);
  const stateWithItemInHands: GameState = {
    ...setLooseItemWhereabouts(stateWithBreather, looseItemIdentifier, { kind: "inCyrusHands" }),
    cyrusStatus: {
      ...stateWithBreather.cyrusStatus,
      itemInCyrusHands: {
        looseItemIdentifier,
        stage: "grabbing",
        millisecondsLeftInStage: gameTuning.cyrusGrabDurationInMilliseconds,
      },
    },
  };
  return addRecentHappening(stateWithItemInHands, `Cyrus is reaching for the ${getLooseItemDisplayName(looseItemIdentifier)}…`);
}

/**
 * Cyrus picks something up to make a mess with: a toy out of the toy box (or a sock out of
 * the hamper…), or something off the floor to move somewhere worse. He crawls off with it
 * until he drops it. One thing at a time.
 */
export function startCarryingLooseItem(gameState: GameState, looseItemIdentifier: string): GameState {
  const looseItem = getLooseItemState(gameState, looseItemIdentifier);
  const wasPutAway = looseItem?.whereabouts.kind === "putAway";
  // Making a mess and getting hurt are separate moments: this toy can't hurt him until a
  // while after he drops it (the cooldown is held at full while he carries it).
  const stateWithItemInHands: GameState = startDoItAgainCooldown(
    {
      ...setLooseItemWhereabouts(gameState, looseItemIdentifier, { kind: "inCyrusHands" }),
      cyrusStatus: {
        ...gameState.cyrusStatus,
        itemInCyrusHands: { looseItemIdentifier, stage: "carrying", millisecondsLeftInStage: 0 },
      },
    },
    freshlyCarriedItemCooldownKey(looseItemIdentifier),
    gameTuning.cyrusFreshlyCarriedItemIsHarmlessForMilliseconds,
  );
  if (!wasPutAway) {
    return stateWithItemInHands;
  }
  const homeIdentifier = getLooseItemDefinition(looseItemIdentifier)?.homeIdentifier ?? "";
  const homeName = getLooseItemHomeDefinition(homeIdentifier)?.displayName ?? "box";
  return addRecentHappening(
    stateWithItemInHands,
    `Cyrus took the ${getLooseItemDisplayName(looseItemIdentifier)} out of the ${homeName}!`,
  );
}

/** Cyrus lets go of whatever he's carrying: it lands on the floor wherever he is. */
export function dropLooseItemCyrusIsCarrying(gameState: GameState): GameState {
  const itemInCyrusHands = gameState.cyrusStatus.itemInCyrusHands;
  if (itemInCyrusHands?.stage !== "carrying") {
    return gameState;
  }
  return {
    ...setLooseItemWhereabouts(gameState, itemInCyrusHands.looseItemIdentifier, {
      kind: "onFloor",
      position: findOpenFloorNear(gameState, gameState.playerPositions.cyrus),
    }),
    cyrusStatus: { ...gameState.cyrusStatus, itemInCyrusHands: null },
  };
}

/**
 * Cyrus's grab → chew timer. A grab that runs its course turns into chewing (the Uh-oh
 * countdown); a chew that runs its course means he swallowed it. Carrying has no timer.
 */
export function advanceLooseItemTimers(gameState: GameState, elapsedMilliseconds: number): GameState {
  let updatedState = gameState;
  const itemInCyrusHands = updatedState.cyrusStatus.itemInCyrusHands;
  if (itemInCyrusHands === null || itemInCyrusHands.stage === "carrying") {
    return updatedState;
  }
  const itemName = getLooseItemDisplayName(itemInCyrusHands.looseItemIdentifier);
  const millisecondsLeftInStage = itemInCyrusHands.millisecondsLeftInStage - elapsedMilliseconds;

  if (millisecondsLeftInStage > 0) {
    return {
      ...updatedState,
      cyrusStatus: { ...updatedState.cyrusStatus, itemInCyrusHands: { ...itemInCyrusHands, millisecondsLeftInStage } },
    };
  }

  if (itemInCyrusHands.stage === "grabbing") {
    // Any time left over from the grab counts against the chew, so big test steps stay exact.
    updatedState = {
      ...updatedState,
      cyrusStatus: {
        ...updatedState.cyrusStatus,
        itemInCyrusHands: {
          ...itemInCyrusHands,
          stage: "chewing",
          millisecondsLeftInStage: gameTuning.uhOhTimerDurationInMilliseconds,
        },
      },
    };
    updatedState = addRecentHappening(updatedState, `Uh-oh! Cyrus put the ${itemName} in his mouth!`);
    return advanceLooseItemTimers(updatedState, -millisecondsLeftInStage);
  }

  updatedState = {
    ...setLooseItemWhereabouts(updatedState, itemInCyrusHands.looseItemIdentifier, { kind: "eaten" }),
    cyrusStatus: { ...updatedState.cyrusStatus, itemInCyrusHands: null },
  };
  return recordBooBoo(addRecentHappening(updatedState, `Cyrus ate the ${itemName}. Boo-boo!`));
}
