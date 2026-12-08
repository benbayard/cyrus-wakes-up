import {
  distanceFromPositionToFootprint,
  doorDefinitions,
  type FloorFootprint,
  type FloorPosition,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  interiorWallFootprints,
  isPositionInsideFootprint,
} from "../apartment/index.ts";
import { addRecentHappening, type GameState, type PlayerRole } from "./game-state.ts";
import { gameTuning } from "./tuning.ts";

/**
 * Doors between rooms, and the rule that stops Cyrus doing the same risky thing over and over
 * (climbing the same couch, sliding in the same dishes).
 *
 * Doors: the parent opens or shuts one with a single press, even with their hands full
 * (an elbow works). Cyrus can't reach the handle, so he has to hold his button and push
 * a shut door until its progress bar fills, and he can't shut doors at all. Shut doors
 * block everyone (see getBlockingFootprints).
 */

/** Doors that are shut right now. */
export function listClosedDoorIdentifiers(gameState: GameState): ReadonlySet<string> {
  const closedDoorIdentifiers = new Set<string>();
  for (const [objectIdentifier, objectState] of Object.entries(gameState.objectStates)) {
    if (objectState.objectKind === "door" && !objectState.isOpen) {
      closedDoorIdentifiers.add(objectIdentifier);
    }
  }
  return closedDoorIdentifiers;
}

/** Walls, shut doors and furniture: everything nobody can walk through right now. */
export function getBlockingFootprintsInGameState(
  gameState: GameState,
  options: { readonly exceptClimbableIdentifier: string | null } = { exceptClimbableIdentifier: null },
): FloorFootprint[] {
  return getBlockingFootprints({
    exceptClimbableIdentifier: options.exceptClimbableIdentifier,
    closedDoorIdentifiers: listClosedDoorIdentifiers(gameState),
  });
}

// ── Reaching across walls ────────────────────────────────────────────────────

/** The spot on a footprint's edge nearest to `position` (or the position itself if it's inside). */
function closestPointOnFootprint(position: FloorPosition, footprint: FloorFootprint): FloorPosition {
  const { centre, widthAlongX, depthAlongZ } = footprint;
  return {
    x: Math.min(centre.x + widthAlongX / 2, Math.max(centre.x - widthAlongX / 2, position.x)),
    z: Math.min(centre.z + depthAlongZ / 2, Math.max(centre.z - depthAlongZ / 2, position.z)),
  };
}

/** Walls are 10 cm thick, so checking every 4 cm along the way can't miss one. */
const reachCheckStepInMetres = 0.04;

/**
 * Whether a straight reach from `fromPosition` to a target (a spot, or the nearest edge of a
 * footprint) gets there without going through a wall or a shut door. Being within reach
 * isn't enough on its own: nobody picks up a crayon through the nursery wall. The door
 * you're working (opening, shutting, pushing) is let through, since it's what you're reaching for.
 */
export function canReachWithoutGoingThroughWalls(
  gameState: GameState,
  fromPosition: FloorPosition,
  target: FloorPosition | FloorFootprint,
  options: { readonly exceptDoorIdentifier?: string } = {},
): boolean {
  const targetPoint = "centre" in target ? closestPointOnFootprint(fromPosition, target) : target;
  const closedDoorIdentifiers = listClosedDoorIdentifiers(gameState);
  const footprintsInTheWay = [
    ...interiorWallFootprints,
    ...doorDefinitions
      .filter(
        (door) => closedDoorIdentifiers.has(door.objectIdentifier) && door.objectIdentifier !== options.exceptDoorIdentifier,
      )
      .map((door) => door.footprint),
  ];
  const reachLength = Math.hypot(targetPoint.x - fromPosition.x, targetPoint.z - fromPosition.z);
  const stepCount = Math.max(1, Math.ceil(reachLength / reachCheckStepInMetres));
  for (let stepIndex = 0; stepIndex <= stepCount; stepIndex += 1) {
    const fraction = stepIndex / stepCount;
    const pointAlongTheReach = {
      x: fromPosition.x + (targetPoint.x - fromPosition.x) * fraction,
      z: fromPosition.z + (targetPoint.z - fromPosition.z) * fraction,
    };
    if (footprintsInTheWay.some((footprint) => isPositionInsideFootprint(pointAlongTheReach, footprint))) {
      return false;
    }
  }
  return true;
}

/** A door can't swing shut on someone standing in the doorway (it'd shove them through the wall). */
const doorwayKeepClearMarginInMetres = 0.3;

