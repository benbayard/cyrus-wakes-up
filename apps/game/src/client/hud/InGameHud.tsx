import { gameTuning, type PlayerRole } from "@cyrus/shared/game-rules";
import {
  describeAlerts,
  describeCenterBanner,
  describeLatestHappening,
  describeNapClock,
  describeRoundResult,
  describeSanity,
  describeTickets,
} from "@cyrus/shared/hud-view";
import { useState, useSyncExternalStore } from "react";
import { getIsSoundMuted, setIsSoundMuted, subscribeToMuteChanges } from "../audio/sound-effects.ts";
import { sendLeaveGame, sendRematchRequest } from "../network/game-room-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";
import {
  AlertCard,
  BigButton,
  BooBooMeter,
  CenterBanner,
  ConfettiBurst,
  ConnectionNotice,
  ErrorToast,
  HudRegion,
  Icon,
  MenuCard,
  NapClock,
  PlayerCard,
  QuietButton,
  ResultHeader,
  RoundIconButton,
  StatBlock,
  TaskTicket,
  TicketColumn,
  Toast,
} from "../ui/index.ts";
import "./in-game-hud.css";
import { canThisBrowserGoFullscreen, enterFullscreen, FullscreenOffer, useIsFullscreen } from "../screens/screen-fit.tsx";
import { ProgressOverCharacters } from "./ProgressOverCharacters.tsx";
import { RoleIntroduction } from "./RoleIntroduction.tsx";
import { RoleGoals } from "./role-goals.tsx";
import { SanityChangePopUps } from "./SanityChangePopUps.tsx";
import { ThumbArc } from "./ThumbArc.tsx";
import { WayfindingOverlay } from "./WayfindingOverlay.tsx";

/** More alerts than this would reach down to the stick; the rest wait their turn (they're sorted by urgency). */
const maximumAlertsShown = 2;

/**
 * Everything drawn over the 3D scene, laid out in the UI system's fixed regions: you and the
 * parent's sanity top-left, the nap clock top-centre, boo-boos and the menu top-right, alerts
 * down the left, chores down the right, toasts bottom-centre, the thumb arc bottom-right.
 * The words and icons come from the HUD view models (@cyrus/shared/hud-view).
 */
