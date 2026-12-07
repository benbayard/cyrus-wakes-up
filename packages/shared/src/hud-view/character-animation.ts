import { type FloorPosition, getInteractiveObjectDefinition, getLooseItemDefinition } from "../apartment/index.ts";
import { type GameState, getNextStepOfTicket, type LooseItemState, type PlayerRole } from "../game-rules/index.ts";

/**
 * What each character's body should be doing, worked out from the game state, so the 3D
 * models can animate it. Two kinds:
 *  - held activities: a looping pose for as long as it lasts (chopping while the parent
 *    holds the button at the cutting board, rocking while soothing)
 *  - quick actions: a half-second move played once (crouching to pick something up,
 *    Cyrus yanking the vase down), spotted by comparing one snapshot with the next, the
 *    same way sound cues are, so both phones play them
 *
 * Both say where the character should face, so the parent turns to the station they're
 * working at instead of chopping with their back to it.
 */

export type ParentHeldActivity =
  | "chopping"
  | "rinsing"
  | "loading"
  | "stirring"
  | "warming"
  | "tying"
  | "talking"
  | "grabbing"
  | "soothing"
  | "changing";

export type CyrusHeldActivity = "chewing" | "grabbing" | "struggling" | "slipping";

export interface HeldActivityView<Activity extends string> {
  readonly activity: Activity;
  /** Where to turn towards while doing it, if anywhere in particular. */
  readonly facePosition: FloorPosition | null;
}

function getObjectCentre(objectIdentifier: string): FloorPosition | null {
  const objectDefinition = getInteractiveObjectDefinition(objectIdentifier);
  if (!objectDefinition) {
    return null;
  }
  return "footprint" in objectDefinition ? objectDefinition.footprint.centre : objectDefinition.position;
}

/** The parent's looping pose while they hold the button, if any. */
export function describeParentHeldActivity(gameState: GameState): HeldActivityView<ParentHeldActivity> | null {
  const heldInteraction = gameState.parentStatus.heldInteraction;
  if (!heldInteraction) {
    return null;
  }
  switch (heldInteraction.action) {
    case "sootheCyrus":
      return {
        activity: "soothing",
        facePosition: gameState.cyrusStatus.isBeingCarried ? null : gameState.playerPositions.cyrus,
      };
    case "changeDiaper":
      return { activity: "changing", facePosition: getObjectCentre("nurseryChangingTable") };
    case "doTaskStep": {
      const ticket = gameState.taskTickets.find(
        (candidateTicket) => String(candidateTicket.ticketNumber) === heldInteraction.targetIdentifier,
      );
      const nextStep = ticket ? getNextStepOfTicket(ticket) : undefined;
      if (!nextStep) {
        return null;
      }
      return { activity: nextStep.activityAnimation, facePosition: getObjectCentre(nextStep.stationIdentifier) };
    }
    default:
      return null;
  }
}

/** Cyrus's looping pose: busy with something in his mouth, or fighting his way out of the high chair. */
export function describeCyrusHeldActivity(gameState: GameState): HeldActivityView<CyrusHeldActivity> | null {
  const { itemInCyrusHands, containment } = gameState.cyrusStatus;
  if (containment) {
    return { activity: "struggling", facePosition: null };
  }
  if (gameState.cyrusStatus.slippingOnMess) {
    return { activity: "slipping", facePosition: null };
  }
  if (itemInCyrusHands?.stage === "chewing") {
    return { activity: "chewing", facePosition: null };
  }
  if (itemInCyrusHands?.stage === "grabbing") {
    return { activity: "grabbing", facePosition: null };
  }
  return null;
}

export type ParentQuickAction =
  /** Crouch, reach down, stand up: picking up a loose item or something knocked over. */
  | "crouchAndPickUp"
  /** Bend and lift: scooping Cyrus up. */
  | "liftCyrus"
  /** Bend and set down: putting Cyrus down. */
  | "setCyrusDown"
  /** Lean in and place: putting a loose item away at its home. */
  | "putAway"
  /** A quick grab towards Cyrus: taking something off him. */
  | "snatch"
  /** A flick of the hands: dropping what you carry. */
  | "drop"
  /** A push forwards: closing a drawer or door. */
  | "push"
  /** Toss: using a power-up from a slot. */
  | "usePowerUp";

