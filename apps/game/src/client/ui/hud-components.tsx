import type { PlayerRole } from "@cyrus/shared/game-rules";
import {
  type CSSProperties,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Icon, type IconName } from "./Icon.tsx";
import "./hud-components.css";

/*
 * The in-game HUD, as presentational pieces. None of these read the game store: screens pass
 * in plain values, so each piece can be shown in the UI gallery in every state it can be in.
 *
 * Where things go (see HudRegion): you and the parent's sanity top-left, the nap clock
 * top-centre, boo-boos and the menu top-right, alerts about Cyrus down the left, chores down
 * the right, the stick bottom-left, the action arc bottom-right, and toasts bottom-centre.
 * The middle of the screen is never covered.
 */

export type HudRegionName =
  | "topLeft"
  | "topCenter"
  | "topRight"
  | "leftColumn"
  | "rightColumn"
  | "center"
  | "bottomLeft"
  | "bottomCenter"
  | "bottomRight";

/** Pins its children to one of the HUD's fixed regions, inside the phone's safe area. */
export function HudRegion({ region, children }: { readonly region: HudRegionName; readonly children: ReactNode }) {
  return <div className={`ui-hud-region ui-hud-region-${region}`}>{children}</div>;
}

export type AlertTone = "urgent" | "warning" | "info" | "cyrus";

const roleNames: Record<PlayerRole, string> = { parent: "Parent", cyrus: "Cyrus" };
const roleAvatarIcons: Record<PlayerRole, IconName> = { parent: "parent", cyrus: "baby" };

/** Green when the parent is fine, gold when they're wobbling, coral when they're nearly done. */
function getSanityTone(sanityPercent: number): "good" | "warning" | "danger" {
  if (sanityPercent >= 60) {
    return "good";
  }
  return sanityPercent >= 30 ? "warning" : "danger";
}

/** A drop at least this big between updates counts as "a chunk" (the slow drain is ~0.15 per update). */
const chunkySanityDropInPercent = 2;

/** Counts sudden drops in a value, so each one can replay a flash (keyed on the count). */
function useChunkyDropCount(currentValue: number): number {
  const previousValueRef = useRef(currentValue);
  const [chunkyDropCount, setChunkyDropCount] = useState(0);
  useEffect(() => {
    if (previousValueRef.current - currentValue >= chunkySanityDropInPercent) {
      setChunkyDropCount((count) => count + 1);
    }
    previousValueRef.current = currentValue;
  }, [currentValue]);
  return chunkyDropCount;
}

/** Top-left: who you are, who you're playing, and the parent's sanity (both roles watch it). */
export function PlayerCard({
  playerRole: role,
  opponentName,
  sanityPercent,
  moodLabel,
}: {
  readonly playerRole: PlayerRole;
  readonly opponentName: string;
  readonly sanityPercent: number;
  readonly moodLabel: string;
}) {
  const sanityTone = getSanityTone(sanityPercent);
  const clampedSanityPercent = Math.max(0, Math.min(100, sanityPercent));
  const chunkyDropCount = useChunkyDropCount(clampedSanityPercent);
  return (
    <div className={`ui-panel ui-player-card ui-role-${role}`} data-testid="player-card">
      <div className="ui-avatar-disc ui-avatar-disc-small">
        <Icon name={roleAvatarIcons[role]} size={22} strokeWidth={2.2} />
      </div>
      <div className="ui-player-card-body">
        <div className="ui-player-card-heading">
          <span className="ui-player-card-name">
            {roleNames[role]} <span className="ui-player-card-opponent">vs {opponentName}</span>
          </span>
          <span className={`ui-player-card-mood ui-tone-text-${sanityTone}`}>{moodLabel}</span>
        </div>
        <div className="ui-player-card-sanity">
          <Icon name="heart" size={13} strokeWidth={2.6} className={`ui-tone-text-${sanityTone}`} />
          {/* Decorative: the mood label beside it says the same thing in words. */}
          <div className="ui-meter ui-player-card-meter" aria-hidden="true">
            <div className={`ui-meter-fill ui-tone-fill-${sanityTone}`} style={{ width: `${clampedSanityPercent}%` }} />
            {chunkyDropCount > 0 && <div key={chunkyDropCount} className="ui-meter-drop-flash" />}
          </div>
        </div>
        <span className="ui-player-card-caption">
          {role === "parent" ? "Your sanity · chores refill it" : "Parent's sanity · drain it"}
        </span>
      </div>
    </div>
  );
}

