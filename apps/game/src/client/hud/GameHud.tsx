import { getInteractiveObjectDefinition } from "@cyrus/shared/apartment";
import {
  formatRemainingInGameTime,
  gameTuning,
  getClockBannerForGameState,
  getParentMoraleSpeedBand,
  type PlayerRole,
  type RoundEndReason,
} from "@cyrus/shared/game-rules";
import { MuteToggleButton } from "../audio/GameSounds.tsx";
import { sendRematchRequest } from "../network/game-room-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";
import { ActionBar } from "./ActionBar.tsx";
import { TicketRail } from "./TicketRail.tsx";

/** One stable name per bandaid slot (one slot per boo-boo Cyrus needs to win). */
const bandaidSlotNames = Array.from(
  { length: gameTuning.booBooCountThatEndsTheRound },
  (_unused, slotIndex) => `bandaid-${slotIndex}`,
);

/** Round trips slower than this get a small "slow connection" note in the corner. */
const slowConnectionThresholdInMilliseconds = 250;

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
  const rolesWantingRematch = useGameClientStore((state) => state.rolesWantingRematch);

  if (!latestGameState) {
    return <div className="hud-centre-card">Joining the game…</div>;
  }

  const clockBanner = getClockBannerForGameState(latestGameState);
  const moraleSpeedBand = getParentMoraleSpeedBand(latestGameState.parentMorale);
  const remainingBandaids = gameTuning.booBooCountThatEndsTheRound - latestGameState.booBooCount;

  return (
    <div className="hud-layer" data-testid="game-hud" data-game-phase={latestGameState.phase}>
      {/*
        One slim row across the top (landscape phones are short, so the middle stays clear for the
        game): morale and who you are on the left, the clock in the middle, boo-boos and sound on the right.
      */}
      <div className="hud-top-bar">
        <div className="hud-morale" title={moraleSpeedBand.moodLabel}>
          <div className="hud-morale-row">
            <span className="hud-label">Parent morale</span>
            <span className="hud-small">{moraleSpeedBand.moodLabel}</span>
          </div>
          <div className="hud-morale-track">
            <div className="hud-morale-fill" style={{ width: `${latestGameState.parentMorale}%` }} />
          </div>
          <div className="hud-role-badge">
            You are <strong>{myRole === "parent" ? "the Parent" : "Cyrus"}</strong> · vs {opponentNickname}
          </div>
        </div>
        {latestGameState.phase === "cyrusAwake" && (
          <div className="hud-clock" data-testid="hud-clock">
            ⏰ {formatRemainingInGameTime(latestGameState)} until nap
          </div>
        )}
        <div className="hud-top-right">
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
          <MuteToggleButton />
        </div>
      </div>

      {clockBanner && (
        <div className="hud-clock-banner" data-testid="clock-banner">
          {clockBanner.headline && <div className="hud-clock-banner-headline">{clockBanner.headline}</div>}
          <div className="hud-clock-banner-subtitle">{clockBanner.subtitle}</div>
        </div>
      )}

      {isPausedForReconnect && <div className="hud-centre-card">Waiting for the other phone to reconnect…</div>}
      {visibleErrorMessage && <div className="hud-error">{visibleErrorMessage}</div>}

      {latestGameState.phase === "finished" && (
        <div className="hud-centre-card hud-result-card" data-testid="result-card">
          <div className="hud-result-title">{latestGameState.winningRole === myRole ? "You win!" : "You lose!"}</div>
          <div>{describeRoundEnd(latestGameState.roundEndReason)}</div>
          <div className="hud-result-buttons">
            <button
              type="button"
              className="big-button"
              data-testid="rematch-button"
              disabled={rolesWantingRematch.includes(myRole)}
              onClick={sendRematchRequest}
            >
              {rolesWantingRematch.includes(myRole) ? `Waiting for ${opponentNickname}…` : "Rematch (swap roles)"}
            </button>
            <button type="button" className="secondary-button" onClick={returnToHome}>
              Back to lobby
            </button>
          </div>
          {rolesWantingRematch.length > 0 && !rolesWantingRematch.includes(myRole) && (
            <div className="hud-small">{opponentNickname} wants a rematch!</div>
          )}
        </div>
      )}

      {latestGameState.phase === "cyrusAwake" && <TicketRail myRole={myRole} />}
      {latestGameState.phase !== "finished" && <CyrusAlerts myRole={myRole} />}
      <RecentHappeningsFeed />
      {latestGameState.phase !== "finished" && latestGameState.phase !== "waitingForPlayers" && <ActionBar myRole={myRole} />}

      {/* Only worth showing when it's bad enough to explain laggy movement. */}
      {roundTripLatencyInMilliseconds !== null && roundTripLatencyInMilliseconds >= slowConnectionThresholdInMilliseconds && (
        <div className="hud-latency" data-testid="slow-connection">
          📶 Slow connection ({roundTripLatencyInMilliseconds} ms)
        </div>
      )}
      <div className="rotate-to-landscape-hint">↻ Turn your phone sideways for a better view</div>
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

/**
 * The big urgent banners: something's in Cyrus's mouth, he's wobbling on furniture, or the
 * parent's arms are about to give out. Worded for whoever is looking at them.
 */
function CyrusAlerts({ myRole }: { readonly myRole: PlayerRole }) {
  const cyrusStatus = useGameClientStore((state) => state.latestGameState?.cyrusStatus);
  const carryMillisecondsRemaining = useGameClientStore(
    (state) => state.latestGameState?.parentStatus.carryMillisecondsRemaining,
  );
  if (!cyrusStatus) {
    return null;
  }
  const mouthedObjectName = cyrusStatus.mouthedObjectIdentifier
    ? (getInteractiveObjectDefinition(cyrusStatus.mouthedObjectIdentifier)?.displayName ?? "something")
    : null;

  return (
    <div className="hud-alerts">
      {mouthedObjectName && cyrusStatus.uhOhMillisecondsRemaining !== null && (
        <div className="hud-alert hud-alert-urgent" data-testid="uh-oh-alert">
          {myRole === "parent" ? `😱 Cyrus has the ${mouthedObjectName}!` : `😋 Mmm, ${mouthedObjectName}…`}{" "}
          {(cyrusStatus.uhOhMillisecondsRemaining / 1000).toFixed(1)}s
        </div>
      )}
      {cyrusStatus.containment && (
        <div className="hud-alert" data-testid="containment-alert">
          {describeContainment(cyrusStatus.containment.containmentKind, myRole)} (
          {Math.ceil(cyrusStatus.containment.millisecondsRemaining / 1000)}s)
        </div>
      )}
      {cyrusStatus.isCrying && (
        <div className="hud-alert hud-alert-urgent" data-testid="crying-alert">
          {myRole === "parent" ? "😭 Crying! Go soothe him" : "😭 WAAAH!"}
        </div>
      )}
      {cyrusStatus.hasDirtyDiaper && (
        <div className="hud-alert" data-testid="diaper-alert">
          {myRole === "parent" ? "💩 Diaper! Carry him to the changing table" : "💩 Heh heh…"}
          {!cyrusStatus.hasDirtyDiaperAlreadyCausedBooBoo && (
            <div className="hud-meter-track">
              <div
                className="hud-meter-fill hud-meter-fill-wobble"
                style={{
                  width: `${Math.min(1, cyrusStatus.dirtyDiaperMillisecondsElapsed / gameTuning.dirtyDiaperMillisecondsBeforeBooBoo) * 100}%`,
                }}
              />
            </div>
          )}
        </div>
      )}
      {(cyrusStatus.gremlinRoarMillisecondsRemaining > 0 || cyrusStatus.gremlinSpeedBurstMillisecondsRemaining > 0) && (
        <div className="hud-alert hud-alert-urgent" data-testid="gremlin-alert">
          {cyrusStatus.gremlinRoarMillisecondsRemaining > 0 ? "🦖 ROOOAAAR!" : "🦖 Gremlin mode: double speed!"}
        </div>
      )}
      {cyrusStatus.climbingObjectIdentifier && (
        <div className="hud-alert" data-testid="wobble-alert">
          {myRole === "parent" ? "🧗 Cyrus is climbing!" : "🧗 Wobble…"}
          <div className="hud-meter-track">
            <div
              className="hud-meter-fill hud-meter-fill-wobble"
              style={{ width: `${cyrusStatus.wobbleMeterFraction * 100}%` }}
            />
          </div>
        </div>
      )}
      {cyrusStatus.isBeingCarried && carryMillisecondsRemaining != null && (
        <div className="hud-alert">
          {myRole === "parent" ? "💪 Arms getting tired…" : "🙌 Up, up, up!"}
          <div className="hud-meter-track">
            <div
              className="hud-meter-fill"
              style={{ width: `${(carryMillisecondsRemaining / gameTuning.parentMaximumCarryDurationInMilliseconds) * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * "What just happened", so both players hear about the vase: the newest happening pops up as a
 * small toast near the bottom and fades away (CSS animation, restarted by the key), keeping the
 * screen clear. Older ones stay in the DOM, hidden, so tests and screen readers can still read them.
 */
function RecentHappeningsFeed() {
  const recentHappenings = useGameClientStore((state) => state.latestGameState?.recentHappenings);
  if (!recentHappenings || recentHappenings.length === 0) {
    return null;
  }
  const newestHappening = recentHappenings.at(-1);
  return (
    <ul className="hud-happenings" data-testid="happenings-feed" aria-live="polite">
      {recentHappenings.map((recentHappening) => (
        <li
          key={recentHappening.happeningNumber}
          className={recentHappening === newestHappening ? "hud-happening-toast" : "hud-happening-older"}
        >
          {recentHappening.description}
        </li>
      ))}
    </ul>
  );
}

function describeContainment(containmentKind: "squeakyToy" | "highChair" | "playpen", myRole: PlayerRole): string {
  if (myRole === "parent") {
    return containmentKind === "squeakyToy"
      ? "Cyrus is busy with the squeaky toy"
      : containmentKind === "highChair"
        ? "Cyrus is in the high chair"
        : "Cyrus is in the playpen";
  }
  return containmentKind === "squeakyToy"
    ? "Squeak to get bored of it! (E)"
    : containmentKind === "highChair"
      ? "Throw the peas to escape! (E)"
      : "Wriggle out! (3)";
}