export type CyrusQuickAction =
  /** Reach out and snatch something (to eat or to carry off). */
  | "reach"
  /** Lean back and pull: opening a drawer or cabinet. */
  | "pullOpen"
  /** Arms up, then yank down: pulling the vase off its shelf. */
  | "yankDown"
  /** Fling: dropping what he was carrying. */
  | "fling"
  /** A hop up: climbing onto furniture. */
  | "climbUp";

export type CharacterQuickActionCue =
  | { readonly role: "parent"; readonly action: ParentQuickAction; readonly facePosition: FloorPosition | null }
  | { readonly role: "cyrus"; readonly action: CyrusQuickAction; readonly facePosition: FloorPosition | null };

function findLooseItem(gameState: GameState, looseItemIdentifier: string): LooseItemState | undefined {
  return gameState.looseItems.find((looseItem) => looseItem.looseItemIdentifier === looseItemIdentifier);
}

function countPowerUpsHeld(gameState: GameState): number {
  return gameState.parentStatus.powerUpSlots.reduce((total, powerUpSlot) => total + (powerUpSlot?.quantity ?? 0), 0);
}

/**
 * The quick moves that happened between two snapshots. At most one per character (the most
 * telling one), because two half-second moves at once would just look like a twitch.
 */
export function detectCharacterQuickActions(previousGameState: GameState, nextGameState: GameState): CharacterQuickActionCue[] {
  const parentCue = detectParentQuickAction(previousGameState, nextGameState);
  const cyrusCue = detectCyrusQuickAction(previousGameState, nextGameState);
  return [...(parentCue ? [parentCue] : []), ...(cyrusCue ? [cyrusCue] : [])];
}

function detectParentQuickAction(previousGameState: GameState, nextGameState: GameState): CharacterQuickActionCue | null {
  const previousParent = previousGameState.parentStatus;
  const nextParent = nextGameState.parentStatus;
  const previousCyrus = previousGameState.cyrusStatus;
  const nextCyrus = nextGameState.cyrusStatus;

  // Cyrus going up into (or down out of) the parent's arms.
  if (!previousCyrus.isBeingCarried && nextCyrus.isBeingCarried) {
    return { role: "parent", action: "liftCyrus", facePosition: previousGameState.playerPositions.cyrus };
  }
  if (previousCyrus.isBeingCarried && !nextCyrus.isBeingCarried) {
    return { role: "parent", action: "setCyrusDown", facePosition: null };
  }

  // Something new in the parent's hands: off the floor, or off Cyrus.
  if (
    nextParent.carriedLooseItemIdentifier !== null &&
    nextParent.carriedLooseItemIdentifier !== previousParent.carriedLooseItemIdentifier
  ) {
    const whereItWas = findLooseItem(previousGameState, nextParent.carriedLooseItemIdentifier)?.whereabouts;
    if (whereItWas?.kind === "inCyrusHands") {
      return { role: "parent", action: "snatch", facePosition: previousGameState.playerPositions.cyrus };
    }
    return {
      role: "parent",
      action: "crouchAndPickUp",
      facePosition: whereItWas?.kind === "onFloor" ? whereItWas.position : null,
    };
  }

  // Hands emptied: put away at home, or dropped.
  if (previousParent.carriedLooseItemIdentifier !== null && nextParent.carriedLooseItemIdentifier === null) {
    const whereItIsNow = findLooseItem(nextGameState, previousParent.carriedLooseItemIdentifier)?.whereabouts;
    if (whereItIsNow?.kind === "putAway") {
      const homeIdentifier = getLooseItemDefinition(previousParent.carriedLooseItemIdentifier)?.homeIdentifier;
      return { role: "parent", action: "putAway", facePosition: homeIdentifier ? getObjectCentre(homeIdentifier) : null };
    }
    return { role: "parent", action: "drop", facePosition: null };
  }

  for (const [objectIdentifier, nextObjectState] of Object.entries(nextGameState.objectStates)) {
    const previousObjectState = previousGameState.objectStates[objectIdentifier];
    // A knocked-over thing cleaned up.
    if (
      previousObjectState?.objectKind === "tippable" &&
      previousObjectState.tippableStatus === "onFloor" &&
      nextObjectState.objectKind === "tippable" &&
      nextObjectState.tippableStatus === "cleanedUp"
    ) {
      return { role: "parent", action: "crouchAndPickUp", facePosition: getObjectCentre(objectIdentifier) };
    }
    // A door swung open or shut by the parent. (Cyrus only ever opens doors, and only on his
    // last push, when he had one push left; any other opening was the parent.)
    if (previousObjectState?.objectKind === "door" && nextObjectState.objectKind === "door") {
      const wasShutByParent = previousObjectState.isOpen && !nextObjectState.isOpen;
      const wasOpenedByParent =
        !previousObjectState.isOpen && nextObjectState.isOpen && previousObjectState.cyrusPushesRemaining > 1;
      if (wasShutByParent || wasOpenedByParent) {
        return { role: "parent", action: "push", facePosition: getObjectCentre(objectIdentifier) };
      }
    }
    // A drawer or cabinet pushed shut (only the parent closes things).
    if (
      previousObjectState?.objectKind === "openable" &&
      previousObjectState.isOpen &&
      nextObjectState.objectKind === "openable" &&
      !nextObjectState.isOpen
    ) {
      return { role: "parent", action: "push", facePosition: getObjectCentre(objectIdentifier) };
    }
  }

  if (countPowerUpsHeld(nextGameState) < countPowerUpsHeld(previousGameState)) {
    return { role: "parent", action: "usePowerUp", facePosition: null };
  }
  return null;
}

