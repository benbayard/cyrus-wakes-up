import type { FloorPosition } from "@cyrus/shared/apartment";
import {
  apartmentOuterBounds,
  type FloorFootprint,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  isPositionInsideFootprint,
  planWalkingRoute,
} from "@cyrus/shared/apartment";
import {
  type AvailableInteraction,
  canReachWithoutGoingThroughWalls,
  type GameState,
  getBlockingFootprintsInGameState,
  getNextStepOfTicket,
} from "@cyrus/shared/game-rules";
import { getInteractionsAvailableToThisPhone, pressContextButtonForRole } from "./hud/this-phone-state.ts";
import { movementInput } from "./input/movement-input.ts";
import {
  sendInteractionRequest,
  sendStartHoldingInteraction,
  sendStopHoldingInteraction,
} from "./network/game-room-connection.ts";
import { type ClientScreen, liveMovementState, useGameClientStore } from "./state/game-client-store.ts";

/**
 * A tiny remote control for end-to-end tests, so Playwright can steer a player and read
 * game state directly instead of tapping pixels on a 3D canvas.
 *
 * It is only installed when the Worker says it's running locally or as a pull-request
 * preview (see /api/health), never in production.
 */
export interface CyrusTestDriver {
  getScreenName(): ClientScreen["screenName"];
  getGameState(): GameState | null;
  getLocalPlayerPosition(): FloorPosition;
  getRemotePlayerPosition(): FloorPosition | null;
  /** What the context button could do right now, best first (what a player would see). */
  getAvailableInteractions(): AvailableInteraction[];
  /** Press the context button for its current best interaction. Returns that interaction, or null if none. */
  pressContextButton(): AvailableInteraction | null;
  /**
   * For the oldest open task ticket: which step is next and a spot on open floor in front
   * of that step's station to walk to (null when there's no ticket).
   */
  getOldestTicketNextStep(): { ticketNumber: number; completedStepCount: number; standingSpot: FloorPosition } | null;
  /** A spot on open floor beside the home of whatever the parent is carrying (null when their hands are empty). */
  getCarriedItemHomeStandingSpot(): FloorPosition | null;
  /**
   * Steers this phone's player to a spot with the virtual stick, running inside the page so it
   * reacts every 30 ms instead of waiting on a test-runner round trip. It goes room to room
   * through the doorways, opening any shut door on the way (one press for the parent; for
   * Cyrus, holding the button and pushing until it gives). Resolves true when it got within `closeEnoughInMetres`, false
   * if it gave up after `timeoutInMilliseconds`.
   */
  walkTo(destination: FloorPosition, closeEnoughInMetres: number, timeoutInMilliseconds: number): Promise<boolean>;
  /** Hold the virtual stick at (x, y) in -1…1 until `releaseStick` is called. */
  holdStick(stickX: number, stickY: number): void;
  releaseStick(): void;
}

declare global {
  interface Window {
    __cyrusTestDriver?: CyrusTestDriver;
  }
}