export function InGameHud({ myRole, opponentNickname }: { readonly myRole: PlayerRole; readonly opponentNickname: string }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const isPausedForReconnect = useGameClientStore((state) => state.isPausedForReconnect);
  const visibleErrorMessage = useGameClientStore((state) => state.visibleErrorMessage);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // A one-tap way out of the browser's bars, until you're fullscreen (the menu has the iPhone tip).
  const isFullscreen = useIsFullscreen();
  const canGoFullscreenNow = canThisBrowserGoFullscreen() && !isFullscreen;

  if (!latestGameState) {
    return (
      <div className="hud-layer" data-testid="game-hud">
        <HudRegion region="center">
          <MenuCard width={300}>
            <div className="hud-joining">Joining the game…</div>
          </MenuCard>
        </HudRegion>
      </div>
    );
  }

  if (latestGameState.phase === "waitingForPlayers") {
    // Both phones are in: the role intro (or, for phones that have seen it, a short "starting" card).
    return (
      <div className="hud-layer" data-testid="game-hud" data-game-phase={latestGameState.phase}>
        <RoleIntroduction key={myRole} myRole={myRole} opponentNickname={opponentNickname} />
      </div>
    );
  }

  const isRoundRunning = latestGameState.phase === "tidyUpRush" || latestGameState.phase === "cyrusAwake";
  const sanity = describeSanity(latestGameState);
  const napClock = describeNapClock(latestGameState);
  const centerBanner = describeCenterBanner(latestGameState, myRole);
  const alerts = describeAlerts(latestGameState, myRole).slice(0, maximumAlertsShown);
  const tickets = latestGameState.phase === "cyrusAwake" ? describeTickets(latestGameState) : [];
  const latestHappening = describeLatestHappening(latestGameState.recentHappenings);

  return (
    <div className="hud-layer" data-testid="game-hud" data-game-phase={latestGameState.phase}>
      <HudRegion region="topLeft">
        <PlayerCard
          playerRole={myRole}
          opponentName={opponentNickname}
          sanityPercent={sanity.sanityPercent}
          moodLabel={sanity.moodLabel}
        />
        {isRoundRunning && <SanityChangePopUps />}
      </HudRegion>
      {napClock && (
        <HudRegion region="topCenter">
          <NapClock timeText={napClock.timeText} caption={napClock.caption} dayProgressFraction={napClock.dayProgressFraction} />
        </HudRegion>
      )}
      <HudRegion region="topRight">
        <BooBooMeter
          booBooCount={latestGameState.booBooCount}
          booBoosThatEndTheRound={gameTuning.booBooCountThatEndsTheRound}
          perspective={myRole}
        />
        {canGoFullscreenNow && (
          <RoundIconButton
            icon="fullscreen"
            accessibleLabel="Fullscreen"
            testIdentifier="hud-fullscreen-button"
            onClick={() => {
              void enterFullscreen();
            }}
          />
        )}
        <RoundIconButton icon="menu" accessibleLabel="Menu" testIdentifier="menu-button" onClick={() => setIsMenuOpen(true)} />
      </HudRegion>

      {isRoundRunning && <WayfindingOverlay myRole={myRole} />}
      {isRoundRunning && <ProgressOverCharacters />}

      {/* A boo-boo flashes the screen edges red; the key replays the flash for each new one. */}
      {latestGameState.booBooCount > 0 && isRoundRunning && (
        <div key={latestGameState.booBooCount} className="ui-boo-boo-flash" />
      )}

      {centerBanner && isRoundRunning && (
        <HudRegion region="center">
          <CenterBanner
            headline={centerBanner.headline}
            chipIcon={centerBanner.chipIcon}
            chipText={centerBanner.chipText}
            {...(centerBanner.chipTimerText ? { chipTimerText: centerBanner.chipTimerText } : {})}
            testIdentifier="clock-banner"
          />
        </HudRegion>
      )}

      {alerts.length > 0 && (
        <HudRegion region="leftColumn">
          {alerts.map((alert) => (
            <AlertCard
              key={alert.alertKey}
              icon={alert.icon}
              title={alert.title}
              detail={alert.detail}
              tone={alert.tone}
              meterFraction={alert.meterFraction}
              countdownText={alert.countdownText}
              testIdentifier={alert.testIdentifier}
            />
          ))}
        </HudRegion>
      )}

      {tickets.length > 0 && (
        <HudRegion region="rightColumn">
          <TicketColumn
            {...(myRole === "cyrus" ? { heading: "Parent's chores" } : {})}
            tickets={tickets.map((ticket) => ({
              ticketKey: ticket.ticketNumber,
              ticket: (
                <TaskTicket
                  icon={ticket.icon}
                  taskName={ticket.taskName}
                  nextStationName={ticket.nextStationName}
                  stepProgressText={ticket.stepProgressText}
                  timeFractionRemaining={ticket.timeFractionRemaining}
                  rewardIcon={ticket.rewardIcon}
                  rewardName={ticket.rewardName}
                  isRunningOut={ticket.isRunningOut}
                  isPaused={ticket.isPaused}
                  sanityGainText={ticket.sanityGainText}
                  sanityLossText={ticket.sanityLossText}
                />
              ),
            }))}
          />
        </HudRegion>
      )}

      {/* "What just happened": a new key per happening replays the fade-in. */}
      {latestHappening && isRoundRunning && (
        <HudRegion region="bottomCenter">
          <ul className="hud-happenings" data-testid="happenings-feed" aria-live="polite">
            {latestGameState.recentHappenings.map((happening) =>
              happening.happeningNumber === latestHappening.toastKey ? (
                <li key={happening.happeningNumber}>
                  <Toast
                    icon={latestHappening.icon}
                    text={latestHappening.text}
                    {...(latestHappening.tone ? { tone: latestHappening.tone } : {})}
                  />
                </li>
              ) : (
                // Older lines stay readable to screen readers and tests, but hidden.
                <li key={happening.happeningNumber} className="hud-happening-older">
                  {happening.description}
                </li>
              ),
            )}
          </ul>
        </HudRegion>
      )}

      {isRoundRunning && (
        <HudRegion region="bottomRight">
          <ThumbArc myRole={myRole} />
        </HudRegion>
      )}

      {latestGameState.phase === "finished" && <ResultCard myRole={myRole} opponentNickname={opponentNickname} />}

      {isPausedForReconnect && (
        <div className="hud-dimmed-overlay">
          <MenuCard width={440}>
            <ConnectionNotice
              title={`${opponentNickname}'s phone lost connection`}
              detail={
                <>
                  The game is paused. If they're not back soon, <strong>you win</strong>.
                </>
              }
            />
          </MenuCard>
        </div>
      )}

      {visibleErrorMessage && (
        <HudRegion region="bottomCenter">
          <ErrorToast text={visibleErrorMessage} />
        </HudRegion>
      )}

      {isMenuOpen && <InGameMenu myRole={myRole} isRoundRunning={isRoundRunning} onClose={() => setIsMenuOpen(false)} />}

      <div className="rotate-to-landscape-hint">Turn your phone sideways for a better view</div>
    </div>
  );
}