function detectCyrusQuickAction(previousGameState: GameState, nextGameState: GameState): CharacterQuickActionCue | null {
  const previousHands = previousGameState.cyrusStatus.itemInCyrusHands;
  const nextHands = nextGameState.cyrusStatus.itemInCyrusHands;

  if (previousHands === null && nextHands !== null) {
    const whereItWas = findLooseItem(previousGameState, nextHands.looseItemIdentifier)?.whereabouts;
    const homeIdentifier = getLooseItemDefinition(nextHands.looseItemIdentifier)?.homeIdentifier;
    return {
      role: "cyrus",
      action: "reach",
      facePosition:
        whereItWas?.kind === "onFloor" ? whereItWas.position : homeIdentifier ? getObjectCentre(homeIdentifier) : null,
    };
  }
  // Let go of something he was carrying (not taken off him: then the parent's snatch tells the story).
  if (previousHands?.stage === "carrying" && nextHands === null) {
    const whereItIsNow = findLooseItem(nextGameState, previousHands.looseItemIdentifier)?.whereabouts;
    if (whereItIsNow?.kind === "onFloor") {
      return { role: "cyrus", action: "fling", facePosition: null };
    }
  }

  if (
    previousGameState.cyrusStatus.climbingObjectIdentifier === null &&
    nextGameState.cyrusStatus.climbingObjectIdentifier !== null
  ) {
    return { role: "cyrus", action: "climbUp", facePosition: null };
  }

  for (const [objectIdentifier, nextObjectState] of Object.entries(nextGameState.objectStates)) {
    const previousObjectState = previousGameState.objectStates[objectIdentifier];
    if (
      previousObjectState?.objectKind === "openable" &&
      !previousObjectState.isOpen &&
      nextObjectState.objectKind === "openable" &&
      nextObjectState.isOpen
    ) {
      return { role: "cyrus", action: "pullOpen", facePosition: getObjectCentre(objectIdentifier) };
    }
    if (
      previousObjectState?.objectKind === "tippable" &&
      previousObjectState.tippableStatus === "onSurface" &&
      nextObjectState.objectKind === "tippable" &&
      nextObjectState.tippableStatus === "onFloor"
    ) {
      return { role: "cyrus", action: "yankDown", facePosition: getObjectCentre(objectIdentifier) };
    }
    // Another shove at a shut door: one push used up, or the last one that swung it open.
    if (previousObjectState?.objectKind === "door" && nextObjectState.objectKind === "door") {
      const wasPushedAgain =
        !nextObjectState.isOpen && nextObjectState.cyrusPushesRemaining < previousObjectState.cyrusPushesRemaining;
      const wasPushedOpen =
        !previousObjectState.isOpen && nextObjectState.isOpen && previousObjectState.cyrusPushesRemaining === 1;
      if (wasPushedAgain || wasPushedOpen) {
        return { role: "cyrus", action: "reach", facePosition: getObjectCentre(objectIdentifier) };
      }
    }
  }
  return null;
}

/** For held activities: which character a pose belongs to (handy for the client's loops). */
export function describeHeldActivity(
  gameState: GameState,
  role: PlayerRole,
): HeldActivityView<ParentHeldActivity> | HeldActivityView<CyrusHeldActivity> | null {
  return role === "parent" ? describeParentHeldActivity(gameState) : describeCyrusHeldActivity(gameState);
}
