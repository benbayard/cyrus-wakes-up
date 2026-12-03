import {
  formatRemainingInGameTime,
  gameTuning,
  getClockBannerForGameState,
  getParentMoraleSpeedBand,
  type PlayerRole,
  type RoundEndReason,
} from "@cyrus/shared/game-rules";
import { useGameClientStore } from "../state/game-client-store.ts";

/** One stable name per bandaid slot (one slot per boo-boo Cyrus needs to win). */
const bandaidSlotNames = Array.from(
  { length: gameTuning.booBooCountThatEndsTheRound },
  (_unused, slotIndex) => `bandaid-${slotIndex}`,
);

/**
 * Everything drawn over the 3D scene: the Majora's Mask-style banners, clock, morale,
 * boo-boo bandaids, connection status and the result card.
 */
export function GameHud({ myRole, opponentNickname }: { readonly myRole: PlayerRole; readonly opponentNickname: string }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const isPausedForReconnect = useGameClientStore((state) => state.isPausedForReconnect);
  const roundTripLatencyInMilliseconds = useGameClientStore((state) => state.roundTripLatencyInMilliseconds);
  const visibleErrorMessage = useGameClientStore((state) => state.visibleErrorMessage);
  const returnToHome = useGameClientStore((state) => state.returnToHome);

  if (!latestGameState) {
    return <div className="hud-centre-card">Joining the game…</div>;
  }

  const clockBanner = getClockBannerForGameState(latestGameState);
  const moraleSpeedBand = getParentMoraleSpeedBand(latestGameState.parentMorale);
  const remainingBandaids = gameTuning.booBooCountThatEndsTheRound - latestGameState.booBooCount;

  return (
    <div className="hud-layer" data-testid="game-hud" data-game-phase={latestGameState.phase}>
      <div className="hud-top-bar">
        <div className="hud-morale" title={moraleSpeedBand.moodLabel}>
          <span className="hud-label">Parent morale</span>
          <div className="hud-morale-track">
            <div className="hud-morale-fill" style={{ width: `${latestGameState.parentMorale}%` }} />
          </div>
          <span className="hud-small">{moraleSpeedBand.moodLabel}</span>
        </div>
        <div className="hud-role-badge">
          You are <strong>{myRole === "parent" ? "the Parent" : "Cyrus"}</strong> · vs {opponentNickname}
        </div>
        <div className="hud-bandaids" role="img" aria-label={`${latestGameState.booBooCount} boo-boos`}>
          {bandaidSlotNames.map((bandaidSlotName, bandaidIndex) => (
            <span
              key={bandaidSlotName}
              className={bandaidIndex < remainingBandaids ? "hud-bandaid" : "hud-bandaid hud-bandaid-used"}
            >
              ✚
            </span>
          ))}
        </div>
      </div>

      {clockBanner && (
        <div className="hud-clock-banner" data-testid="clock-banner">
          {clockBanner.headline && <div className="hud-clock-banner-headline">{clockBanner.headline}</div>}
          <div className="hud-clock-banner-subtitle">{clockBanner.subtitle}</div>
        </div>
      )}

      {latestGameState.phase === "cyrusAwake" && (
        <div className="hud-clock" data-testid="hud-clock">
          {formatRemainingInGameTime(latestGameState)} until nap
        </div>
      )}

      {isPausedForReconnect && <div className="hud-centre-card">Waiting for the other phone to reconnect…</div>}
      {visibleErrorMessage && <div className="hud-error">{visibleErrorMessage}</div>}

      {latestGameState.phase === "finished" && (
        <div className="hud-centre-card hud-result-card" data-testid="result-card">
          <div className="hud-result-title">{latestGameState.winningRole === myRole ? "You win!" : "You lose!"}</div>
          <div>{describeRoundEnd(latestGameState.roundEndReason)}</div>
          <button type="button" className="big-button" onClick={returnToHome}>
            Back to lobby
          </button>
        </div>
      )}

      <div className="hud-latency">{roundTripLatencyInMilliseconds === null ? "" : `${roundTripLatencyInMilliseconds} ms`}</div>
    </div>
  );
}

function describeRoundEnd(roundEndReason: RoundEndReason | null): string {
  switch (roundEndReason) {
    case "cyrusFellAsleepSafely":
      return "Cyrus fell asleep safe and sound.";
    case "tooManyBooBoos":
      return "Three boo-boos. Cyrus wins!";
    case "parentMoraleRanOut":
      return "The parent is face-down on the couch.";
    case "parentForfeitedByDisconnecting":
      return "The parent's phone disconnected.";
    case "cyrusForfeitedByDisconnecting":
      return "Cyrus's phone disconnected.";
    case null:
      return "";
  }
}