export async function installTestDriverOutsideProduction(): Promise<void> {
  let deploymentEnvironment = "production";
  try {
    const healthResponse = await fetch("/api/health");
    deploymentEnvironment =
      ((await healthResponse.json()) as { deploymentEnvironment?: string }).deploymentEnvironment ?? "production";
  } catch {
    // If the health check fails we stay safe and don't install the driver.
  }
  const isLocalDevelopment = import.meta.env.DEV;
  if (deploymentEnvironment === "production" && !isLocalDevelopment) {
    return;
  }

  window.__cyrusTestDriver = {
    getScreenName: () => useGameClientStore.getState().screen.screenName,
    getGameState: () => useGameClientStore.getState().latestGameState,
    getLocalPlayerPosition: () => liveMovementState.localPlayerPosition,
    getRemotePlayerPosition: () => liveMovementState.remotePlayerPositionSamples.at(-1)?.position ?? null,
    getAvailableInteractions: () => getMyAvailableInteractions(),
    pressContextButton: () => {
      const screen = useGameClientStore.getState().screen;
      return screen.screenName === "inGame" ? pressContextButtonForRole(screen.myRole) : null;
    },
    getOldestTicketNextStep: () => {
      const oldestTicket = useGameClientStore.getState().latestGameState?.taskTickets[0];
      const nextStep = oldestTicket ? getNextStepOfTicket(oldestTicket) : undefined;
      const station = nextStep ? getInteractiveObjectDefinition(nextStep.stationIdentifier) : undefined;
      if (!oldestTicket || station?.objectKind !== "station") {
        return null;
      }
      const standingSpot = findStandingSpotBeside(station.footprint);
      return standingSpot
        ? { ticketNumber: oldestTicket.ticketNumber, completedStepCount: oldestTicket.completedStepCount, standingSpot }
        : null;
    },
    getCarriedItemHomeStandingSpot: () => {
      const carriedLooseItemIdentifier =
        useGameClientStore.getState().latestGameState?.parentStatus.carriedLooseItemIdentifier ?? null;
      const homeIdentifier = carriedLooseItemIdentifier
        ? getLooseItemDefinition(carriedLooseItemIdentifier)?.homeIdentifier
        : undefined;
      const homeObject = homeIdentifier ? getInteractiveObjectDefinition(homeIdentifier) : undefined;
      if (!homeObject || !("footprint" in homeObject)) {
        return null;
      }
      return findStandingSpotBeside(homeObject.footprint);
    },
    walkTo: (destination, closeEnoughInMetres, timeoutInMilliseconds) =>
      new Promise<boolean>((resolveWalk) => {
        const giveUpAtMilliseconds = performance.now() + timeoutInMilliseconds;
        // Room to room through the doorways; the last waypoint is the destination itself.
        const route = planWalkingRoute(liveMovementState.localPlayerPosition, destination);
        let waypointIndex = 0;
        let lastDoorPressAtMilliseconds = 0;
        // Simple obstacle handling: if we've barely moved over the last several frames, slide
        // sideways for a few frames (alternating sides) to get around the couch or table, then
        // head for the target again. Counted in drawn frames, not seconds: on a slow machine
        // (the GPU-less test runner draws a frame or two a second) a time-based check would
        // think every step was stuck and sidestep the player into a random walk.
        let framesSeenSinceProgressCheck = 0;
        let lastSeenPositionObject = liveMovementState.localPlayerPosition;
        let remainingDistanceAtProgressCheck = Number.POSITIVE_INFINITY;
        let sidestepFramesLeft = 0;
        let sidestepDirection = 1;
        const framesBetweenProgressChecks = 8;
        const sidestepLengthInFrames = 6;
        let isHoldingAPush = false;
        const finishWalk = (hasArrived: boolean) => {
          clearInterval(steeringTimer);
          movementInput.testDriverVector = null;
          if (isHoldingAPush) {
            sendStopHoldingInteraction();
          }
          resolveWalk(hasArrived);
        };
        const steeringTimer = setInterval(() => {
          const nowInMilliseconds = performance.now();
          const currentWaypoint = route[waypointIndex];
          if (!currentWaypoint || nowInMilliseconds > giveUpAtMilliseconds) {
            finishWalk(false);
            return;
          }
          const isLastWaypoint = waypointIndex === route.length - 1;
          const currentPosition = liveMovementState.localPlayerPosition;
          const offsetAlongX = currentWaypoint.position.x - currentPosition.x;
          const offsetAlongZ = currentWaypoint.position.z - currentPosition.z;
          const remainingDistance = Math.hypot(offsetAlongX, offsetAlongZ);
          // Waypoints in doorways only need to be passed near, not hit exactly: on a slow phone
          // (or the GPU-less test machine) each frame can move the player 0.5 m, and a tight
          // target there just makes it overshoot back and forth.
          if (remainingDistance <= (isLastWaypoint ? closeEnoughInMetres : 0.45)) {
            if (isLastWaypoint) {
              finishWalk(true);
              return;
            }
            waypointIndex += 1;
            if (isHoldingAPush) {
              isHoldingAPush = false;
              sendStopHoldingInteraction();
            }
            framesSeenSinceProgressCheck = 0;
            remainingDistanceAtProgressCheck = Number.POSITIVE_INFINITY;
            return;
          }

          // A shut door on this leg: stand still and open it first. The parent presses (again every
          // so often, in case a press got lost); Cyrus holds his push until the door gives.
          const doorIdentifier = currentWaypoint.throughDoorIdentifier;
          const doorState = doorIdentifier
            ? useGameClientStore.getState().latestGameState?.objectStates[doorIdentifier]
            : undefined;
          if (doorIdentifier && doorState?.objectKind === "door" && !doorState.isOpen) {
            movementInput.testDriverVector = null;
            const screen = useGameClientStore.getState().screen;
            if (screen.screenName === "inGame" && nowInMilliseconds - lastDoorPressAtMilliseconds > 600) {
              lastDoorPressAtMilliseconds = nowInMilliseconds;
              if (screen.myRole === "parent") {
                sendInteractionRequest({ action: "openDoor", targetIdentifier: doorIdentifier });
              } else if (useGameClientStore.getState().latestGameState?.cyrusStatus.heldInteraction == null) {
                isHoldingAPush = true;
                sendStartHoldingInteraction({ action: "pushDoorOpen", targetIdentifier: doorIdentifier });
              }
            }
            framesSeenSinceProgressCheck = 0;
            remainingDistanceAtProgressCheck = remainingDistance;
            return;
          }

          // The movement code swaps in a new position object every frame it moves the player
          // (even when a wall pushes them straight back), so a new object means a frame was drawn.
          if (liveMovementState.localPlayerPosition !== lastSeenPositionObject) {
            lastSeenPositionObject = liveMovementState.localPlayerPosition;
            framesSeenSinceProgressCheck += 1;
            sidestepFramesLeft = Math.max(0, sidestepFramesLeft - 1);
          }
          if (framesSeenSinceProgressCheck >= framesBetweenProgressChecks) {
            if (sidestepFramesLeft === 0 && remainingDistanceAtProgressCheck - remainingDistance < 0.1) {
              sidestepFramesLeft = sidestepLengthInFrames;
              sidestepDirection = -sidestepDirection;
            }
            framesSeenSinceProgressCheck = 0;
            remainingDistanceAtProgressCheck = remainingDistance;
          }
          const towardsTarget = { x: offsetAlongX / remainingDistance, z: offsetAlongZ / remainingDistance };
          const steeringDirection =
            sidestepFramesLeft > 0
              ? { x: -towardsTarget.z * sidestepDirection, z: towardsTarget.x * sidestepDirection }
              : towardsTarget;
          // Ease off near the target so it doesn't overshoot; stick "up" walks towards -z.
          const stickStrength = Math.min(1, Math.max(0.3, remainingDistance / 1.5));
          movementInput.testDriverVector = { x: steeringDirection.x * stickStrength, y: -steeringDirection.z * stickStrength };
        }, 30);
      }),
    holdStick: (stickX, stickY) => {
      movementInput.testDriverVector = { x: stickX, y: stickY };
    },
    releaseStick: () => {
      movementInput.testDriverVector = null;
    },
  };
}

