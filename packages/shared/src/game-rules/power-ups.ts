import {
  distanceBetweenFloorPositions,
  distanceFromPositionToFootprint,
  interactiveObjectDefinitions,
  type OpenableObjectDefinition,
  pushPositionOutOfFurniture,
} from "../apartment/index.ts";
import { getBlockingFootprintsInGameState } from "./doors-and-climbing.ts";
import { addRecentHappening, type CyrusContainment, type GameState, type PowerUpType } from "./game-state.ts";
import { changeParentSanity } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * The parent's power-ups (keys 1, 2, 3), earned from tickets finished on time. Each slot
 * holds a stack of one kind; using one spends one. Like all rules these are pure: the
 * client asks `getPowerUpSlotStatuses` how to draw the buttons, the server calls
 * `activatePowerUpFromSlot` to make it happen.
 */

export const powerUpDisplayNames: Readonly<Record<PowerUpType, string>> = {
  cabinetLock: "cabinet lock",
  drawerLatch: "drawer latch",
  pacifier: "pacifier",
  babyGate: "baby gate",
  playpen: "playpen",
  highChair: "high chair",
  squeakyToy: "squeaky toy",
  fancyCoffee: "fancy coffee",
};

export interface PowerUpSlotStatus {
  readonly slotIndex: number;
  readonly powerUpType: PowerUpType | null;
  readonly quantity: number;
  readonly isUsableNow: boolean;
  /** Why it's greyed out, or what pressing it will do ("Lock the toilet lid"). */
  readonly hint: string;
}

function isCyrusInParentsReach(gameState: GameState): boolean {
  return (
    gameState.cyrusStatus.isBeingCarried ||
    distanceBetweenFloorPositions(gameState.playerPositions.parent, gameState.playerPositions.cyrus) <=
      gameTuning.interactionReachInMetres
  );
}

/** The nearest unlocked door, lid or drawer in reach that this kind of lock fits. */
function findLockableObjectInReach(
  gameState: GameState,
  lockType: "cabinetLock" | "drawerLatch",
): OpenableObjectDefinition | undefined {
  return interactiveObjectDefinitions
    .flatMap((objectDefinition) => {
      if (objectDefinition.objectKind !== "openable" || objectDefinition.lockedBy !== lockType) {
        return [];
      }
      const objectState = gameState.objectStates[objectDefinition.objectIdentifier];
      const distanceInMetres = distanceFromPositionToFootprint(gameState.playerPositions.parent, objectDefinition.footprint);
      return objectState?.objectKind === "openable" &&
        !objectState.isLocked &&
        distanceInMetres <= gameTuning.interactionReachInMetres
        ? [{ objectDefinition, distanceInMetres }]
        : [];
    })
    .sort((first, second) => first.distanceInMetres - second.distanceInMetres)[0]?.objectDefinition;
}

/** Decides whether a power-up can be used right now, and describes what it would do. */
function describePowerUpUse(
  gameState: GameState,
  powerUpType: PowerUpType,
): { readonly isUsableNow: boolean; readonly hint: string } {
  if (gameState.phase !== "cyrusAwake") {
    return { isUsableNow: false, hint: "Not yet" };
  }
  const { cyrusStatus } = gameState;
  switch (powerUpType) {
    case "cabinetLock":
    case "drawerLatch": {
      const lockableObject = findLockableObjectInReach(gameState, powerUpType);
      return lockableObject
        ? { isUsableNow: true, hint: `Lock the ${lockableObject.displayName}` }
        : { isUsableNow: false, hint: powerUpType === "cabinetLock" ? "Find a cabinet" : "Find a drawer" };
    }
    case "pacifier":
      return isCyrusInParentsReach(gameState)
        ? { isUsableNow: true, hint: cyrusStatus.isCrying ? "Stop the crying" : "No crying for a bit" }
        : { isUsableNow: false, hint: "Get closer to Cyrus" };
    case "fancyCoffee":
      return { isUsableNow: true, hint: "Sanity boost" };
    case "squeakyToy":
      if (
        cyrusStatus.containment ||
        cyrusStatus.isBeingCarried ||
        cyrusStatus.climbingObjectIdentifier ||
        cyrusStatus.slippingOnMess
      ) {
        return { isUsableNow: false, hint: "He's busy" };
      }
      return isCyrusInParentsReach(gameState)
        ? { isUsableNow: true, hint: "Hand it to Cyrus" }
        : { isUsableNow: false, hint: "Get closer to Cyrus" };
    case "highChair":
    case "playpen":
      return cyrusStatus.isBeingCarried
        ? { isUsableNow: true, hint: `Put him in the ${powerUpDisplayNames[powerUpType]}` }
        : { isUsableNow: false, hint: "Pick Cyrus up first" };
    case "babyGate":
      // Needs doorways in the apartment layout; it stays out of the reward pool until then.
      return { isUsableNow: false, hint: "Coming soon" };
  }
}

