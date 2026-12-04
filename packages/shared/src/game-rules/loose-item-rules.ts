import {
  clampPositionToApartmentBounds,
  type FloorFootprint,
  type FloorPosition,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  getLooseItemHomeDefinition,
  pushPositionOutOfFurniture,
} from "../apartment/index.ts";
import { addRecentHappening, type GameState, type LooseItemState, type LooseItemWhereabouts } from "./game-state.ts";
import { changeParentSanity, recordBooBoo } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * The rules for loose items (see apartment/loose-items.ts for the items themselves).
 *
 * The loop: the parent picks an item up and carries it to its home. Cyrus dumps homes
 * back out, or grabs something mouthable and starts chewing. Taking an item off Cyrus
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

/** True when a home can be dumped out right now: Cyrus can reach inside, and any door on it is open. */
export function isLooseItemHomeOpenToCyrus(gameState: GameState, homeIdentifier: string): boolean {
  if (!getLooseItemHomeDefinition(homeIdentifier)?.cyrusCanDumpItOut) {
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
function findOpenFloorNear(position: FloorPosition): FloorPosition {
  return clampPositionToApartmentBounds(
    pushPositionOutOfFurniture(position, 0.15, getBlockingFootprints({ exceptClimbableIdentifier: null })),
  );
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
      position: findOpenFloorNear(gameState.playerPositions.parent),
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
  const stateWithItemInHands: GameState = {
    ...setLooseItemWhereabouts(gameState, looseItemIdentifier, { kind: "inCyrusHands" }),
    cyrusStatus: {
      ...gameState.cyrusStatus,
      itemInCyrusHands: {
        looseItemIdentifier,
        stage: "grabbing",
        millisecondsLeftInStage: gameTuning.cyrusGrabDurationInMilliseconds,
      },
    },
  };
  return addRecentHappening(stateWithItemInHands, `Cyrus is reaching for the ${getLooseItemDisplayName(looseItemIdentifier)}…`);
}

/** Everything put away in this home spills onto the floor around Cyrus. */
export function dumpOutLooseItemHome(gameState: GameState, homeIdentifier: string): GameState {
  let spilledItemCount = 0;
  const cyrusPosition = gameState.playerPositions.cyrus;
  const looseItemsAfterDump = gameState.looseItems.map((looseItem): LooseItemState => {
    if (
      looseItem.whereabouts.kind !== "putAway" ||
      getLooseItemDefinition(looseItem.looseItemIdentifier)?.homeIdentifier !== homeIdentifier
    ) {
      return looseItem;
    }
    // Spread the items in a little ring around him (golden-angle steps never land on top of each other).
    const ringAngleInRadians = spilledItemCount * 2.4;
    const ringRadiusInMetres = 0.35 + 0.1 * spilledItemCount;
    spilledItemCount += 1;
    return {
      ...looseItem,
      whereabouts: {
        kind: "onFloor",
        position: findOpenFloorNear({
          x: cyrusPosition.x + Math.cos(ringAngleInRadians) * ringRadiusInMetres,
          z: cyrusPosition.z + Math.sin(ringAngleInRadians) * ringRadiusInMetres,
        }),
      },
    };
  });
  const homeName = getLooseItemHomeDefinition(homeIdentifier)?.displayName ?? "box";
  return addRecentHappening(
    {
      ...gameState,
      looseItems: looseItemsAfterDump,
      cyrusStatus: {
        ...gameState.cyrusStatus,
        dumpOutCooldownMillisecondsRemaining: gameTuning.cyrusDumpOutCooldownInMilliseconds,
      },
    },
    `Cyrus dumped out the ${homeName}!`,
  );
}

/**
 * Cyrus's grab → chew timer, and his dump-out cooldown. A grab that runs its course turns
 * into chewing (the Uh-oh countdown); a chew that runs its course means he swallowed it.
 */
export function advanceLooseItemTimers(gameState: GameState, elapsedMilliseconds: number): GameState {
  let updatedState: GameState = {
    ...gameState,
    cyrusStatus: {
      ...gameState.cyrusStatus,
      dumpOutCooldownMillisecondsRemaining: Math.max(
        0,
        gameState.cyrusStatus.dumpOutCooldownMillisecondsRemaining - elapsedMilliseconds,
      ),
    },
  };

  const itemInCyrusHands = updatedState.cyrusStatus.itemInCyrusHands;
  if (itemInCyrusHands === null) {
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
