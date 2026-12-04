import type { PlayerRole } from "@cyrus/shared/game-rules";
import { type CSSProperties, type ReactNode, useState } from "react";
import { Icon, type IconName } from "./Icon.tsx";
import "./menu-components.css";

/*
 * The menus (home, matchmaking, party code, role intro, results, connection trouble), as
 * presentational pieces. Like the HUD pieces they take plain values, so the UI gallery can show
 * every one of them without a server.
 */

export type ButtonTone = "parent" | "cyrus" | "gold";

/** A full screen behind every menu: the apartment, blurred and darkened, so menus feel like the game. */
export function MenuBackdrop({
  children,
  dimness = "normal",
}: {
  readonly children: ReactNode;
  readonly dimness?: "normal" | "dark";
}) {
  return (
    <div className={`ui-menu-backdrop ui-menu-backdrop-${dimness}`}>
      <div className="ui-menu-backdrop-content">{children}</div>
    </div>
  );
}

/** The dark rounded card that holds a menu's content. */
export function MenuCard({
  children,
  width = 360,
  testIdentifier,
}: {
  readonly children: ReactNode;
  readonly width?: number;
  readonly testIdentifier?: string;
}) {
  return (
    <div className="ui-menu-card" style={{ width }} data-testid={testIdentifier}>
      {children}
    </div>
  );
}

/** The one main thing to do on a screen ("Find a game", "Rematch"). */
export function BigButton({
  label,
  icon,
  tone = "cyrus",
  onClick,
  isDisabled,
  testIdentifier,
  isFullWidth = true,
}: {
  readonly label: string;
  readonly icon?: IconName;
  readonly tone?: ButtonTone;
  readonly onClick?: () => void;
  readonly isDisabled?: boolean;
  readonly testIdentifier?: string;
  readonly isFullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      className={`ui-big-button ui-tone-${tone}${isFullWidth ? " ui-full-width" : ""}`}
      disabled={isDisabled}
      data-testid={testIdentifier}
      onClick={onClick}
    >
      {label}
      {icon && <Icon name={icon} size={20} strokeWidth={2.4} />}
    </button>
  );
}

/** A secondary action: outlined, quieter ("Cancel", "Host a party"). */
export function QuietButton({
  label,
  icon,
  onClick,
  testIdentifier,
  isFullWidth = false,
}: {
  readonly label: string;
  readonly icon?: IconName;
  readonly onClick?: () => void;
  readonly testIdentifier?: string;
  readonly isFullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      className={`ui-quiet-button${isFullWidth ? " ui-full-width" : ""}`}
      data-testid={testIdentifier}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={18} strokeWidth={2.2} />}
      {label}
    </button>
  );
}

/** A small uppercase label over a field or group. Renders a real <label> when it names a field. */
export function FieldLabel({ text, forFieldId }: { readonly text: string; readonly forFieldId?: string }) {
  return forFieldId ? (
    <label className="ui-field-label" htmlFor={forFieldId}>
      {text}
    </label>
  ) : (
    <span className="ui-field-label">{text}</span>
  );
}

export function TextField({
  fieldId,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  isCode = false,
}: {
  readonly fieldId: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (newValue: string) => void;
  readonly placeholder?: string;
  readonly maxLength?: number;
  /** Party codes: capitals, spaced out, no autocorrect. */
  readonly isCode?: boolean;
}) {
  return (
    <div className="ui-field">
      <FieldLabel text={label} forFieldId={fieldId} />
      <input
        id={fieldId}
        className={`ui-text-field${isCode ? " ui-text-field-code" : ""}`}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoCapitalize={isCode ? "characters" : "words"}
        autoCorrect="off"
        spellCheck={false}
        onChange={(changeEvent) => onChange(isCode ? changeEvent.target.value.toUpperCase() : changeEvent.target.value)}
      />
    </div>
  );
}

