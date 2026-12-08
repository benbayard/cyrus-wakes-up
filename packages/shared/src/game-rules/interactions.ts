import {
  distanceBetweenFloorPositions,
  distanceFromPositionToFootprint,
  type FloorFootprint,
  type FloorPosition,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  getLooseItemHomeDefinition,
  interactiveObjectDefinitions,
  looseItemHomeDefinitions,
} from "../apartment/index.ts";
import {
  canCyrusGetIntoTroubleNow,
  canCyrusHurtHimselfWithItemYet,
  canReachWithoutGoingThroughWalls,
  climbCooldownKey,
  findDoorInteractions,
  finishCyrusPushingDoorOpen,
  getDoItAgainCooldownRemaining,
  setDoorOpen,
  slipCooldownKey,
  startDoItAgainCooldown,
  startTroubleBreather,
} from "./doors-and-climbing.ts";
import {
  addRecentHappening,
  type GameState,
  type HeldInteraction,
  type InteractiveObjectState,
  isCyrusTryingToEatSomething,
  type PlayerRole,
} from "./game-state.ts";
import {
  dropCarriedLooseItem,
  dropLooseItemCyrusIsCarrying,
  getLooseItemDisplayName,
  getLooseItemHomeFootprint,
  isLooseItemHomeOpenToCyrus,
  pickUpLooseItem,
  putCarriedLooseItemAway,
  startCarryingLooseItem,
  startGrabbingLooseItem,
  takeLooseItemFromCyrus,
} from "./loose-item-rules.ts";
import { listMessesOnTheFloor, startSlidingInMess } from "./mess-hazards.ts";
import { pressEscapeFromContainment } from "./power-ups.ts";
import { changeParentSanity, putCyrusDownWherever } from "./round-rules.ts";
import { completeTaskStep, getNextStepOfTicket, getTaskStepHoldDuration } from "./task-tickets.ts";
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
  | "climbOnto"
  | "grabLooseItem"
  | "carryOffLooseItem"
  | "dropLooseItemAsCyrus"
  | "slideInMess"
  | "pushDoorOpen"
  // Parent
  | "closeObject"
  | "cleanUpObject"
  | "pickUpLooseItem"
  | "putLooseItemAway"
  | "dropCarriedLooseItem"
  | "takeLooseItemFromCyrus"
  | "pickUpCyrus"
  | "rescueCyrusOffFurniture"
  | "putCyrusDown"
  | "openDoor"
  | "closeDoor"
  // Parent, hold-to-fill
  | "sootheCyrus"
  | "changeDiaper"
  // Parent: one step of a task ticket (tap or hold, depending on the step)
  | "doTaskStep"
  // Cyrus: one press of the squeaky-toy / high-chair escape minigame
  | "escapeContainment";

/**
 * Which button triggers an interaction: the big context button (E), or the parent's
 * Pick up button (Space), which handles everything about lifting Cyrus.
 */
export type InteractionInputSlot = "contextButton" | "pickUpButton";

export interface InteractionRequest {
  readonly action: InteractionAction;
  /** The object, loose item or loose-item home, or null for actions aimed at Cyrus himself (or at whatever the parent is carrying). */
  readonly targetIdentifier: string | null;
}

/** An interaction as the finder functions build it; optional fields get defaults in getAvailableInteractions. */
interface InteractionCandidate extends InteractionRequest {
  readonly buttonLabel: string;
  readonly distanceInMetres: number;
  /** Lower comes first. Emergencies (fish it out, rescue) beat everything else for the parent. */
  readonly priority: number;
  readonly holdDurationInMilliseconds?: number;
  readonly inputSlot?: InteractionInputSlot;
}

export interface AvailableInteraction extends Omit<InteractionCandidate, "holdDurationInMilliseconds" | "inputSlot"> {
  /** Non-null for hold-to-fill actions: the button must be held this long (soothing, changing, tasks). */
  readonly holdDurationInMilliseconds: number | null;
  readonly inputSlot: InteractionInputSlot;
}

const emergencyPriority = 0;
/** Things you're in the middle of: putting Cyrus down, putting away what you carry, dumping the box you're next to. */
const carryingPriority = 1;
const ordinaryPriority = 2;

function getObjectState(gameState: GameState, objectIdentifier: string): InteractiveObjectState | undefined {
  return gameState.objectStates[objectIdentifier];
}