export function getPowerUpSlotStatuses(gameState: GameState): PowerUpSlotStatus[] {
  return gameState.parentStatus.powerUpSlots.map((powerUpSlot, slotIndex) => {
    if (!powerUpSlot) {
      return { slotIndex, powerUpType: null, quantity: 0, isUsableNow: false, hint: "Empty" };
    }
    const { isUsableNow, hint } = describePowerUpUse(gameState, powerUpSlot.powerUpType);
    return { slotIndex, powerUpType: powerUpSlot.powerUpType, quantity: powerUpSlot.quantity, isUsableNow, hint };
  });
}

function spendOneFromSlot(gameState: GameState, slotIndex: number): GameState {
  return {
    ...gameState,
    parentStatus: {
      ...gameState.parentStatus,
      powerUpSlots: gameState.parentStatus.powerUpSlots.map((powerUpSlot, index) =>
        index !== slotIndex || !powerUpSlot
          ? powerUpSlot
          : powerUpSlot.quantity > 1
            ? { ...powerUpSlot, quantity: powerUpSlot.quantity - 1 }
            : null,
      ),
    },
  };
}

function containCyrus(gameState: GameState, containment: CyrusContainment): GameState {
  return {
    ...gameState,
    playerPositions: { ...gameState.playerPositions, cyrus: containment.position },
    cyrusStatus: {
      ...gameState.cyrusStatus,
      containment,
      isBeingCarried: false,
      climbingObjectIdentifier: null,
      slippingOnMess: null,
      wobbleMeterFraction: 0,
    },
  };
}