/** Top-centre: the in-game clock counting down to nap, with a thin "how far through the day" line. */
export function NapClock({
  timeText,
  caption,
  dayProgressFraction,
}: {
  readonly timeText: string;
  readonly caption: string;
  readonly dayProgressFraction: number;
}) {
  return (
    <div className="ui-panel ui-pill ui-nap-clock" data-testid="hud-clock">
      <Icon name="moon" size={18} strokeWidth={2.4} className="ui-tone-text-gold" />
      <span className="ui-nap-clock-time">{timeText}</span>
      <span className="ui-nap-clock-caption">{caption}</span>
      <div className="ui-nap-clock-progress" style={{ width: `${Math.min(1, dayProgressFraction) * 100}%` }} />
    </div>
  );
}

/** Top-right: three bandages; used ones fill in coral. The parent reads it as a warning, Cyrus as his score. */
export function BooBooMeter({
  booBooCount,
  booBoosThatEndTheRound,
  perspective,
}: {
  readonly booBooCount: number;
  readonly booBoosThatEndTheRound: number;
  readonly perspective: PlayerRole;
}) {
  const bandageSlots = Array.from({ length: booBoosThatEndTheRound }, (_unused, slotIndex) => ({
    slotName: `bandage-${slotIndex}`,
    isUsed: slotIndex < booBooCount,
  }));
  return (
    <div
      className="ui-panel ui-pill ui-boo-boo-meter"
      role="img"
      aria-label={`${booBooCount} of ${booBoosThatEndTheRound} boo-boos`}
      data-testid="boo-boo-meter"
    >
      <span className="ui-caps-label">{perspective === "parent" ? "Boo-boos" : "To win"}</span>
      <div className="ui-boo-boo-bandages">
        {bandageSlots.map(({ slotName, isUsed }) => (
          <Icon
            key={`${slotName}-${isUsed ? "used" : "unused"}`}
            name="bandage"
            size={20}
            strokeWidth={2.2}
            className={isUsed ? "ui-tone-text-danger ui-boo-boo-bandage-used" : "ui-boo-boo-bandage-unused"}
          />
        ))}
      </div>
    </div>
  );
}

