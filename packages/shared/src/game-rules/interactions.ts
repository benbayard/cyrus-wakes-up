import {
  distanceBetweenFloorPositions,
  distanceFromPositionToFootprint,
  type FloorPosition,
  getInteractiveObjectDefinition,
  interactiveObjectDefinitions,
} from "../apartment/index.ts";
import { addRecentHappening, type GameState, type InteractiveObjectState, type PlayerRole } from "./game-state.ts";
import { changeParentMorale, putClutterItemAway, putCyrusDownWherever } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * What each player can do with the one context button.
 *
 * The same function decides what's available for the client (to label the button) and
 * for the server (to accept or reject the request), so the two can never disagree about
 * whether you were close enough, whether the drawer was already open, and so on.
 */

export type InteractionAction =
  // Cyrus
  | "openObject"
  | "pullObjectDown"
  | "putObjectInMouth"
  | "climbOnto"
  // Parent
  | "closeObject"
  | "cleanUpObject"
  | "putClutterAway"
  | "fishObjectOutOfMouth"
  | "pickUpCyrus"
  | "rescueCyrusOffFurniture"
  | "putCyrusDown";

export interface InteractionRequest {
  readonly action: InteractionAction;
  /** The object, clutter item, or null for actions aimed at Cyrus himself. */
  readonly targetIdentifier: string | null;
}

export interface AvailableInteraction extends InteractionRequest {
  readonly buttonLabel: string;
  readonly distanceInMetres: number;
  /** Lower comes first. Emergencies (fish it out, rescue) beat everything else for the parent. */
  readonly priority: number;
}

const emergencyPriority = 0;
const carryingPriority = 1;
const ordinaryPriority = 2;

function getObjectState(gameState: GameState, objectIdentifier: string): InteractiveObjectState | undefined {
  return gameState.objectStates[objectIdentifier];
}

function isMouthableObjectReachable(gameState: GameState, mouthableObjectIdentifier: string): boolean {
  const objectDefinition = getInteractiveObjectDefinition(mouthableObjectIdentifier);
  if (objectDefinition?.objectKind !== "mouthable") {
    return false;
  }
  if (objectDefinition.hiddenInsideObjectIdentifier === null) {
    return true;
  }
  const containerState = getObjectState(gameState, objectDefinition.hiddenInsideObjectIdentifier);
  return containerState?.objectKind === "openable" && containerState.isOpen;
}

