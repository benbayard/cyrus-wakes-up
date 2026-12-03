import type { FloorPosition } from "@cyrus/shared/apartment";
import type { GameState } from "@cyrus/shared/game-rules";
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
    holdStick: (stickX, stickY) => {
      movementInput.testDriverVector = { x: stickX, y: stickY };
    },
    releaseStick: () => {
      movementInput.testDriverVector = null;
    },
  };
}
