import {
  clampPositionToApartmentBounds,
  distanceBetweenFloorPositions,
  type FloorPosition,
  getInteractiveObjectDefinition,
  isPositionInsideFootprint,
} from "../apartment/index.ts";
import type { GameState, PlayerRole } from "./game-state.ts";
import { canRoleMoveInCurrentPhase, getMaximumMovementSpeedInMetresPerSecond } from "./round-rules.ts";

/**
 * Each phone moves its own character for responsiveness and reports where it is. The
 * referee doesn't trust those reports blindly: this decides what position to accept and
 * what moving there means (climbing down off the couch, carrying Cyrus along).
 *
 * Network jitter can bunch reports together, so we allow generous slack rather than
 * rejecting honest players on a bad Wi-Fi moment. The goal is to stop obvious nonsense
 * (teleporting across the apartment, moving while asleep), not to be an anti-cheat.
 */
const allowedSpeedToleranceMultiplier = 1.5;
const allowedJitterSlackInMetres = 0.5;
/** Stepping this far past the edge of the furniture counts as climbing down. */
const climbDownMarginInMetres = 0.1;

export interface PositionReportDecision {
  readonly acceptedPosition: FloorPosition;
  /** False when the report was clamped or ignored, so the server can send a correction. */
  readonly wasAcceptedAsReported: boolean;
}

export function decideAcceptedPositionFromReport(options: {
  readonly role: PlayerRole;
  readonly gameState: GameState;
  readonly previouslyAcceptedPosition: FloorPosition;
  readonly reportedPosition: FloorPosition;
  readonly millisecondsSincePreviousReport: number;
}): PositionReportDecision {
  const { role, gameState, previouslyAcceptedPosition, reportedPosition, millisecondsSincePreviousReport } = options;

  if (!canRoleMoveInCurrentPhase(role, gameState)) {
    return { acceptedPosition: previouslyAcceptedPosition, wasAcceptedAsReported: false };
  }

  const positionInsideWalls = clampPositionToApartmentBounds(reportedPosition);
  const maximumAllowedDistance =
    getMaximumMovementSpeedInMetresPerSecond(role, gameState) *
      (Math.max(0, millisecondsSincePreviousReport) / 1000) *
      allowedSpeedToleranceMultiplier +
    allowedJitterSlackInMetres;
  const requestedDistance = distanceBetweenFloorPositions(previouslyAcceptedPosition, positionInsideWalls);

  if (requestedDistance <= maximumAllowedDistance) {
    const wasClampedByWalls = positionInsideWalls.x !== reportedPosition.x || positionInsideWalls.z !== reportedPosition.z;
    return { acceptedPosition: positionInsideWalls, wasAcceptedAsReported: !wasClampedByWalls };
  }

  // Too far: move the player as far as is plausible in the requested direction instead.
  const fractionOfRequestedDistanceAllowed = maximumAllowedDistance / requestedDistance;
  return {
    acceptedPosition: {
      x:
        previouslyAcceptedPosition.x +
        (positionInsideWalls.x - previouslyAcceptedPosition.x) * fractionOfRequestedDistanceAllowed,
      z:
        previouslyAcceptedPosition.z +
        (positionInsideWalls.z - previouslyAcceptedPosition.z) * fractionOfRequestedDistanceAllowed,
    },
    wasAcceptedAsReported: false,
  };
}

/**
 * Applies a phone's position report to the game state: decides the accepted position,
 * then applies what moving there means.
 */
export function applyReportedPosition(
  gameState: GameState,
  options: {
    readonly role: PlayerRole;
    readonly reportedPosition: FloorPosition;
    readonly millisecondsSincePreviousReport: number;
  },
): { readonly gameState: GameState; readonly wasAcceptedAsReported: boolean } {
  const { role } = options;
  const decision = decideAcceptedPositionFromReport({
    role,
    gameState,
    previouslyAcceptedPosition: gameState.playerPositions[role],
    reportedPosition: options.reportedPosition,
    millisecondsSincePreviousReport: options.millisecondsSincePreviousReport,
  });

  let updatedState: GameState = {
    ...gameState,
    playerPositions: { ...gameState.playerPositions, [role]: decision.acceptedPosition },
  };

  // The parent carries Cyrus with them wherever they walk.
  if (role === "parent" && updatedState.cyrusStatus.isBeingCarried) {
    updatedState = { ...updatedState, playerPositions: { ...updatedState.playerPositions, cyrus: decision.acceptedPosition } };
  }

  // Cyrus walking off the edge of the furniture he's on is a safe climb down; the wobble meter resets.
  const climbedObjectIdentifier = updatedState.cyrusStatus.climbingObjectIdentifier;
  if (role === "cyrus" && climbedObjectIdentifier) {
    const climbedObject = getInteractiveObjectDefinition(climbedObjectIdentifier);
    if (
      climbedObject &&
      "footprint" in climbedObject &&
      !isPositionInsideFootprint(decision.acceptedPosition, climbedObject.footprint, climbDownMarginInMetres)
    ) {
      updatedState = {
        ...updatedState,
        cyrusStatus: { ...updatedState.cyrusStatus, climbingObjectIdentifier: null, wobbleMeterFraction: 0 },
      };
    }
  }

  return { gameState: updatedState, wasAcceptedAsReported: decision.wasAcceptedAsReported };
}
