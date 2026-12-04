import { type AvailableInteraction, type GameState, getAvailableInteractions, type PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect, useRef, useState } from "react";
import { sendInteractionRequest, sendStartHoldingInteraction } from "../network/game-room-connection.ts";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";

/*
 * What's in reach depends on where this phone's player is right now, which is ahead of the
 * server's last snapshot (movement is predicted locally). These helpers look at the game from
 * this phone's point of view, so buttons react the instant you walk up to something.
 */

/** How often buttons re-check what's in reach. */
const availabilityRefreshIntervalInMilliseconds = 120;

/** The latest game state, with this phone's own up-to-the-moment position swapped in. */
export function getGameStateFromThisPhonesPointOfView(myRole: PlayerRole): GameState | null {
  const latestGameState = useGameClientStore.getState().latestGameState;
  if (!latestGameState) {
    return null;
  }
  return {
    ...latestGameState,
    playerPositions: { ...latestGameState.playerPositions, [myRole]: liveMovementState.localPlayerPosition },
  };
}

export function getInteractionsAvailableToThisPhone(myRole: PlayerRole): AvailableInteraction[] {
  const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView(myRole);
  return gameStateFromThisPhone ? getAvailableInteractions(gameStateFromThisPhone, myRole) : [];
}

export function getBestInteractionForSlot(
  myRole: PlayerRole,
  inputSlot: AvailableInteraction["inputSlot"],
): AvailableInteraction | null {
  return getInteractionsAvailableToThisPhone(myRole).find((interaction) => interaction.inputSlot === inputSlot) ?? null;
}

/**
 * Presses an interaction: a tap for ordinary ones, or start holding for hold-to-fill ones.
 * Returns whether a hold was started (so releasing the button/key knows to stop it).
 */
export function pressInteraction(interaction: AvailableInteraction | null): boolean {
  if (!interaction) {
    return false;
  }
  const interactionRequest = { action: interaction.action, targetIdentifier: interaction.targetIdentifier };
  if (interaction.holdDurationInMilliseconds !== null) {
    sendStartHoldingInteraction(interactionRequest);
    return true;
  }
  sendInteractionRequest(interactionRequest);
  return false;
}

/** Press the context button for whatever it currently shows (used by the test driver). */
export function pressContextButtonForRole(myRole: PlayerRole): AvailableInteraction | null {
  const bestInteraction = getBestInteractionForSlot(myRole, "contextButton");
  pressInteraction(bestInteraction);
  return bestInteraction;
}

/** Re-reads `computeValue` a few times a second, re-rendering only when its comparison key changes. */
export function usePolledValue<ValueType>(
  computeValue: () => ValueType,
  describeValueForComparison: (value: ValueType) => string,
): ValueType {
  const [currentValue, setCurrentValue] = useState(computeValue);
  // Refs keep the latest callbacks without restarting the polling timer on every render.
  const computeValueRef = useRef(computeValue);
  const describeValueRef = useRef(describeValueForComparison);
  computeValueRef.current = computeValue;
  describeValueRef.current = describeValueForComparison;
  useEffect(() => {
    const refreshTimer = setInterval(() => {
      const nextValue = computeValueRef.current();
      setCurrentValue((previousValue) =>
        describeValueRef.current(previousValue) === describeValueRef.current(nextValue) ? previousValue : nextValue,
      );
    }, availabilityRefreshIntervalInMilliseconds);
    return () => clearInterval(refreshTimer);
  }, []);
  return currentValue;
}