/** Every object-based interaction within reach of `playerPosition`, before role/phase filtering. */
function findObjectInteractionsInReach(
  gameState: GameState,
  role: PlayerRole,
  playerPosition: FloorPosition,
): InteractionCandidate[] {
  const availableInteractions: InteractionCandidate[] = [];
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
        // Baby-proofed (locked) doors and drawers won't budge for Cyrus.
        if (role === "cyrus" && !objectState.isOpen && !objectState.isLocked) {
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

      case "climbable": {
        const distanceInMetres = distanceFromPositionToFootprint(playerPosition, objectDefinition.footprint);
        if (
          role === "cyrus" &&
          distanceInMetres <= reach &&
          gameState.cyrusStatus.climbingObjectIdentifier === null &&
          canCyrusGetIntoTroubleNow(gameState) &&
          // Just got off this one? He has to find something else to climb for a while.
          getDoItAgainCooldownRemaining(gameState, climbCooldownKey(objectDefinition.objectIdentifier)) <= 0
        ) {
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
      // Doors work even with your hands full, so they're found separately (see findDoorInteractions).
      case "door":
        break;
    }
  }

  return availableInteractions;
}

/**
 * Loose items for the parent: pick one up (hands empty), put it away (standing at its
 * home), or drop it (the Pick up button, so the context button stays free).
 */
function findParentLooseItemInteractions(gameState: GameState): InteractionCandidate[] {
  const parentPosition = gameState.playerPositions.parent;
  const reach = gameTuning.interactionReachInMetres;
  const carriedLooseItemIdentifier = gameState.parentStatus.carriedLooseItemIdentifier;

  if (carriedLooseItemIdentifier !== null) {
    const homeIdentifier = getLooseItemDefinition(carriedLooseItemIdentifier)?.homeIdentifier;
    const homeFootprint = homeIdentifier ? getLooseItemHomeFootprint(homeIdentifier) : undefined;
    const homeName = homeIdentifier ? getLooseItemHomeDefinition(homeIdentifier)?.displayName : undefined;
    const availableInteractions: InteractionCandidate[] = [];
    if (homeFootprint) {
      const distanceInMetres = distanceFromPositionToFootprint(parentPosition, homeFootprint);
      if (distanceInMetres <= reach) {
        availableInteractions.push({
          action: "putLooseItemAway",
          targetIdentifier: carriedLooseItemIdentifier,
          buttonLabel: `Put in the ${homeName ?? "box"}`,
          distanceInMetres,
          priority: carryingPriority,
        });
      }
    }
    // Carrying Cyrus too? Then the Pick up button is "Put down" for him, so no dropping until he's down.
    if (!gameState.cyrusStatus.isBeingCarried) {
      availableInteractions.push({
        action: "dropCarriedLooseItem",
        targetIdentifier: null,
        buttonLabel: "Drop it",
        distanceInMetres: 0,
        priority: carryingPriority,
        inputSlot: "pickUpButton",
      });
    }
    return availableInteractions;
  }

  if (gameState.cyrusStatus.isBeingCarried) {
    // Hands full of baby.
    return [];
  }
  return gameState.looseItems.flatMap((looseItem): InteractionCandidate[] => {
    if (looseItem.whereabouts.kind !== "onFloor") {
      return [];
    }
    const distanceInMetres = distanceBetweenFloorPositions(parentPosition, looseItem.whereabouts.position);
    if (distanceInMetres > reach) {
      return [];
    }
    return [
      {
        action: "pickUpLooseItem",
        targetIdentifier: looseItem.looseItemIdentifier,
        buttonLabel: `Pick up the ${getLooseItemDisplayName(looseItem.looseItemIdentifier)}`,
        distanceInMetres,
        // Just below a chore step: standing at the station you came for, a sock by your feet shouldn't steal the button.
        priority: ordinaryPriority + 0.5,
      },
    ];
  });
}

/**
 * Loose items for Cyrus. Hands empty: grab something mouthable off the floor (to chew), pick
 * up anything else off the floor, or take one thing out of a home (to spread around the
 * apartment). Carrying something: drop it wherever he is.
 */
function findCyrusLooseItemInteractions(gameState: GameState): InteractionCandidate[] {
  const cyrusPosition = gameState.playerPositions.cyrus;
  const reach = gameTuning.interactionReachInMetres;
  const itemInCyrusHands = gameState.cyrusStatus.itemInCyrusHands;

  if (itemInCyrusHands !== null) {
    return itemInCyrusHands.stage === "carrying"
      ? [
          {
            action: "dropLooseItemAsCyrus",
            targetIdentifier: null,
            buttonLabel: `Drop the ${getLooseItemDisplayName(itemInCyrusHands.looseItemIdentifier)}`,
            distanceInMetres: 0,
            // Below the furniture he's next to: dropping things is what he does on his way past.
            priority: ordinaryPriority + 1,
          },
        ]
      : [];
  }

  const availableInteractions: InteractionCandidate[] = [];
  for (const looseItem of gameState.looseItems) {
    if (looseItem.whereabouts.kind !== "onFloor") {
      continue;
    }
    const distanceInMetres = distanceBetweenFloorPositions(cyrusPosition, looseItem.whereabouts.position);
    if (distanceInMetres > reach) {
      continue;
    }
    // Small things go in his mouth; bigger mess on the floor is for sliding about in (see mess-hazards.ts).
    // Not a toy he's only just been carrying about, though: that has to sit a while first.
    if (
      getLooseItemDefinition(looseItem.looseItemIdentifier)?.cyrusCanPutItInHisMouth &&
      canCyrusHurtHimselfWithItemYet(gameState, looseItem.looseItemIdentifier) &&
      canCyrusGetIntoTroubleNow(gameState)
    ) {
      availableInteractions.push({
        action: "grabLooseItem",
        targetIdentifier: looseItem.looseItemIdentifier,
        buttonLabel: `Grab the ${getLooseItemDisplayName(looseItem.looseItemIdentifier)}`,
        distanceInMetres,
        priority: ordinaryPriority,
      });
    }
  }
  for (const mess of listMessesOnTheFloor(gameState)) {
    const distanceInMetres = distanceBetweenFloorPositions(cyrusPosition, mess.position);
    // Just slid about in this one, or only just dropped it there himself? Not yet.
    const messLooseItemIdentifier = mess.messKey.startsWith("looseItem:") ? mess.messKey.slice("looseItem:".length) : null;
    const isFreshlyCarriedMess =
      messLooseItemIdentifier !== null && !canCyrusHurtHimselfWithItemYet(gameState, messLooseItemIdentifier);
    if (
      distanceInMetres <= reach &&
      !isFreshlyCarriedMess &&
      canCyrusGetIntoTroubleNow(gameState) &&
      getDoItAgainCooldownRemaining(gameState, slipCooldownKey(mess.messKey)) <= 0
    ) {
      availableInteractions.push({
        action: "slideInMess",
        targetIdentifier: mess.messKey,
        buttonLabel: `Slide in the ${mess.displayName}`,
        distanceInMetres,
        priority: ordinaryPriority,
      });
    }
  }

  for (const homeDefinition of looseItemHomeDefinitions) {
    const homeFootprint = getLooseItemHomeFootprint(homeDefinition.homeIdentifier);
    if (!homeFootprint || !isLooseItemHomeOpenToCyrus(gameState, homeDefinition.homeIdentifier)) {
      continue;
    }
    const firstItemPutAwayHere = gameState.looseItems.find(
      (looseItem) =>
        looseItem.whereabouts.kind === "putAway" &&
        getLooseItemDefinition(looseItem.looseItemIdentifier)?.homeIdentifier === homeDefinition.homeIdentifier,
    );
    if (!firstItemPutAwayHere) {
      continue;
    }
    const distanceInMetres = distanceFromPositionToFootprint(cyrusPosition, homeFootprint);
    if (distanceInMetres <= reach) {
      availableInteractions.push({
        action: "carryOffLooseItem",
        targetIdentifier: firstItemPutAwayHere.looseItemIdentifier,
        buttonLabel: `Take out the ${getLooseItemDisplayName(firstItemPutAwayHere.looseItemIdentifier)}`,
        distanceInMetres,
        // Beats climbing the toy box he's standing next to: emptying it is the better prank.
        priority: carryingPriority,
      });
    }
  }
  return availableInteractions;
}

/** The next step of each open ticket whose station is within the parent's reach. */
function findTaskStepInteractions(gameState: GameState): InteractionCandidate[] {
  return gameState.taskTickets.flatMap((taskTicket): InteractionCandidate[] => {
    const nextStep = getNextStepOfTicket(taskTicket);
    const station = nextStep ? getInteractiveObjectDefinition(nextStep.stationIdentifier) : undefined;
    if (!nextStep || station?.objectKind !== "station") {
      return [];
    }
    const distanceInMetres = distanceFromPositionToFootprint(gameState.playerPositions.parent, station.footprint);
    if (distanceInMetres > gameTuning.interactionReachInMetres) {
      return [];
    }
    const holdDurationInMilliseconds = getTaskStepHoldDuration(gameState, nextStep);
    return [
      {
        action: "doTaskStep",
        targetIdentifier: String(taskTicket.ticketNumber),
        buttonLabel: nextStep.buttonLabel,
        distanceInMetres,
        priority: ordinaryPriority,
        ...(holdDurationInMilliseconds > 0 ? { holdDurationInMilliseconds } : {}),
      },
    ];
  });
}

/** Interactions aimed at Cyrus himself (only the parent has these). */
function findParentInteractionsWithCyrus(gameState: GameState): InteractionCandidate[] {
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
  const availableInteractions: InteractionCandidate[] = [];

  if (cyrusStatus.isCrying && isCyrusInReach) {
    availableInteractions.push({
      action: "sootheCyrus",
      targetIdentifier: null,
      buttonLabel: "Soothe Cyrus",
      distanceInMetres: distanceToCyrus,
      priority: emergencyPriority,
      holdDurationInMilliseconds: gameTuning.sootheHoldDurationInMilliseconds,
    });
  }

  // Changing a diaper means carrying Cyrus to the changing table first.
  const changingTable = getInteractiveObjectDefinition("nurseryChangingTable");
  if (
    cyrusStatus.hasDirtyDiaper &&
    cyrusStatus.isBeingCarried &&
    changingTable?.objectKind === "station" &&
    distanceFromPositionToFootprint(playerPositions.parent, changingTable.footprint) <= gameTuning.interactionReachInMetres
  ) {
    availableInteractions.push({
      action: "changeDiaper",
      targetIdentifier: null,
      buttonLabel: "Change his diaper",
      distanceInMetres: 0,
      priority: emergencyPriority,
      holdDurationInMilliseconds: gameTuning.diaperChangeHoldDurationInMilliseconds,
    });
  }

  // Whatever he's carrying off, grabbing or chewing: take it (it ends up in your hands, anything you held gets dropped).
  // Only an emergency if he's about to eat it.
  if (cyrusStatus.itemInCyrusHands !== null && isCyrusInReach) {
    const isAboutToEatIt = isCyrusTryingToEatSomething(cyrusStatus.itemInCyrusHands);
    const itemName = getLooseItemDisplayName(cyrusStatus.itemInCyrusHands.looseItemIdentifier);
    availableInteractions.push({
      action: "takeLooseItemFromCyrus",
      targetIdentifier: null,
      buttonLabel: isAboutToEatIt ? `Take the ${itemName}!` : `Take the ${itemName}`,
      distanceInMetres: distanceToCyrus,
      priority: isAboutToEatIt ? emergencyPriority : ordinaryPriority,
    });
  }

  if (cyrusStatus.isBeingCarried) {
    availableInteractions.push({
      action: "putCyrusDown",
      targetIdentifier: null,
      buttonLabel: "Put down",
      distanceInMetres: 0,
      priority: carryingPriority,
      inputSlot: "pickUpButton",
    });
    return availableInteractions;
  }

  if (!isCyrusInReach) {
    return availableInteractions;
  }

  if (cyrusStatus.climbingObjectIdentifier !== null || cyrusStatus.slippingOnMess !== null) {
    // A rescue off wobbly furniture (or out of a mess he's slipping in) is always allowed and doesn't use the pick-up ability.
    availableInteractions.push({
      action: "rescueCyrusOffFurniture",
      targetIdentifier: null,
      buttonLabel: "Rescue!",
      distanceInMetres: distanceToCyrus,
      priority: emergencyPriority,
      inputSlot: "pickUpButton",
    });
  } else if (parentStatus.pickUpCooldownMillisecondsRemaining <= 0 && parentStatus.carriedLooseItemIdentifier === null) {
    // Hands full with a loose item: the Pick up button is "Drop it" instead (see findParentLooseItemInteractions).
    availableInteractions.push({
      action: "pickUpCyrus",
      targetIdentifier: null,
      buttonLabel: "Pick up",
      distanceInMetres: distanceToCyrus,
      priority: ordinaryPriority,
      inputSlot: "pickUpButton",
    });
  }
  return availableInteractions;
}

/**
 * What an interaction reaches for, so it can be checked against the walls: a spot or a
 * footprint, or null for things that reach for nothing (dropping what you hold, escaping a
 * high chair, putting Cyrus down).
 */
function describeWhatAnInteractionReachesFor(
  gameState: GameState,
  interactionCandidate: InteractionCandidate,
): { readonly target: FloorPosition | FloorFootprint; readonly exceptDoorIdentifier?: string } | null {
  const { action, targetIdentifier } = interactionCandidate;
  const objectTarget = (objectIdentifier: string | null | undefined) => {
    const objectDefinition = objectIdentifier ? getInteractiveObjectDefinition(objectIdentifier) : undefined;
    if (!objectDefinition) {
      return null;
    }
    return { target: "footprint" in objectDefinition ? objectDefinition.footprint : objectDefinition.position };
  };
  const looseItemOnFloorTarget = (looseItemIdentifier: string | null) => {
    const looseItem = gameState.looseItems.find((candidate) => candidate.looseItemIdentifier === looseItemIdentifier);
    return looseItem?.whereabouts.kind === "onFloor" ? { target: looseItem.whereabouts.position } : null;
  };
  const homeOfLooseItemTarget = (looseItemIdentifier: string | null) =>
    objectTarget(looseItemIdentifier ? getLooseItemDefinition(looseItemIdentifier)?.homeIdentifier : null);
  const cyrusTarget = () => {
    const { cyrusStatus, playerPositions } = gameState;
    if (cyrusStatus.isBeingCarried) {
      return null;
    }
    // Up on the furniture, he's reachable from anywhere around it.
    return cyrusStatus.climbingObjectIdentifier
      ? objectTarget(cyrusStatus.climbingObjectIdentifier)
      : { target: playerPositions.cyrus };
  };

  switch (action) {
    case "openObject":
    case "closeObject":
    case "pullObjectDown":
    case "cleanUpObject":
    case "climbOnto":
      return objectTarget(targetIdentifier);
    case "openDoor":
    case "closeDoor":
    case "pushDoorOpen": {
      const doorTarget = objectTarget(targetIdentifier);
      return doorTarget && targetIdentifier ? { ...doorTarget, exceptDoorIdentifier: targetIdentifier } : null;
    }
    case "grabLooseItem":
    case "pickUpLooseItem":
      return looseItemOnFloorTarget(targetIdentifier);
    case "carryOffLooseItem":
    case "putLooseItemAway":
      return homeOfLooseItemTarget(targetIdentifier);
    case "slideInMess": {
      const mess = listMessesOnTheFloor(gameState).find((candidate) => candidate.messKey === targetIdentifier);
      return mess ? { target: mess.position } : null;
    }
    case "doTaskStep": {
      const ticket = gameState.taskTickets.find((taskTicket) => String(taskTicket.ticketNumber) === targetIdentifier);
      const nextStep = ticket ? getNextStepOfTicket(ticket) : undefined;
      return objectTarget(nextStep?.stationIdentifier);
    }
    case "changeDiaper":
      return objectTarget("nurseryChangingTable");
    case "sootheCyrus":
    case "takeLooseItemFromCyrus":
    case "pickUpCyrus":
    case "rescueCyrusOffFurniture":
      return cyrusTarget();
    case "dropLooseItemAsCyrus":
    case "dropCarriedLooseItem":
    case "putCyrusDown":
    case "escapeContainment":
      return null;
  }
}

/**
 * Everything `role` can do right now, best first. The client shows the first one on the
 * context button; the server accepts a request only if it's in this list.
 */
export function getAvailableInteractions(gameState: GameState, role: PlayerRole): AvailableInteraction[] {
  const { phase, cyrusStatus } = gameState;
  let availableInteractions: InteractionCandidate[];

  if (role === "cyrus") {
    // Cyrus naps through the tidy-up rush and can't reach anything while he's being carried.
    if (phase !== "cyrusAwake" || cyrusStatus.isBeingCarried) {
      return [];
    }
    // Busy with a squeaky toy or stuck in a high chair: his button is the escape minigame.
    // (In the playpen, escaping is the Wriggle ability instead.)
    if (cyrusStatus.containment) {
      return cyrusStatus.containment.containmentKind === "playpen"
        ? []
        : [
            {
              action: "escapeContainment",
              targetIdentifier: null,
              buttonLabel: `${cyrusStatus.containment.containmentKind === "squeakyToy" ? "Squeak!" : "Throw a pea!"} (${cyrusStatus.containment.escapePressesRemaining})`,
              distanceInMetres: 0,
              priority: emergencyPriority,
              holdDurationInMilliseconds: null,
              inputSlot: "contextButton",
            },
          ];
    }
    // Mid-slide he's too busy flailing to do anything else.
    if (cyrusStatus.slippingOnMess) {
      return [];
    }
    availableInteractions = [
      ...findObjectInteractionsInReach(gameState, "cyrus", gameState.playerPositions.cyrus),
      ...findCyrusLooseItemInteractions(gameState),
      // Up on the furniture he can't reach a door.
      ...(cyrusStatus.climbingObjectIdentifier === null
        ? findDoorInteractions(gameState, "cyrus").map(
            (doorInteraction): InteractionCandidate => ({ ...doorInteraction, priority: ordinaryPriority }),
          )
        : []),
    ];
  } else {
    if (phase !== "tidyUpRush" && phase !== "cyrusAwake") {
      return [];
    }
    const interactionsWithCyrus = phase === "cyrusAwake" ? findParentInteractionsWithCyrus(gameState) : [];
    // Hands full: while carrying Cyrus or a loose item, chores and furniture have to wait.
    const areParentHandsFull = cyrusStatus.isBeingCarried || gameState.parentStatus.carriedLooseItemIdentifier !== null;
    const objectInteractions = areParentHandsFull
      ? []
      : [
          ...findObjectInteractionsInReach(gameState, "parent", gameState.playerPositions.parent),
          ...(phase === "cyrusAwake" ? findTaskStepInteractions(gameState) : []),
        ];
    // Doors open with an elbow, so they work with your hands full. They rank below chores and
    // picking things up, so walking through a doorway never steals the button from those.
    const doorInteractions = findDoorInteractions(gameState, "parent").map(
      (doorInteraction): InteractionCandidate => ({ ...doorInteraction, priority: ordinaryPriority + 0.75 }),
    );
    availableInteractions = [
      ...interactionsWithCyrus,
      ...findParentLooseItemInteractions(gameState),
      ...objectInteractions,
      ...doorInteractions,
    ];
  }

  const reachingPlayerPosition = gameState.playerPositions[role];
  return availableInteractions
    .filter((interactionCandidate) => {
      // In reach isn't enough: the reach mustn't go through a wall or a shut door.
      const reachTarget = describeWhatAnInteractionReachesFor(gameState, interactionCandidate);
      return (
        reachTarget === null ||
        canReachWithoutGoingThroughWalls(
          gameState,
          reachingPlayerPosition,
          reachTarget.target,
          reachTarget.exceptDoorIdentifier === undefined ? {} : { exceptDoorIdentifier: reachTarget.exceptDoorIdentifier },
        )
      );
    })
    .map(
      (interactionCandidate): AvailableInteraction => ({
        ...interactionCandidate,
        holdDurationInMilliseconds: interactionCandidate.holdDurationInMilliseconds ?? null,
        inputSlot: interactionCandidate.inputSlot ?? "contextButton",
      }),
    )
    .sort(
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
  // Hold-to-fill actions only happen through startHoldingInteraction + time passing.
  if (!matchingAvailableInteraction || matchingAvailableInteraction.holdDurationInMilliseconds !== null) {
    return { gameState, wasApplied: false };
  }

  const targetIdentifier = requestedInteraction.targetIdentifier ?? "";
  const targetName = getInteractiveObjectDefinition(targetIdentifier)?.displayName ?? "it";

  switch (requestedInteraction.action) {
    case "openObject":
      return {
        gameState: addRecentHappening(
          setObjectState(gameState, targetIdentifier, { objectKind: "openable", isOpen: true, isLocked: false }),
          `Cyrus opened the ${targetName}.`,
        ),
        wasApplied: true,
      };

    case "closeObject":
      return {
        gameState: setObjectState(gameState, targetIdentifier, {
          objectKind: "openable",
          isOpen: false,
          isLocked:
            gameState.objectStates[targetIdentifier]?.objectKind === "openable" &&
            gameState.objectStates[targetIdentifier].isLocked,
        }),
        wasApplied: true,
      };

    case "pullObjectDown": {
      const objectDefinition = getInteractiveObjectDefinition(targetIdentifier);
      const didItBreak = objectDefinition?.objectKind === "tippable" && objectDefinition.breaksWhenItFalls;
      let updatedState = setObjectState(gameState, targetIdentifier, { objectKind: "tippable", tippableStatus: "onFloor" });
      if (didItBreak) {
        updatedState = changeParentSanity(updatedState, -gameTuning.parentSanityLostWhenSomethingBreaks);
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
        gameState: changeParentSanity(
          setObjectState(gameState, targetIdentifier, { objectKind: "tippable", tippableStatus: "cleanedUp" }),
          gameTuning.parentSanityGainedForCleaningUp,
        ),
        wasApplied: true,
      };

    case "pickUpLooseItem":
      return { gameState: pickUpLooseItem(gameState, targetIdentifier), wasApplied: true };

    case "putLooseItemAway":
      return { gameState: putCarriedLooseItemAway(gameState), wasApplied: true };

    case "dropCarriedLooseItem":
      return { gameState: dropCarriedLooseItem(gameState), wasApplied: true };

    case "takeLooseItemFromCyrus":
      return { gameState: takeLooseItemFromCyrus(gameState), wasApplied: true };

    case "grabLooseItem":
      return { gameState: startGrabbingLooseItem(gameState, targetIdentifier), wasApplied: true };

    case "carryOffLooseItem":
      return { gameState: startCarryingLooseItem(gameState, targetIdentifier), wasApplied: true };

    case "dropLooseItemAsCyrus":
      return { gameState: dropLooseItemCyrusIsCarrying(gameState), wasApplied: true };

    case "slideInMess":
      // Held at full while he's in it; it counts down once he's out (see advanceDoItAgainCooldowns).
      return {
        gameState: startTroubleBreather(
          startDoItAgainCooldown(startSlidingInMess(gameState, targetIdentifier), slipCooldownKey(targetIdentifier)),
        ),
        wasApplied: true,
      };

    case "openDoor":
    case "closeDoor":
      return {
        gameState: setDoorOpen(gameState, targetIdentifier, requestedInteraction.action === "openDoor"),
        wasApplied: true,
      };

    case "climbOnto": {
      const objectDefinition = getInteractiveObjectDefinition(targetIdentifier);
      if (objectDefinition?.objectKind !== "climbable") {
        return { gameState, wasApplied: false };
      }
      return {
        gameState: addRecentHappening(
          {
            ...startTroubleBreather(gameState),
            playerPositions: { ...gameState.playerPositions, cyrus: objectDefinition.footprint.centre },
            cyrusStatus: {
              ...gameState.cyrusStatus,
              climbingObjectIdentifier: targetIdentifier,
              wobbleMeterFraction: 0,
              // Held at full while he's up there; it counts down once he's off (see advanceDoItAgainCooldowns).
              doItAgainCooldownMillisecondsByTarget: {
                ...startTroubleBreather(gameState).cyrusStatus.doItAgainCooldownMillisecondsByTarget,
                [climbCooldownKey(targetIdentifier)]: gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds,
              },
            },
          },
          `Cyrus climbed onto the ${targetName}!`,
        ),
        wasApplied: true,
      };
    }

    case "pickUpCyrus":
    case "rescueCyrusOffFurniture": {
      const isFreeRescue = requestedInteraction.action === "rescueCyrusOffFurniture";
      // A rescue is allowed with your hands full: whatever you were carrying hits the floor.
      const stateWithParentHandsFree = dropCarriedLooseItem(gameState);
      return {
        gameState: {
          ...stateWithParentHandsFree,
          playerPositions: { ...stateWithParentHandsFree.playerPositions, cyrus: gameState.playerPositions.parent },
          cyrusStatus: {
            ...stateWithParentHandsFree.cyrusStatus,
            isBeingCarried: true,
            climbingObjectIdentifier: null,
            slippingOnMess: null,
            wobbleMeterFraction: 0,
            // Lifting him out of the high chair or playpen (or away from the squeaky toy) frees him.
            containment: null,
          },
          parentStatus: {
            ...stateWithParentHandsFree.parentStatus,
            carryMillisecondsRemaining: gameTuning.parentMaximumCarryDurationInMilliseconds,
            isCurrentCarryAFreeRescue: isFreeRescue,
          },
        },
        wasApplied: true,
      };
    }

    case "putCyrusDown":
      return { gameState: putCyrusDownWherever(gameState), wasApplied: true };

    case "doTaskStep":
      return { gameState: completeTaskStep(gameState, Number(requestedInteraction.targetIdentifier)), wasApplied: true };

    case "escapeContainment":
      return { gameState: pressEscapeFromContainment(gameState), wasApplied: true };

    case "sootheCyrus":
    case "changeDiaper":
    case "pushDoorOpen":
      // Never reached: hold-to-fill actions were turned away above.
      return { gameState, wasApplied: false };
  }
}

function findMatchingAvailableInteraction(
  gameState: GameState,
  role: PlayerRole,
  requestedInteraction: InteractionRequest,
): AvailableInteraction | undefined {
  return getAvailableInteractions(gameState, role).find(
    (availableInteraction) =>
      availableInteraction.action === requestedInteraction.action &&
      availableInteraction.targetIdentifier === requestedInteraction.targetIdentifier,
  );
}

function getHeldInteraction(gameState: GameState, role: PlayerRole): HeldInteraction | null {
  return role === "parent" ? gameState.parentStatus.heldInteraction : gameState.cyrusStatus.heldInteraction;
}

function setHeldInteraction(gameState: GameState, role: PlayerRole, heldInteraction: HeldInteraction | null): GameState {
  return role === "parent"
    ? { ...gameState, parentStatus: { ...gameState.parentStatus, heldInteraction } }
    : { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, heldInteraction } };
}

/**
 * A player pressed and is holding the button on a hold-to-fill action: the parent's chore
 * steps, soothing and changing, or Cyrus pushing a door open.
 */
export function startHoldingInteraction(
  gameState: GameState,
  role: PlayerRole,
  requestedInteraction: InteractionRequest,
): { readonly gameState: GameState; readonly wasStarted: boolean } {
  const matchingAvailableInteraction = findMatchingAvailableInteraction(gameState, role, requestedInteraction);
  if (matchingAvailableInteraction?.holdDurationInMilliseconds == null) {
    return { gameState, wasStarted: false };
  }
  const alreadyHeld = getHeldInteraction(gameState, role);
  if (
    alreadyHeld?.action === requestedInteraction.action &&
    alreadyHeld.targetIdentifier === requestedInteraction.targetIdentifier
  ) {
    return { gameState, wasStarted: true };
  }
  return {
    gameState: setHeldInteraction(gameState, role, {
      action: requestedInteraction.action,
      targetIdentifier: requestedInteraction.targetIdentifier,
      millisecondsHeld: 0,
      millisecondsRequired: matchingAvailableInteraction.holdDurationInMilliseconds,
    }),
    wasStarted: true,
  };
}

/** A player let go of the button (progress on a hold is lost if you let go early). */
export function stopHoldingInteraction(gameState: GameState, role: PlayerRole): GameState {
  return getHeldInteraction(gameState, role) === null ? gameState : setHeldInteraction(gameState, role, null);
}

/**
 * Fills each player's held progress bar. If what they're holding for stops being possible
 * (walked away, the carry ran out, Cyrus got picked up), the hold is cancelled.
 */
export function advanceHeldInteraction(gameState: GameState, elapsedMilliseconds: number): GameState {
  let updatedState = gameState;
  for (const role of ["parent", "cyrus"] as const) {
    const heldInteraction = getHeldInteraction(updatedState, role);
    if (heldInteraction === null) {
      continue;
    }
    const stillAvailable = findMatchingAvailableInteraction(updatedState, role, {
      action: heldInteraction.action as InteractionAction,
      targetIdentifier: heldInteraction.targetIdentifier,
    });
    if (!stillAvailable) {
      updatedState = stopHoldingInteraction(updatedState, role);
      continue;
    }
    const millisecondsHeld = heldInteraction.millisecondsHeld + elapsedMilliseconds;
    updatedState =
      millisecondsHeld < heldInteraction.millisecondsRequired
        ? setHeldInteraction(updatedState, role, { ...heldInteraction, millisecondsHeld })
        : completeHeldInteraction(
            stopHoldingInteraction(updatedState, role),
            heldInteraction.action as InteractionAction,
            heldInteraction.targetIdentifier,
          );
  }
  return updatedState;
}

function completeHeldInteraction(
  gameState: GameState,
  completedAction: InteractionAction,
  targetIdentifier: string | null,
): GameState {
  switch (completedAction) {
    case "doTaskStep":
      return completeTaskStep(gameState, Number(targetIdentifier));
    case "pushDoorOpen":
      return targetIdentifier ? finishCyrusPushingDoorOpen(gameState, targetIdentifier) : gameState;
    case "sootheCyrus":
      return addRecentHappening(
        changeParentSanity(
          { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, isCrying: false } },
          gameTuning.parentSanityGainedForSoothing,
        ),
        "Shhh… Cyrus is calm again.",
      );
    case "changeDiaper":
      return addRecentHappening(
        changeParentSanity(
          {
            ...gameState,
            cyrusStatus: { ...gameState.cyrusStatus, hasDirtyDiaper: false, dirtyDiaperMillisecondsElapsed: 0 },
          },
          gameTuning.parentSanityGainedForChangingDiaper,
        ),
        "Fresh diaper!",
      );
    default:
      return gameState;
  }
}