function isSomeoneStandingInTheDoorway(gameState: GameState, doorwayFootprint: FloorFootprint): boolean {
  return Object.values(gameState.playerPositions).some((playerPosition) =>
    isPositionInsideFootprint(playerPosition, doorwayFootprint, doorwayKeepClearMarginInMetres),
  );
}

export type DoorAction = "openDoor" | "closeDoor" | "pushDoorOpen";

export interface DoorInteractionCandidate {
  readonly action: DoorAction;
  readonly targetIdentifier: string;
  readonly buttonLabel: string;
  readonly distanceInMetres: number;
  /** Cyrus's push is a hold-to-fill action; the parent's open and shut are instant. */
  readonly holdDurationInMilliseconds?: number;
}

/** What `role` could do with the doors within reach of where they stand. */
export function findDoorInteractions(gameState: GameState, role: PlayerRole): DoorInteractionCandidate[] {
  const playerPosition = gameState.playerPositions[role];
  return doorDefinitions.flatMap((door): DoorInteractionCandidate[] => {
    const doorState = gameState.objectStates[door.objectIdentifier];
    const distanceInMetres = distanceFromPositionToFootprint(playerPosition, door.footprint);
    if (doorState?.objectKind !== "door" || distanceInMetres > gameTuning.interactionReachInMetres) {
      return [];
    }
    const doorName = door.displayName;
    if (role === "parent") {
      if (doorState.isOpen) {
        return isSomeoneStandingInTheDoorway(gameState, door.footprint)
          ? []
          : [
              {
                action: "closeDoor",
                targetIdentifier: door.objectIdentifier,
                buttonLabel: `Shut the ${doorName}`,
                distanceInMetres,
              },
            ];
      }
      return [
        { action: "openDoor", targetIdentifier: door.objectIdentifier, buttonLabel: `Open the ${doorName}`, distanceInMetres },
      ];
    }
    if (doorState.isOpen) {
      return [];
    }
    return [
      {
        action: "pushDoorOpen",
        targetIdentifier: door.objectIdentifier,
        buttonLabel: "Push the door open",
        distanceInMetres,
        holdDurationInMilliseconds: gameTuning.cyrusPushDoorOpenHoldDurationInMilliseconds,
      },
    ];
  });
}

function getDoorName(doorIdentifier: string): string {
  return getInteractiveObjectDefinition(doorIdentifier)?.displayName ?? "door";
}

/** Opens or shuts a door: the parent's one-press actions, or the end of Cyrus's push. */
export function setDoorOpen(gameState: GameState, doorIdentifier: string, isOpen: boolean): GameState {
  if (gameState.objectStates[doorIdentifier]?.objectKind !== "door") {
    return gameState;
  }
  return { ...gameState, objectStates: { ...gameState.objectStates, [doorIdentifier]: { objectKind: "door", isOpen } } };
}

/** Cyrus held his push long enough: the door gives. */
export function finishCyrusPushingDoorOpen(gameState: GameState, doorIdentifier: string): GameState {
  return addRecentHappening(
    setDoorOpen(gameState, doorIdentifier, true),
    `Cyrus pushed the ${getDoorName(doorIdentifier)} open!`,
  );
}

// ── Doing the same risky thing again ───────────────────────────────────────

/** The cooldown key for climbing a piece of furniture. */
export function climbCooldownKey(climbableIdentifier: string): string {
  return `climb:${climbableIdentifier}`;
}

/** The cooldown key for sliding about in a mess (see mess-hazards.ts for mess keys). */
export function slipCooldownKey(messKey: string): string {
  return `slip:${messKey}`;
}

/**
 * The cooldown key for hurting himself with a toy he's picked up to make a mess with: no
 * putting it in his mouth or sliding in it until a while after he's dropped it.
 */
export function freshlyCarriedItemCooldownKey(looseItemIdentifier: string): string {
  return `freshlyCarried:${looseItemIdentifier}`;
}

/** The cooldown key for the breather after any trouble (see cyrusTroubleBreatherInMilliseconds). */
const troubleBreatherCooldownKey = "troubleBreather";

/** Whether Cyrus is in some trouble right now: up on furniture, sliding in a mess, or grabbing or chewing something. */
function isCyrusInTroubleRightNow(gameState: GameState): boolean {
  const { cyrusStatus } = gameState;
  const itemStage = cyrusStatus.itemInCyrusHands?.stage;
  return (
    cyrusStatus.climbingObjectIdentifier !== null ||
    cyrusStatus.slippingOnMess !== null ||
    itemStage === "grabbing" ||
    itemStage === "chewing"
  );
}