/** A row of mutually exclusive choices ("Parent / Cyrus / Either"). The chosen one fills with its colour. */
export function SegmentedControl<OptionValue extends string>({
  label,
  options,
  selectedValue,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly { readonly value: OptionValue; readonly label: string; readonly tone: ButtonTone }[];
  readonly selectedValue: OptionValue;
  readonly onChange: (newValue: OptionValue) => void;
}) {
  return (
    <div className="ui-field">
      <FieldLabel text={label} />
      <fieldset className="ui-segmented-control">
        <legend className="ui-visually-hidden">{label}</legend>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === selectedValue}
            className={`ui-segment ui-tone-${option.tone}${option.value === selectedValue ? " ui-segment-selected" : ""}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

/** A thin rule with words in the middle ("or play with someone here"). */
export function DividerWithText({ text }: { readonly text: string }) {
  return (
    <div className="ui-divider-with-text">
      <span />
      {text}
      <span />
    </div>
  );
}

/** The wordmark: a gold "A 1st birthday game" tag, "Cyrus" big in tangerine, "wakes up" under it. */
export function LogoLockup({ scale }: { readonly scale?: number }) {
  // Size comes from --ui-logo-size (68px by default), so a screen's CSS can resize it too.
  const sizeStyle = scale === undefined ? undefined : ({ "--ui-logo-size": `${scale * 68}px` } as CSSProperties);
  return (
    <div className="ui-logo" style={sizeStyle}>
      <span className="ui-logo-tag">A 1st birthday game</span>
      <span className="ui-logo-name">Cyrus</span>
      <span className="ui-logo-subtitle">wakes up</span>
    </div>
  );
}

/** A round role badge: the parent in sky blue, Cyrus in tangerine; a dashed "?" while searching. */
export function AvatarDisc({
  playerRole: role,
  sizeInPixels = 64,
  isSearching = false,
}: {
  readonly playerRole: PlayerRole | null;
  readonly sizeInPixels?: number;
  readonly isSearching?: boolean;
}) {
  if (isSearching || role === null) {
    return (
      <div className="ui-avatar-disc-large ui-avatar-disc-searching" style={{ width: sizeInPixels, height: sizeInPixels }}>
        ?
      </div>
    );
  }
  return (
    <div className={`ui-avatar-disc-large ui-role-${role}`} style={{ width: sizeInPixels, height: sizeInPixels }}>
      <Icon name={role === "parent" ? "parent" : "baby"} size={Math.round(sizeInPixels * 0.5)} strokeWidth={2.2} />
    </div>
  );
}

/** Three animated dots: "still looking". */
export function SearchingDots() {
  return (
    <div className="ui-searching-dots" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}

export type GoalTone = "danger" | "good" | "gold" | "parent" | "cyrus";

/** One line of "how to win": a coloured icon tile, a short title, a one-line explanation. */
export function GoalRow({
  icon,
  tone,
  title,
  detail,
}: {
  readonly icon: IconName;
  readonly tone: GoalTone;
  readonly title: string;
  readonly detail: string;
}) {
  return (
    <div className="ui-goal-row">
      <div className={`ui-goal-icon ui-goal-icon-${tone}`}>
        <Icon name={icon} size={20} strokeWidth={2.4} />
      </div>
      <div>
        <div className="ui-goal-title">{title}</div>
        <div className="ui-goal-detail">{detail}</div>
      </div>
    </div>
  );
}

/** A number with a caption, for the result card ("2/3 boo-boos"). */
export function StatBlock({ value, caption }: { readonly value: string; readonly caption: string }) {
  return (
    <div className="ui-stat-block">
      <span className="ui-stat-value">{value}</span>
      <span className="ui-stat-caption">{caption}</span>
    </div>
  );
}

/** Stable names for the tile slots (codes can repeat letters, so letters can't be keys). */
const codeTileSlotNames = ["first-letter", "second-letter", "third-letter", "fourth-letter", "fifth-letter", "sixth-letter"];

/** The party code as big paper tiles, one letter each. */
export function CodeTiles({ code }: { readonly code: string }) {
  return (
    <div className="ui-code-tiles" role="img" aria-label={`Party code ${code.split("").join(" ")}`} data-testid="party-code">
      {code.split("").map((letter, letterPosition) => (
        <span key={codeTileSlotNames[letterPosition] ?? letter} className="ui-code-tile">
          {letter}
        </span>
      ))}
    </div>
  );
}

/** A coloured dot with a line of status text ("Waiting for player 2"). */
export function StatusLine({ tone, text }: { readonly tone: "good" | "gold" | "danger"; readonly text: string }) {
  return (
    <div className="ui-status-line">
      <span className={`ui-status-dot ui-status-dot-${tone}`} />
      {text}
    </div>
  );
}

/**
 * The role intro before a round: the role's colour panel on the left (who you are, who you're
 * playing), "How to win" on the right, and a ready button.
 */
export function RoleIntroLayout({
  playerRole: role,
  heading,
  opponentLine,
  footnote,
  goals,
  readyButton,
  readyCaption,
}: {
  readonly playerRole: PlayerRole;
  readonly heading: string;
  readonly opponentLine: string;
  readonly footnote: string;
  readonly goals: ReactNode;
  readonly readyButton: ReactNode;
  readonly readyCaption: ReactNode;
}) {
  return (
    <div className={`ui-role-intro ui-role-${role}`} data-testid="role-intro">
      <div className="ui-role-intro-panel">
        <div className="ui-role-intro-identity">
          <div className="ui-role-intro-avatar">
            <Icon name={role === "parent" ? "parent" : "baby"} size={38} strokeWidth={2.2} />
          </div>
          <div className="ui-role-intro-heading">{heading}</div>
          <div className="ui-role-intro-opponent">{opponentLine}</div>
        </div>
        <div className="ui-role-intro-footnote">{footnote}</div>
      </div>
      <div className="ui-role-intro-details">
        <div className="ui-role-intro-goals">
          <FieldLabel text="How to win" />
          {goals}
        </div>
        <div className="ui-role-intro-ready">
          {readyButton}
          <span className="ui-role-intro-ready-caption">{readyCaption}</span>
        </div>
      </div>
    </div>
  );
}

/** The top of the result card: a role-coloured band when you won, a quiet one when you didn't. */
export function ResultHeader({
  playerRole: role,
  hasWon,
  title,
  reason,
}: {
  readonly playerRole: PlayerRole;
  readonly hasWon: boolean;
  readonly title: string;
  readonly reason: string;
}) {
  return (
    <div className={`ui-result-header ${hasWon ? `ui-result-header-won ui-role-${role}` : "ui-result-header-lost"}`}>
      <Icon name={hasWon ? "sparkle" : "moon"} size={28} strokeWidth={2.3} />
      <div>
        <div className="ui-result-title">{title}</div>
        <div className="ui-result-reason">{reason}</div>
      </div>
    </div>
  );
}

/** A card about connection trouble: an icon, what's going on, and a countdown bar. */
export function ConnectionNotice({
  title,
  detail,
  countdownFraction,
}: {
  readonly title: string;
  readonly detail: ReactNode;
  readonly countdownFraction?: number;
}) {
  return (
    <div className="ui-connection-notice">
      <div className="ui-connection-icon">
        <Icon name="wifi-off" size={26} strokeWidth={2.2} />
      </div>
      <div className="ui-connection-text">
        <div className="ui-connection-title">{title}</div>
        <div className="ui-connection-detail">{detail}</div>
        {countdownFraction !== undefined && (
          <div className="ui-connection-meter">
            <div style={{ width: `${Math.max(0, Math.min(1, countdownFraction)) * 100}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}

/** A coral bar at the bottom for something that went wrong ("Couldn't reach the game server"). */
export function ErrorToast({ text }: { readonly text: string }) {
  return (
    <div className="ui-error-toast" role="alert" data-testid="error-toast">
      <Icon name="alert" size={16} strokeWidth={2.4} />
      {text}
    </div>
  );
}

const confettiColours = [
  "var(--ui-parent-sky)",
  "var(--ui-cyrus-tangerine)",
  "var(--ui-reward-gold)",
  "var(--ui-good-mint)",
  "var(--ui-danger-coral)",
  "var(--ui-paper)",
];
const confettiPieceCount = 42;

/**
 * A burst of falling confetti for a win. Each piece gets its own spot, colour, size, delay and
 * spin once (kept stable for the card's life), then CSS does the falling.
 */
export function ConfettiBurst() {
  const [confettiPieces] = useState(() =>
    Array.from({ length: confettiPieceCount }, (_unused, pieceNumber) => ({
      pieceKey: `confetti-${pieceNumber}`,
      style: {
        left: `${Math.random() * 100}%`,
        background: confettiColours[pieceNumber % confettiColours.length],
        width: `${6 + Math.random() * 6}px`,
        height: `${10 + Math.random() * 8}px`,
        animationDelay: `${Math.random() * 0.6}s`,
        animationDuration: `${2.2 + Math.random() * 1.6}s`,
        "--ui-confetti-spin": `${(Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540)}deg`,
        "--ui-confetti-drift": `${(Math.random() * 2 - 1) * 60}px`,
      } as CSSProperties,
    })),
  );
  return (
    <div className="ui-confetti" aria-hidden="true">
      {confettiPieces.map((confettiPiece) => (
        <span key={confettiPiece.pieceKey} className="ui-confetti-piece" style={confettiPiece.style} />
      ))}
    </div>
  );
}