/** The end of a round: who won and why, three stats, and Rematch (roles swap) or Lobby. */
function ResultCard({ myRole, opponentNickname }: { readonly myRole: PlayerRole; readonly opponentNickname: string }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const rolesWantingRematch = useGameClientStore((state) => state.rolesWantingRematch);
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  const roundResult = latestGameState ? describeRoundResult(latestGameState, myRole) : null;
  if (!roundResult) {
    return null;
  }
  const haveIAskedForRematch = rolesWantingRematch.includes(myRole);
  const hasOpponentAskedForRematch = rolesWantingRematch.some((role) => role !== myRole);
  const nextRoleName = myRole === "parent" ? "Cyrus" : "the Parent";
  return (
    <div className="hud-dimmed-overlay">
      {roundResult.hasWon && <ConfettiBurst />}
      <MenuCard width={400} testIdentifier="result-card">
        <ResultHeader playerRole={myRole} hasWon={roundResult.hasWon} title={roundResult.title} reason={roundResult.reason} />
        <div className="hud-stack">
          <div className="hud-row">
            {roundResult.stats.map((stat) => (
              <StatBlock key={stat.statKey} value={stat.value} caption={stat.caption} />
            ))}
          </div>
          <div className="hud-row">
            <BigButton
              label={haveIAskedForRematch ? `Waiting for ${opponentNickname}…` : "Rematch"}
              icon="swap"
              tone={myRole === "parent" ? "cyrus" : "parent"}
              isDisabled={haveIAskedForRematch}
              testIdentifier="rematch-button"
              onClick={sendRematchRequest}
            />
            <QuietButton label="Lobby" onClick={returnToHome} />
          </div>
          <div className="hud-row hud-muted">
            <Icon name="swap" size={15} />
            {hasOpponentAskedForRematch && !haveIAskedForRematch
              ? `${opponentNickname} wants a rematch! You'll play ${nextRoleName}.`
              : `Rematch swaps roles: you'll play ${nextRoleName} next.`}
          </div>
        </div>
      </MenuCard>
    </div>
  );
}

/** The ☰ menu: sound, how to play, and leaving (which counts as a loss). */
function InGameMenu({
  myRole,
  isRoundRunning,
  onClose,
}: {
  readonly myRole: PlayerRole;
  readonly isRoundRunning: boolean;
  readonly onClose: () => void;
}) {
  const isSoundMuted = useSyncExternalStore(subscribeToMuteChanges, getIsSoundMuted);
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  const [isShowingHowToPlay, setIsShowingHowToPlay] = useState(false);
  const [isConfirmingLeave, setIsConfirmingLeave] = useState(false);

  return (
    <div className="hud-dimmed-overlay" data-testid="in-game-menu">
      <MenuCard width={380}>
        {isShowingHowToPlay ? (
          <div className="hud-stack">
            <span className="ui-field-label">How to win</span>
            <RoleGoals playerRole={myRole} />
            <QuietButton label="Back" onClick={() => setIsShowingHowToPlay(false)} />
          </div>
        ) : isConfirmingLeave ? (
          <div className="hud-stack">
            <div className="hud-menu-heading">Leave the game?</div>
            <span className="hud-muted">This round counts as a loss, and the other player wins.</span>
            <div className="hud-row">
              <BigButton
                label="Leave"
                tone="gold"
                testIdentifier="confirm-leave-button"
                onClick={() => {
                  if (isRoundRunning) {
                    sendLeaveGame();
                  }
                  returnToHome();
                }}
              />
              <QuietButton label="Stay" onClick={() => setIsConfirmingLeave(false)} />
            </div>
          </div>
        ) : (
          <div className="hud-stack">
            <div className="hud-menu-heading">Menu</div>
            <QuietButton
              label={isSoundMuted ? "Sound: off" : "Sound: on"}
              icon="volume"
              isFullWidth
              testIdentifier="sound-toggle"
              onClick={() => setIsSoundMuted(!isSoundMuted)}
            />
            <QuietButton label="How to play" icon="sparkle" isFullWidth onClick={() => setIsShowingHowToPlay(true)} />
            <FullscreenOffer variant="menu" />
            <QuietButton
              label="Leave game"
              icon="door"
              isFullWidth
              testIdentifier="leave-game-button"
              onClick={() => setIsConfirmingLeave(true)}
            />
            <BigButton label="Back to the game" tone={myRole} onClick={onClose} />
          </div>
        )}
      </MenuCard>
    </div>
  );
}