/**
 * Whether Cyrus can start new trouble (climb, slide in a mess, put something in his mouth):
 * not while he's already in some, nor for a breather after it ends.
 */
export function canCyrusGetIntoTroubleNow(gameState: GameState): boolean {
  return !isCyrusInTroubleRightNow(gameState) && getDoItAgainCooldownRemaining(gameState, troubleBreatherCooldownKey) <= 0;
}

/**
 * Starts the breather the moment trouble begins (it's then held at full for as long as the
 * trouble lasts, and counts down once it's over; see advanceDoItAgainCooldowns).
 */
export function startTroubleBreather(gameState: GameState): GameState {
  return startDoItAgainCooldown(gameState, troubleBreatherCooldownKey, gameTuning.cyrusTroubleBreatherInMilliseconds);
}

/** Whether Cyrus can hurt himself with this item yet (it isn't one he's only just been carrying about). */
export function canCyrusHurtHimselfWithItemYet(gameState: GameState, looseItemIdentifier: string): boolean {
  return getDoItAgainCooldownRemaining(gameState, freshlyCarriedItemCooldownKey(looseItemIdentifier)) <= 0;
}

export function getDoItAgainCooldownRemaining(gameState: GameState, cooldownKey: string): number {
  return gameState.cyrusStatus.doItAgainCooldownMillisecondsByTarget[cooldownKey] ?? 0;
}

/** Starts (or restarts) the cooldown for something he's doing right now. */
export function startDoItAgainCooldown(
  gameState: GameState,
  cooldownKey: string,
  cooldownInMilliseconds: number = gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds,
): GameState {
  return {
    ...gameState,
    cyrusStatus: {
      ...gameState.cyrusStatus,
      doItAgainCooldownMillisecondsByTarget: {
        ...gameState.cyrusStatus.doItAgainCooldownMillisecondsByTarget,
        [cooldownKey]: cooldownInMilliseconds,
      },
    },
  };
}

/**
 * Counts down every do-it-again cooldown. Whatever he's on, in or carrying right now (the
 * furniture he's standing on, the mess he's sliding in, the toy in his hands) is held at the
 * full cooldown, so the countdown really starts when he's off it or has let go of it.
 */
export function advanceDoItAgainCooldowns(gameState: GameState, elapsedMilliseconds: number): GameState {
  const { cyrusStatus } = gameState;
  const updatedCooldowns: Record<string, number> = {};
  for (const [cooldownKey, millisecondsRemaining] of Object.entries(cyrusStatus.doItAgainCooldownMillisecondsByTarget)) {
    const millisecondsLeft = millisecondsRemaining - elapsedMilliseconds;
    if (millisecondsLeft > 0) {
      updatedCooldowns[cooldownKey] = millisecondsLeft;
    }
  }
  const fullCooldown = gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds;
  if (cyrusStatus.climbingObjectIdentifier !== null) {
    updatedCooldowns[climbCooldownKey(cyrusStatus.climbingObjectIdentifier)] = fullCooldown;
  }
  if (cyrusStatus.slippingOnMess !== null) {
    updatedCooldowns[slipCooldownKey(cyrusStatus.slippingOnMess.messKey)] = fullCooldown;
  }
  // Any trouble at all: the breather before the next one starts once this one's over.
  if (isCyrusInTroubleRightNow(gameState)) {
    updatedCooldowns[troubleBreatherCooldownKey] = gameTuning.cyrusTroubleBreatherInMilliseconds;
  }
  // A toy he's carrying about stays harmless until a while after he drops it.
  if (cyrusStatus.itemInCyrusHands?.stage === "carrying") {
    updatedCooldowns[freshlyCarriedItemCooldownKey(cyrusStatus.itemInCyrusHands.looseItemIdentifier)] =
      gameTuning.cyrusFreshlyCarriedItemIsHarmlessForMilliseconds;
  }
  const hadNoCooldownsBefore = Object.keys(cyrusStatus.doItAgainCooldownMillisecondsByTarget).length === 0;
  if (hadNoCooldownsBefore && Object.keys(updatedCooldowns).length === 0) {
    // Nothing to count down: keep the same object so nothing downstream sees a change.
    return gameState;
  }
  return { ...gameState, cyrusStatus: { ...cyrusStatus, doItAgainCooldownMillisecondsByTarget: updatedCooldowns } };
}