/** The parent pressed 1, 2 or 3. Returns the state unchanged (wasUsed: false) if that power-up can't be used right now. */
export function activatePowerUpFromSlot(
  gameState: GameState,
  slotIndex: number,
): { readonly gameState: GameState; readonly wasUsed: boolean } {
  const powerUpSlot = gameState.parentStatus.powerUpSlots[slotIndex];
  if (!powerUpSlot || !describePowerUpUse(gameState, powerUpSlot.powerUpType).isUsableNow) {
    return { gameState, wasUsed: false };
  }
  const stateAfterSpending = spendOneFromSlot(gameState, slotIndex);
  const { cyrusStatus, playerPositions } = stateAfterSpending;

  switch (powerUpSlot.powerUpType) {
    case "cabinetLock":
    case "drawerLatch": {
      const lockableObject = findLockableObjectInReach(gameState, powerUpSlot.powerUpType);
      if (!lockableObject) {
        return { gameState, wasUsed: false };
      }
      return {
        gameState: addRecentHappening(
          {
            ...stateAfterSpending,
            objectStates: {
              ...stateAfterSpending.objectStates,
              [lockableObject.objectIdentifier]: { objectKind: "openable", isOpen: false, isLocked: true },
            },
          },
          `Click! The ${lockableObject.displayName} is baby-proofed.`,
        ),
        wasUsed: true,
      };
    }

    case "pacifier":
      return {
        gameState: addRecentHappening(
          {
            ...stateAfterSpending,
            cyrusStatus: {
              ...cyrusStatus,
              isCrying: false,
              abilityCooldownMillisecondsRemaining: {
                ...cyrusStatus.abilityCooldownMillisecondsRemaining,
                cry: Math.max(cyrusStatus.abilityCooldownMillisecondsRemaining.cry, gameTuning.pacifierCryCooldownInMilliseconds),
              },
            },
          },
          "Pacifier in. Peace and quiet.",
        ),
        wasUsed: true,
      };

    case "fancyCoffee":
      return {
        gameState: addRecentHappening(
          changeParentSanity(stateAfterSpending, gameTuning.fancyCoffeeSanityBoost),
          "Ahh, fancy coffee.",
        ),
        wasUsed: true,
      };

    case "squeakyToy":
      return {
        gameState: addRecentHappening(
          containCyrus(stateAfterSpending, {
            containmentKind: "squeakyToy",
            escapePressesRemaining: gameTuning.squeakyToyEscapePresses,
            millisecondsRemaining: gameTuning.squeakyToyMaximumDurationInMilliseconds,
            position: playerPositions.cyrus,
          }),
          "Squeak squeak! Cyrus is distracted.",
        ),
        wasUsed: true,
      };

    case "highChair":
    case "playpen": {
      // The chair or pen is set down right where the parent is standing (nudged clear of furniture).
      const containerPosition = pushPositionOutOfFurniture(
        playerPositions.parent,
        0.4,
        getBlockingFootprintsInGameState(gameState),
      );
      const isHighChair = powerUpSlot.powerUpType === "highChair";
      return {
        gameState: addRecentHappening(
          {
            ...containCyrus(stateAfterSpending, {
              containmentKind: powerUpSlot.powerUpType,
              escapePressesRemaining: isHighChair ? gameTuning.highChairEscapePresses : gameTuning.playpenEscapePresses,
              millisecondsRemaining: isHighChair
                ? gameTuning.highChairMaximumDurationInMilliseconds
                : gameTuning.playpenMaximumDurationInMilliseconds,
              position: containerPosition,
            }),
            // Setting him down ends the carry, but doesn't use up the Pick up ability.
            parentStatus: {
              ...stateAfterSpending.parentStatus,
              carryMillisecondsRemaining: null,
              isCurrentCarryAFreeRescue: false,
            },
          },
          isHighChair ? "Into the high chair! Peas everywhere." : "Into the playpen!",
        ),
        wasUsed: true,
      };
    }

    case "babyGate":
      return { gameState, wasUsed: false };
  }
}

/** Cyrus pressed his escape button once (squeak, throw a pea, wriggle). Free when the presses run out. */
export function pressEscapeFromContainment(gameState: GameState): GameState {
  const containment = gameState.cyrusStatus.containment;
  if (!containment) {
    return gameState;
  }
  const escapePressesRemaining = containment.escapePressesRemaining - 1;
  if (escapePressesRemaining > 0) {
    return { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, containment: { ...containment, escapePressesRemaining } } };
  }
  return addRecentHappening(
    { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, containment: null } },
    containment.containmentKind === "squeakyToy" ? "Cyrus got bored of the squeaky toy." : "Cyrus escaped!",
  );
}

/** Ticks the containment timer; he's let out when it runs out. */
export function advanceContainment(gameState: GameState, elapsedMilliseconds: number): GameState {
  const containment = gameState.cyrusStatus.containment;
  if (!containment) {
    return gameState;
  }
  const millisecondsRemaining = containment.millisecondsRemaining - elapsedMilliseconds;
  if (millisecondsRemaining > 0) {
    return { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, containment: { ...containment, millisecondsRemaining } } };
  }
  return addRecentHappening(
    { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, containment: null } },
    "Cyrus is free again!",
  );
}