function getMyAvailableInteractions(): AvailableInteraction[] {
  const screen = useGameClientStore.getState().screen;
  return screen.screenName === "inGame" ? getInteractionsAvailableToThisPhone(screen.myRole) : [];
}

/**
 * A spot on open floor right beside a station or home, from which it can be reached without
 * going through a wall (furniture stands against walls, and the far side of a wall doesn't
 * count). Tries all four sides and keeps the usable one nearest the player.
 */
function findStandingSpotBeside(footprint: FloorFootprint): FloorPosition | null {
  const latestGameState = useGameClientStore.getState().latestGameState;
  if (!latestGameState) {
    return null;
  }
  const { centre, widthAlongX, depthAlongZ } = footprint;
  const gapInMetres = 0.45;
  const blockingFootprints = getBlockingFootprintsInGameState(latestGameState);
  const playerPosition = liveMovementState.localPlayerPosition;
  const usableSpots = [
    { x: centre.x, z: centre.z + depthAlongZ / 2 + gapInMetres },
    { x: centre.x, z: centre.z - depthAlongZ / 2 - gapInMetres },
    { x: centre.x + widthAlongX / 2 + gapInMetres, z: centre.z },
    { x: centre.x - widthAlongX / 2 - gapInMetres, z: centre.z },
  ].filter(
    (candidateSpot) =>
      candidateSpot.x > apartmentOuterBounds.minimumCorner.x + 0.25 &&
      candidateSpot.x < apartmentOuterBounds.maximumCorner.x - 0.25 &&
      candidateSpot.z > apartmentOuterBounds.minimumCorner.z + 0.25 &&
      candidateSpot.z < apartmentOuterBounds.maximumCorner.z - 0.25 &&
      !blockingFootprints.some((blockingFootprint) => isPositionInsideFootprint(candidateSpot, blockingFootprint, 0.25)) &&
      canReachWithoutGoingThroughWalls(latestGameState, candidateSpot, footprint),
  );
  usableSpots.sort(
    (firstSpot, secondSpot) =>
      Math.hypot(firstSpot.x - playerPosition.x, firstSpot.z - playerPosition.z) -
      Math.hypot(secondSpot.x - playerPosition.x, secondSpot.z - playerPosition.z),
  );
  return usableSpots[0] ?? null;
}