/** A 44px round icon button for the top bar (menu, sound). */
export function RoundIconButton({
  icon,
  accessibleLabel,
  onClick,
  isPressed,
  testIdentifier,
}: {
  readonly icon: IconName;
  readonly accessibleLabel: string;
  readonly onClick: () => void;
  readonly isPressed?: boolean;
  readonly testIdentifier?: string;
}) {
  return (
    <button
      type="button"
      className="ui-round-icon-button"
      aria-label={accessibleLabel}
      aria-pressed={isPressed}
      data-testid={testIdentifier}
      onClick={onClick}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

/**
 * Left column: something about Cyrus that needs attention now. Urgent ones pulse and get a
 * coral border; a meter shows how long until it becomes a boo-boo; a countdown shows seconds.
 */
export function AlertCard({
  icon,
  title,
  detail,
  tone,
  meterFraction,
  countdownText,
  testIdentifier,
}: {
  readonly icon: IconName;
  readonly title: string;
  readonly detail: string;
  readonly tone: AlertTone;
  readonly meterFraction?: number | undefined;
  readonly countdownText?: string | undefined;
  readonly testIdentifier?: string;
}) {
  return (
    <div className={`ui-panel ui-alert-card ui-alert-${tone}`} role="status" data-testid={testIdentifier}>
      <div className="ui-alert-icon-tile">
        <Icon name={icon} size={19} strokeWidth={2.4} />
      </div>
      <div className="ui-alert-body">
        <div className="ui-alert-heading">
          <span className="ui-alert-title">{title}</span>
          {countdownText && <span className="ui-alert-countdown">{countdownText}</span>}
        </div>
        <div className="ui-alert-detail">{detail}</div>
        {meterFraction !== undefined && (
          <div className="ui-meter ui-meter-thin">
            <div className="ui-meter-fill ui-alert-meter-fill" style={{ width: `${Math.min(1, meterFraction) * 100}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Right column: an Overcooked-style chore ticket on paper. The bottom bar is the time left. */
export function TaskTicket({
  icon,
  taskName,
  nextStationName,
  stepProgressText,
  timeFractionRemaining,
  rewardIcon,
  rewardName,
  isRunningOut,
  isPaused = false,
  sanityGainText,
  sanityLossText,
}: {
  readonly icon: IconName;
  readonly taskName: string;
  readonly nextStationName: string;
  readonly stepProgressText: string;
  readonly timeFractionRemaining: number;
  readonly rewardIcon: IconName;
  readonly rewardName: string;
  readonly isRunningOut: boolean;
  /** Its timer is stopped for a moment while the parent goes to Cyrus (crying, a dirty diaper). */
  readonly isPaused?: boolean;
  /** The stakes: "+10" sanity for finishing, "−10" for letting it run out. */
  readonly sanityGainText: string;
  readonly sanityLossText: string;
}) {
  return (
    <div
      className={`ui-task-ticket${isRunningOut && !isPaused ? " ui-task-ticket-running-out" : ""}${isPaused ? " ui-task-ticket-paused" : ""}`}
      data-testid="task-ticket"
    >
      <div className="ui-task-ticket-row">
        <div className="ui-task-ticket-icon-tile">
          <Icon name={icon} size={16} strokeWidth={2.2} />
        </div>
        <div className="ui-task-ticket-text">
          <div className="ui-task-ticket-name">{taskName}</div>
          <div className="ui-task-ticket-next">
            Next: <strong>{nextStationName}</strong> · {stepProgressText}
          </div>
        </div>
        <div className="ui-task-ticket-reward" title={`Earns ${rewardName}`}>
          <Icon name={rewardIcon} size={13} strokeWidth={2.4} label={`Earns ${rewardName}`} />
        </div>
      </div>
      {/* Every chore spells out what it does to the parent's sanity, both ways; while its timer
          is paused for Cyrus, that line says so instead. */}
      {isPaused ? (
        <div className="ui-task-ticket-paused-pill" data-testid="ticket-paused">
          Paused: go to Cyrus
        </div>
      ) : (
        <div className="ui-task-ticket-stakes" data-testid="ticket-stakes">
          <span className="ui-task-ticket-stake ui-task-ticket-stake-gain">
            <Icon name="heart" size={10} strokeWidth={3} />
            {sanityGainText} sanity
          </span>
          <span className="ui-task-ticket-stake ui-task-ticket-stake-loss">
            <Icon name="heart" size={10} strokeWidth={3} />
            {sanityLossText} if missed
          </span>
        </div>
      )}
      <div
        className={`ui-task-ticket-timer${timeFractionRemaining < 0.3 ? " ui-task-ticket-timer-low" : ""}`}
        style={{ width: `${Math.max(0, Math.min(1, timeFractionRemaining)) * 100}%` }}
      />
    </div>
  );
}

/**
 * The chore column: at most two tickets, oldest first, so it never reaches the action arc.
 * Any more show as a "+N" badge beside them. Cyrus's phone labels the column (the chores aren't his).
 */
/** Matches the CSS breakpoint for short screens (phones held sideways in a browser). */
const shortScreenMediaQuery = "(max-height: 400px)";

function subscribeToShortScreenChanges(onChange: () => void): () => void {
  const mediaQueryList = window.matchMedia(shortScreenMediaQuery);
  mediaQueryList.addEventListener("change", onChange);
  return () => mediaQueryList.removeEventListener("change", onChange);
}

/** True on short screens, where the chore column only has room for one ticket. */
export function useIsShortScreen(): boolean {
  return useSyncExternalStore(subscribeToShortScreenChanges, () => window.matchMedia(shortScreenMediaQuery).matches);
}

export function TicketColumn({
  tickets,
  heading,
}: {
  readonly tickets: readonly { readonly ticketKey: string | number; readonly ticket: ReactNode }[];
  readonly heading?: string;
}) {
  const maximumVisibleTickets = useIsShortScreen() ? 1 : 2;
  const hiddenTicketCount = Math.max(0, tickets.length - maximumVisibleTickets);
  return (
    <div className="ui-ticket-column" data-testid="ticket-column">
      {tickets.slice(0, maximumVisibleTickets).map(({ ticketKey, ticket }) => (
        <div key={ticketKey}>{ticket}</div>
      ))}
      {hiddenTicketCount > 0 && <div className="ui-ticket-column-more">+{hiddenTicketCount}</div>}
      {heading && (
        <div className={`ui-ticket-column-heading${hiddenTicketCount > 0 ? " ui-ticket-column-heading-low" : ""}`}>{heading}</div>
      )}
    </div>
  );
}

export type AbilityButtonState = "ready" | "highlight" | "cooldown" | "disabled" | "empty";

/**
 * One round button in the action arc: an ability (Cyrus) or Pick up / a power-up slot (parent).
 *  - ready: solid; tap it
 *  - highlight: ready, with a ring because the game wants you to notice it
 *  - cooldown: a dark sweep shrinking clockwise, with seconds left
 *  - disabled: faded, and the label says why ("Need cabinet")
 *  - empty: a dashed outline (an empty power-up slot)
 */
export function AbilityButton({
  icon,
  label,
  state,
  cooldownFractionRemaining = 0,
  cooldownSecondsText,
  quantity,
  keyboardKey,
  highlightRole,
  testIdentifier,
  onPress,
}: {
  readonly icon: IconName;
  readonly label: string | null;
  readonly state: AbilityButtonState;
  readonly cooldownFractionRemaining?: number;
  readonly cooldownSecondsText?: string;
  readonly quantity?: number | undefined;
  readonly keyboardKey?: string;
  readonly highlightRole?: PlayerRole;
  readonly testIdentifier?: string;
  readonly onPress?: () => void;
}) {
  const highlightClass = state === "highlight" && highlightRole ? ` ui-ring-${highlightRole}` : "";
  return (
    <button
      type="button"
      className={`ui-ability-button ui-ability-button-${state}${highlightClass}`}
      aria-label={label ?? "Empty slot"}
      aria-disabled={state === "disabled" || state === "empty" || state === "cooldown"}
      data-testid={testIdentifier}
      onPointerDown={(pointerEvent) => {
        // pointerdown, not click: fires the moment a thumb lands.
        pointerEvent.preventDefault();
        if (state === "ready" || state === "highlight") {
          onPress?.();
        }
      }}
    >
      <Icon name={icon} size={22} strokeWidth={2.2} />
      {label && <span className="ui-ability-button-label">{label}</span>}
      {state === "cooldown" && (
        <span
          className="ui-ability-button-cooldown-sweep"
          style={{ "--ui-cooldown-degrees": `${Math.min(1, cooldownFractionRemaining) * 360}deg` } as CSSProperties}
        >
          {cooldownSecondsText}
        </span>
      )}
      {quantity !== undefined && quantity > 0 && (
        <span key={quantity} className="ui-quantity-badge">
          ×{quantity}
        </span>
      )}
      {keyboardKey && <kbd className="ui-keyboard-hint">{keyboardKey}</kbd>}
    </button>
  );
}

export type ActionButtonState = "ready" | "emergency" | "idle";

/**
 * The big round context button: whatever is in reach ("Soothe", "Put away", "Fish it out!").
 * Role-coloured when ready, coral and ringed in an emergency, a faint dashed outline when
 * nothing is in reach. One tap does it: timed actions start on a tap and are stopped by
 * another (the button reads "Stop" while one is going).
 */
export function ActionButton({
  playerRole: role,
  icon,
  label,
  state,
  keyboardKey,
  testIdentifier,
  onPressStart,
}: {
  readonly playerRole: PlayerRole;
  readonly icon: IconName;
  readonly label: string;
  readonly state: ActionButtonState;
  readonly keyboardKey?: string;
  readonly testIdentifier?: string;
  readonly onPressStart?: () => void;
}) {
  return (
    <button
      type="button"
      className={`ui-action-button ui-action-button-${state} ui-role-${role}`}
      data-testid={testIdentifier}
      onPointerDown={(pointerEvent: ReactPointerEvent<HTMLButtonElement>) => {
        // Act on touch-down (no waiting for the finger to lift): the game feels quicker.
        pointerEvent.preventDefault();
        onPressStart?.();
      }}
    >
      <Icon name={icon} size={32} strokeWidth={2.3} />
      <span className="ui-action-button-label">{label}</span>
      {keyboardKey && <kbd className="ui-keyboard-hint ui-keyboard-hint-side">{keyboardKey}</kbd>}
    </button>
  );
}

/**
 * Where the four ability buttons sit around the action button: 112px from its centre, fanned
 * from just below "left" (-8°) to just past "straight up" (101°), 36° apart. That's the path a
 * right thumb sweeps, with 8px between buttons and at least 16px to the screen edge.
 * Offsets are the button centre's distance in from the arc's right and bottom edges.
 */
const arcButtonAnglesInDegrees = [-8, 28.4, 64.8, 101.2];
const actionButtonCentreInsetInPixels = 54;
const arcRadiusInPixels = 112;
export const arcButtonCentreOffsets = arcButtonAnglesInDegrees.map((angleInDegrees) => {
  const angleInRadians = (angleInDegrees * Math.PI) / 180;
  return {
    fromRight: Math.round(actionButtonCentreInsetInPixels + arcRadiusInPixels * Math.cos(angleInRadians)),
    fromBottom: Math.round(actionButtonCentreInsetInPixels + arcRadiusInPixels * Math.sin(angleInRadians)),
  };
});

/** Bottom-right thumb cluster: the action button in the corner and up to four ability buttons around it. */
export function ActionArc({
  actionButton,
  abilityButtons,
}: {
  readonly actionButton: ReactNode;
  readonly abilityButtons: readonly { readonly buttonKey: string; readonly button: ReactNode }[];
}) {
  return (
    <div className="ui-action-arc" data-testid="action-bar">
      <div className="ui-action-arc-main">{actionButton}</div>
      {abilityButtons.slice(0, arcButtonCentreOffsets.length).map(({ buttonKey, button }, buttonIndex) => {
        const centreOffset = arcButtonCentreOffsets[buttonIndex];
        return (
          <div
            key={buttonKey}
            className="ui-action-arc-slot"
            style={{ right: `${(centreOffset?.fromRight ?? 0) - 31}px`, bottom: `${(centreOffset?.fromBottom ?? 0) - 31}px` }}
          >
            {button}
          </div>
        );
      })}
    </div>
  );
}

/** The stick's look. At rest: a dashed ring saying "drag to move". In use: a solid knob. */
export function JoystickRing({
  isActive,
  knobOffsetInPixels,
}: {
  readonly isActive: boolean;
  readonly knobOffsetInPixels: { readonly x: number; readonly y: number };
}) {
  return (
    <div className={`ui-joystick${isActive ? " ui-joystick-active" : ""}`} aria-hidden="true">
      <div className="ui-joystick-ring">
        <div
          className="ui-joystick-knob"
          style={{ transform: `translate(${knobOffsetInPixels.x}px, ${knobOffsetInPixels.y}px)` }}
        />
      </div>
      {!isActive && <span className="ui-joystick-hint">Drag to move</span>}
    </div>
  );
}

/** "What just happened": one at a time, bottom-centre. Pass a new key per happening to replay the fade. */
export function Toast({ icon, text, tone }: { readonly icon: IconName; readonly text: string; readonly tone?: AlertTone }) {
  return (
    <div className="ui-panel ui-pill ui-toast" role="status">
      <Icon name={icon} size={15} strokeWidth={2.4} className={tone ? `ui-alert-tone-text-${tone}` : undefined} />
      <span>{text}</span>
    </div>
  );
}

/**
 * The small labelled bar that floats over a character's head while something fills up
 * ("Chopping", "Escaping"). The screen positions it every frame (transform) and sets the fill
 * through the --ui-progress-fraction custom property, so it never re-renders while moving.
 */
export function ProgressOverHead({
  playerRole,
  barRef,
}: {
  readonly playerRole: PlayerRole;
  /** The screen also sets data-danger on this element for coral, pulsing danger bars (Wobbling!, Chewing!). */
  readonly barRef: (barElement: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={barRef} className={`ui-progress-over-head ui-role-${playerRole}`} data-testid={`progress-over-${playerRole}`}>
      <span className="ui-progress-over-head-label" data-progress-label />
      <div className="ui-progress-over-head-track">
        <div className="ui-progress-over-head-fill" />
      </div>
    </div>
  );
}

/** The big centre message (tidy-up rush, "Cyrus woke up!"): a headline over a chip with a timer. */
export function CenterBanner({
  headline,
  chipIcon,
  chipText,
  chipTimerText,
  testIdentifier,
}: {
  readonly headline: string;
  readonly chipIcon: IconName;
  readonly chipText: string;
  readonly chipTimerText?: string;
  readonly testIdentifier?: string;
}) {
  return (
    <div className="ui-center-banner" data-testid={testIdentifier}>
      <div className="ui-center-banner-headline">{headline}</div>
      <div className="ui-panel ui-pill ui-center-banner-chip">
        <Icon name={chipIcon} size={18} strokeWidth={2.4} className="ui-tone-text-good" />
        <span>{chipText}</span>
        {chipTimerText && <span className="ui-center-banner-timer">{chipTimerText}</span>}
      </div>
    </div>
  );
}

/**
 * "+10 Chore done" / "−10 Chore missed" floating up beside the sanity bar, so a jump in the
 * bar is always explained. Pass a fresh key for each change to replay the float.
 */
export function SanityChangePopUp({
  amountText,
  reasonText,
  isGain,
}: {
  readonly amountText: string;
  readonly reasonText: string;
  readonly isGain: boolean;
}) {
  return (
    <div
      className={`ui-sanity-change-pop-up ${isGain ? "ui-sanity-change-pop-up-gain" : "ui-sanity-change-pop-up-loss"}`}
      data-testid="sanity-change-pop-up"
      role="status"
    >
      <Icon name="heart" size={13} strokeWidth={2.6} />
      <span className="ui-sanity-change-pop-up-amount">{amountText}</span>
      <span className="ui-sanity-change-pop-up-reason">{reasonText}</span>
    </div>
  );
}

/**
 * A wayfinding marker drawn over the scene: a label chip with a little pointer, which the
 * screen moves every frame. When the target is off-screen the screen pins it to the edge and
 * turns the pointer into an arrow towards the target (data-off-screen and --ui-arrow-angle).
 */
export function WayfindingMarker({
  label,
  tone,
  markerRef,
}: {
  readonly label: string;
  readonly tone: "danger" | "home" | "chore";
  readonly markerRef: (markerElement: HTMLDivElement | null) => void;
}) {
  return (
    <div ref={markerRef} className={`ui-wayfinding-marker ui-wayfinding-tone-${tone}`} data-testid={`wayfinding-${tone}`}>
      <span className="ui-wayfinding-label">{label}</span>
      <span className="ui-wayfinding-pointer" aria-hidden="true" />
    </div>
  );
}
