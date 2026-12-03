import { type AvailableInteraction, type GameState, getAvailableInteractions, type PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect, useState } from "react";
import { sendInteractionRequest } from "../network/game-room-connection.ts";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";

/**
 * The one big right-thumb button. It shows the best thing you can do right now (using the
 * same shared rules the server checks against) and relabels itself as you move around.
 *
 * Availability is computed with *this phone's* latest position rather than the server's,
 * so the label changes the instant you step into reach instead of a network round trip later.
 */
const availabilityRefreshIntervalInMilliseconds = 120;

export function getInteractionsAvailableToThisPhone(myRole: PlayerRole): AvailableInteraction[] {
  const latestGameState = useGameClientStore.getState().latestGameState;
  if (!latestGameState) {
    return [];
  }
  const gameStateFromThisPhonesPointOfView: GameState = {
    ...latestGameState,
    playerPositions: { ...latestGameState.playerPositions, [myRole]: liveMovementState.localPlayerPosition },
  };
  return getAvailableInteractions(gameStateFromThisPhonesPointOfView, myRole);
}

export function ContextButton({ myRole }: { readonly myRole: PlayerRole }) {
  const [bestInteraction, setBestInteraction] = useState<AvailableInteraction | null>(null);
  const pickUpCooldownMillisecondsRemaining = useGameClientStore(
    (state) => state.latestGameState?.parentStatus.pickUpCooldownMillisecondsRemaining ?? 0,
  );

  useEffect(() => {
    const refreshTimer = setInterval(() => {
      const nextBestInteraction = getInteractionsAvailableToThisPhone(myRole)[0] ?? null;
      setBestInteraction((previousBestInteraction) =>
        previousBestInteraction?.action === nextBestInteraction?.action &&
        previousBestInteraction?.targetIdentifier === nextBestInteraction?.targetIdentifier &&
        previousBestInteraction?.buttonLabel === nextBestInteraction?.buttonLabel
          ? previousBestInteraction
          : nextBestInteraction,
      );
    }, availabilityRefreshIntervalInMilliseconds);
    return () => clearInterval(refreshTimer);
  }, [myRole]);

  const isEmergency = bestInteraction?.priority === 0;
  const idleHint =
    myRole === "parent" && pickUpCooldownMillisecondsRemaining > 0
      ? `Pick up ready in ${Math.ceil(pickUpCooldownMillisecondsRemaining / 1000)}s`
      : "Get closer to something";

  return (
    <button
      type="button"
      data-testid="context-button"
      className={`context-button${bestInteraction ? "" : " context-button-idle"}${isEmergency ? " context-button-emergency" : ""}`}
      disabled={!bestInteraction}
      onPointerDown={(pointerEvent) => {
        // pointerdown, not click: on phones it fires immediately, with no tap delay.
        pointerEvent.preventDefault();
        if (bestInteraction) {
          sendInteractionRequest({ action: bestInteraction.action, targetIdentifier: bestInteraction.targetIdentifier });
        }
      }}
    >
      {bestInteraction ? bestInteraction.buttonLabel : idleHint}
    </button>
  );
}
