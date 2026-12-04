import type { FloorPosition } from "@cyrus/shared/apartment";
import {
  apartmentOuterBounds,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  isPositionInsideFootprint,
} from "@cyrus/shared/apartment";
import { type AvailableInteraction, type GameState, getNextStepOfTicket } from "@cyrus/shared/game-rules";
import { getInteractionsAvailableToThisPhone, pressContextButtonForRole } from "./hud/this-phone-state.ts";
import { movementInput } from "./input/movement-input.ts";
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
   * reacts every 30 ms instead of waiting on a test-runner round trip. Resolves true when it
   * got within `closeEnoughInMetres`, false if it gave up after `timeoutInMilliseconds`.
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
      // Every station has open floor on its south side, so stand just in front of that edge.
      const standingSpot = {
        x: station.footprint.centre.x,
        z: station.footprint.centre.z + station.footprint.depthAlongZ / 2 + 0.45,
      };
      return { ticketNumber: oldestTicket.ticketNumber, completedStepCount: oldestTicket.completedStepCount, standingSpot };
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
      // Homes stand against different walls, so try all four sides and keep the open one nearest the player.
      const { centre, widthAlongX, depthAlongZ } = homeObject.footprint;
      const gapInMetres = 0.45;
      const blockingFootprints = getBlockingFootprints({ exceptClimbableIdentifier: null });
      const playerPosition = liveMovementState.localPlayerPosition;
      const openSpots = [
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
          !blockingFootprints.some((footprint) => isPositionInsideFootprint(candidateSpot, footprint, 0.25)),
      );
      openSpots.sort(
        (firstSpot, secondSpot) =>
          Math.hypot(firstSpot.x - playerPosition.x, firstSpot.z - playerPosition.z) -
          Math.hypot(secondSpot.x - playerPosition.x, secondSpot.z - playerPosition.z),
      );
      return openSpots[0] ?? null;
    },
    walkTo: (destination, closeEnoughInMetres, timeoutInMilliseconds) =>
      new Promise<boolean>((resolveWalk) => {
        const giveUpAtMilliseconds = performance.now() + timeoutInMilliseconds;
        // Simple obstacle handling: if we've barely moved for a while, slide sideways for a bit
        // (alternating sides) to get around the couch or table, then head for the target again.
        let lastProgressCheck = { atMilliseconds: performance.now(), remainingDistance: Number.POSITIVE_INFINITY };
        let sidestepUntilMilliseconds = 0;
        let sidestepDirection = 1;
        const steeringTimer = setInterval(() => {
          const nowInMilliseconds = performance.now();
          const currentPosition = liveMovementState.localPlayerPosition;
          const offsetAlongX = destination.x - currentPosition.x;
          const offsetAlongZ = destination.z - currentPosition.z;
          const remainingDistance = Math.hypot(offsetAlongX, offsetAlongZ);
          const hasArrived = remainingDistance <= closeEnoughInMetres;
          if (hasArrived || nowInMilliseconds > giveUpAtMilliseconds) {
            clearInterval(steeringTimer);
            movementInput.testDriverVector = null;
            resolveWalk(hasArrived);
            return;
          }
          if (nowInMilliseconds - lastProgressCheck.atMilliseconds > 600) {
            if (lastProgressCheck.remainingDistance - remainingDistance < 0.15) {
              sidestepUntilMilliseconds = nowInMilliseconds + 500;
              sidestepDirection = -sidestepDirection;
            }
            lastProgressCheck = { atMilliseconds: nowInMilliseconds, remainingDistance };
          }
          const towardsTarget = { x: offsetAlongX / remainingDistance, z: offsetAlongZ / remainingDistance };
          const steeringDirection =
            nowInMilliseconds < sidestepUntilMilliseconds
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