/** Every object-based interaction within reach of `playerPosition`, before role/phase filtering. */
function findObjectInteractionsInReach(
  gameState: GameState,
  role: PlayerRole,
  playerPosition: FloorPosition,
): AvailableInteraction[] {
  const availableInteractions: AvailableInteraction[] = [];
  const reach = gameTuning.interactionReachInMetres;

  for (const objectDefinition of interactiveObjectDefinitions) {
    const objectState = getObjectState(gameState, objectDefinition.objectIdentifier);
    const objectName = objectDefinition.displayName;

    switch (objectDefinition.objectKind) {
      case "openable": {
        const distanceInMetres = distanceFromPositionToFootprint(playerPosition, objectDefinition.footprint);
        if (distanceInMetres > reach || objectState?.objectKind !== "openable") {
          break;
        }
        if (role === "cyrus" && !objectState.isOpen) {
          availableInteractions.push({
            action: "openObject",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Open the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        if (role === "parent" && objectState.isOpen) {
          availableInteractions.push({
            action: "closeObject",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Close the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        break;
      }

      case "tippable": {
        const distanceInMetres = distanceBetweenFloorPositions(playerPosition, objectDefinition.position);
        if (distanceInMetres > reach || objectState?.objectKind !== "tippable") {
          break;
        }
        if (role === "cyrus" && objectState.tippableStatus === "onSurface") {
          availableInteractions.push({
            action: "pullObjectDown",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Pull down the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        if (role === "parent" && objectState.tippableStatus === "onFloor") {
          availableInteractions.push({
            action: "cleanUpObject",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Clean up the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        break;
      }

      case "mouthable": {
        const distanceInMetres = distanceBetweenFloorPositions(playerPosition, objectDefinition.position);
        if (
          role === "cyrus" &&
          distanceInMetres <= reach &&
          objectState?.objectKind === "mouthable" &&
          objectState.mouthableStatus === "lyingAround" &&
          gameState.cyrusStatus.mouthedObjectIdentifier === null &&
          isMouthableObjectReachable(gameState, objectDefinition.objectIdentifier)
        ) {
          availableInteractions.push({
            action: "putObjectInMouth",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Taste the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        break;
      }

      case "climbable": {
        const distanceInMetres = distanceFromPositionToFootprint(playerPosition, objectDefinition.footprint);
        if (role === "cyrus" && distanceInMetres <= reach && gameState.cyrusStatus.climbingObjectIdentifier === null) {
          availableInteractions.push({
            action: "climbOnto",
            targetIdentifier: objectDefinition.objectIdentifier,
            buttonLabel: `Climb the ${objectName}`,
            distanceInMetres,
            priority: ordinaryPriority,
          });
        }
        break;
      }

      case "solidFurniture":
        break;
    }
  }

  if (role === "parent") {
    for (const clutterItem of gameState.clutterItems) {
      const distanceInMetres = distanceBetweenFloorPositions(playerPosition, clutterItem.position);
      if (!clutterItem.isPutAway && distanceInMetres <= reach) {
        availableInteractions.push({
          action: "putClutterAway",
          targetIdentifier: clutterItem.clutterItemIdentifier,
          buttonLabel: "Put this away",
          distanceInMetres,
          priority: ordinaryPriority,
        });
      }
    }
  }

  return availableInteractions;
}

/** Interactions aimed at Cyrus himself (only the parent has these). */
function findParentInteractionsWithCyrus(gameState: GameState): AvailableInteraction[] {
  const { cyrusStatus, parentStatus, playerPositions } = gameState;
  // When Cyrus is up on furniture, reaching the furniture is enough: you can grab him off the couch from either end.
  const climbedObject = cyrusStatus.climbingObjectIdentifier
    ? getInteractiveObjectDefinition(cyrusStatus.climbingObjectIdentifier)
    : undefined;
  const distanceToCyrus =
    climbedObject?.objectKind === "climbable"
      ? distanceFromPositionToFootprint(playerPositions.parent, climbedObject.footprint)
      : distanceBetweenFloorPositions(playerPositions.parent, playerPositions.cyrus);
  const isCyrusInReach = cyrusStatus.isBeingCarried || distanceToCyrus <= gameTuning.interactionReachInMetres;
  const availableInteractions: AvailableInteraction[] = [];

  if (cyrusStatus.mouthedObjectIdentifier !== null && isCyrusInReach) {
    const mouthedObjectName = getInteractiveObjectDefinition(cyrusStatus.mouthedObjectIdentifier)?.displayName ?? "it";
    availableInteractions.push({
      action: "fishObjectOutOfMouth",
      targetIdentifier: null,
      buttonLabel: `Fish out the ${mouthedObjectName}!`,
      distanceInMetres: distanceToCyrus,
      priority: emergencyPriority,
    });
  }

  if (cyrusStatus.isBeingCarried) {
    availableInteractions.push({
      action: "putCyrusDown",
      targetIdentifier: null,
      buttonLabel: "Put Cyrus down",
      distanceInMetres: 0,
      priority: carryingPriority,
    });
    return availableInteractions;
  }

  if (!isCyrusInReach) {
    return availableInteractions;
  }

  if (cyrusStatus.climbingObjectIdentifier !== null) {
    // A rescue off wobbly furniture is always allowed and doesn't use the pick-up ability.
    availableInteractions.push({
      action: "rescueCyrusOffFurniture",
      targetIdentifier: null,
      buttonLabel: "Rescue Cyrus!",
      distanceInMetres: distanceToCyrus,
      priority: emergencyPriority,
    });
  } else if (parentStatus.pickUpCooldownMillisecondsRemaining <= 0) {
    availableInteractions.push({
      action: "pickUpCyrus",
      targetIdentifier: null,
      buttonLabel: "Pick up Cyrus",
      distanceInMetres: distanceToCyrus,
      priority: ordinaryPriority,
    });
  }
  return availableInteractions;
}

/**
 * Everything `role` can do right now, best first. The client shows the first one on the
 * context button; the server accepts a request only if it's in this list.
 */
export function getAvailableInteractions(gameState: GameState, role: PlayerRole): AvailableInteraction[] {
  const { phase, cyrusStatus } = gameState;
  let availableInteractions: AvailableInteraction[];

  if (role === "cyrus") {
    // Cyrus naps through the tidy-up rush and can't reach anything while he's being carried.
    if (phase !== "cyrusAwake" || cyrusStatus.isBeingCarried) {
      return [];
    }
    availableInteractions = findObjectInteractionsInReach(gameState, "cyrus", gameState.playerPositions.cyrus);
  } else {
    if (phase !== "tidyUpRush" && phase !== "cyrusAwake") {
      return [];
    }
    const interactionsWithCyrus = phase === "cyrusAwake" ? findParentInteractionsWithCyrus(gameState) : [];
    // Hands full: while carrying Cyrus the parent can only deal with Cyrus.
    const objectInteractions = cyrusStatus.isBeingCarried
      ? []
      : findObjectInteractionsInReach(gameState, "parent", gameState.playerPositions.parent);
    availableInteractions = [...interactionsWithCyrus, ...objectInteractions];
  }

  return availableInteractions.sort(
    (firstInteraction, secondInteraction) =>
      firstInteraction.priority - secondInteraction.priority ||
      firstInteraction.distanceInMetres - secondInteraction.distanceInMetres,
  );
}

function setObjectState(gameState: GameState, objectIdentifier: string, objectState: InteractiveObjectState): GameState {
  return { ...gameState, objectStates: { ...gameState.objectStates, [objectIdentifier]: objectState } };
}

/**
 * Carries out a requested interaction if it's currently available to `role`.
 * Returns the state unchanged (wasApplied: false) for anything not allowed right now.
 */
export function applyInteraction(
  gameState: GameState,
  role: PlayerRole,
  requestedInteraction: InteractionRequest,
): { readonly gameState: GameState; readonly wasApplied: boolean } {
  const matchingAvailableInteraction = getAvailableInteractions(gameState, role).find(
    (availableInteraction) =>
      availableInteraction.action === requestedInteraction.action &&
      availableInteraction.targetIdentifier === requestedInteraction.targetIdentifier,
  );
  if (!matchingAvailableInteraction) {
    return { gameState, wasApplied: false };
  }

  const targetIdentifier = requestedInteraction.targetIdentifier ?? "";
  const targetName = getInteractiveObjectDefinition(targetIdentifier)?.displayName ?? "it";

  switch (requestedInteraction.action) {
    case "openObject":
      return {
        gameState: addRecentHappening(
          setObjectState(gameState, targetIdentifier, { objectKind: "openable", isOpen: true }),
          `Cyrus opened the ${targetName}.`,
        ),
        wasApplied: true,
      };

    case "closeObject":
      return {
        gameState: setObjectState(gameState, targetIdentifier, { objectKind: "openable", isOpen: false }),
        wasApplied: true,
      };

    case "pullObjectDown": {
      const objectDefinition = getInteractiveObjectDefinition(targetIdentifier);
      const didItBreak = objectDefinition?.objectKind === "tippable" && objectDefinition.breaksWhenItFalls;
      let updatedState = setObjectState(gameState, targetIdentifier, { objectKind: "tippable", tippableStatus: "onFloor" });
      if (didItBreak) {
        updatedState = changeParentMorale(updatedState, -gameTuning.parentMoraleLostWhenSomethingBreaks);
      }
      return {
        gameState: addRecentHappening(
          updatedState,
          didItBreak ? `CRASH! Cyrus knocked the ${targetName} off.` : `Cyrus pulled the ${targetName} down.`,
        ),
        wasApplied: true,
      };
    }

    case "cleanUpObject":
      return {
        gameState: changeParentMorale(
          setObjectState(gameState, targetIdentifier, { objectKind: "tippable", tippableStatus: "cleanedUp" }),
          gameTuning.parentMoraleGainedForCleaningUp,
        ),
        wasApplied: true,
      };

    case "putClutterAway":
      return { gameState: putClutterItemAway(gameState, targetIdentifier), wasApplied: true };

    case "putObjectInMouth": {
      const updatedState = setObjectState(gameState, targetIdentifier, {
        objectKind: "mouthable",
        mouthableStatus: "inCyrusMouth",
      });
      return {
        gameState: addRecentHappening(
          {
            ...updatedState,
            cyrusStatus: {
              ...updatedState.cyrusStatus,
              mouthedObjectIdentifier: targetIdentifier,
              uhOhMillisecondsRemaining: gameTuning.uhOhTimerDurationInMilliseconds,
            },
          },
          `Uh-oh! Cyrus put the ${targetName} in his mouth!`,
        ),
        wasApplied: true,
      };
    }

    case "fishObjectOutOfMouth": {
      const mouthedObjectIdentifier = gameState.cyrusStatus.mouthedObjectIdentifier ?? "";
      const updatedState = setObjectState(gameState, mouthedObjectIdentifier, {
        objectKind: "mouthable",
        mouthableStatus: "putAwaySafely",
      });
      return {
        gameState: changeParentMorale(
          {
            ...updatedState,
            cyrusStatus: { ...updatedState.cyrusStatus, mouthedObjectIdentifier: null, uhOhMillisecondsRemaining: null },
          },
          gameTuning.parentMoraleGainedForFishingSomethingOut,
        ),
        wasApplied: true,
      };
    }

    case "climbOnto": {
      const objectDefinition = getInteractiveObjectDefinition(targetIdentifier);
      if (objectDefinition?.objectKind !== "climbable") {
        return { gameState, wasApplied: false };
      }
      return {
        gameState: addRecentHappening(
          {
            ...gameState,
            playerPositions: { ...gameState.playerPositions, cyrus: objectDefinition.footprint.centre },
            cyrusStatus: { ...gameState.cyrusStatus, climbingObjectIdentifier: targetIdentifier, wobbleMeterFraction: 0 },
          },
          `Cyrus climbed onto the ${targetName}!`,
        ),
        wasApplied: true,
      };
    }

    case "pickUpCyrus":
    case "rescueCyrusOffFurniture": {
      const isFreeRescue = requestedInteraction.action === "rescueCyrusOffFurniture";
      return {
        gameState: {
          ...gameState,
          playerPositions: { ...gameState.playerPositions, cyrus: gameState.playerPositions.parent },
          cyrusStatus: { ...gameState.cyrusStatus, isBeingCarried: true, climbingObjectIdentifier: null, wobbleMeterFraction: 0 },
          parentStatus: {
            ...gameState.parentStatus,
            carryMillisecondsRemaining: gameTuning.parentMaximumCarryDurationInMilliseconds,
            isCurrentCarryAFreeRescue: isFreeRescue,
          },
        },
        wasApplied: true,
      };
    }

    case "putCyrusDown":
      return { gameState: putCyrusDownWherever(gameState), wasApplied: true };
  }
}
