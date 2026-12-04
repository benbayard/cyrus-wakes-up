import {
  type AvailableInteraction,
  type CyrusAbility,
  type CyrusAbilityStatus,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  getCyrusAbilityStatuses,
  getPowerUpSlotStatuses,
  type PlayerRole,
  type PowerUpSlotStatus,
  type PowerUpType,
} from "@cyrus/shared/game-rules";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  sendCyrusAbility,
  sendInteractionRequest,
  sendStartHoldingInteraction,
  sendStopHoldingInteraction,
  sendUsePowerUp,
} from "../network/game-room-connection.ts";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";
import "./action-buttons.css";

/**
 * The right-thumb cluster: one big context button plus four round ability buttons in an
 * arc around it, as in the mockup the user approved.
 *
 *   Keyboard   Cyrus            Parent
 *   E          context button   context button (hold for hold-to-fill actions)
 *   Space      Cry              Pick up / Put down / Rescue
 *   1          Soil diaper      Power-up slot 1
 *   2          Gremlin mode     Power-up slot 2
 *   3          Wriggle          Power-up slot 3
 *
 * Every button keeps its place even when unusable (greyed out) so nothing moves under a thumb.
 */

const keyboardKeysByButtonPosition = [
  { keyCode: "Space", keyLabel: "Space" },
  { keyCode: "Digit1", keyLabel: "1" },
  { keyCode: "Digit2", keyLabel: "2" },
  { keyCode: "Digit3", keyLabel: "3" },
] as const;
const contextButtonKeyboardKey = { keyCode: "KeyE", keyLabel: "E" } as const;
/** How often a held-down context button checks whether its hold needs restarting (≥ 2 snapshots). */
const resumeHoldCheckIntervalInMilliseconds = 250;
/** After sending a hold start, wait this long for the server to confirm before trying again. */
const resumeHoldGraceInMilliseconds = 1_200;

/** The parent's power-up slots are fixed places on screen (keys 1, 2, 3), so each has a stable name. */
const powerUpSlotNames = Array.from(
  { length: gameTuning.parentPowerUpSlotCount },
  (_unused, slotIndex) => `power-up-slot-${slotIndex + 1}`,
);

/** How often the buttons re-check what's in reach (they use this phone's own position, so they react instantly). */
const availabilityRefreshIntervalInMilliseconds = 120;

const cyrusAbilityIcons: Readonly<Record<CyrusAbility, string>> = {
  cry: "😭",
  soilDiaper: "💩",
  gremlinMode: "🦖",
  wriggle: "🌀",
};

const powerUpDisplay: Readonly<Record<PowerUpType, { readonly icon: string; readonly shortName: string }>> = {
  cabinetLock: { icon: "🔒", shortName: "Lock" },
  drawerLatch: { icon: "🗝️", shortName: "Latch" },
  pacifier: { icon: "🍼", shortName: "Paci" },
  babyGate: { icon: "🚧", shortName: "Gate" },
  playpen: { icon: "🧺", shortName: "Pen" },
  highChair: { icon: "🪑", shortName: "Chair" },
  squeakyToy: { icon: "🦆", shortName: "Squeak" },
  fancyCoffee: { icon: "☕", shortName: "Coffee" },
};

/** What the current game state looks like from this phone, with this phone's up-to-the-moment position. */
function getGameStateFromThisPhonesPointOfView(myRole: PlayerRole): GameState | null {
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

function getBestInteractionForSlot(
  myRole: PlayerRole,
  inputSlot: AvailableInteraction["inputSlot"],
): AvailableInteraction | null {
  return getInteractionsAvailableToThisPhone(myRole).find((interaction) => interaction.inputSlot === inputSlot) ?? null;
}

/** Re-reads `computeValue` a few times a second, re-rendering only when its comparison key changes. */
function usePolledValue<ValueType>(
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

const describeInteraction = (interaction: AvailableInteraction | null) =>
  interaction ? `${interaction.action}:${interaction.targetIdentifier}:${interaction.buttonLabel}` : "none";

/**
 * Presses an interaction: a tap for ordinary ones, or start holding for hold-to-fill ones.
 * Returns whether a hold was started (so releasing the button/key knows to stop it).
 */
function pressInteraction(interaction: AvailableInteraction | null): boolean {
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

/** Press the context button for whatever it currently shows (used by the E key and the test driver). */
export function pressContextButtonForRole(myRole: PlayerRole): AvailableInteraction | null {
  const bestInteraction = getBestInteractionForSlot(myRole, "contextButton");
  pressInteraction(bestInteraction);
  return bestInteraction;
}

export function ActionBar({ myRole }: { readonly myRole: PlayerRole }) {
  return (
    <div className="action-bar" data-testid="action-bar">
      <ContextButton myRole={myRole} />
      {myRole === "cyrus" ? <CyrusAbilityButtons /> : <ParentAbilityButtons />}
    </div>
  );
}

function ContextButton({ myRole }: { readonly myRole: PlayerRole }) {
  const bestInteraction = usePolledValue(() => getBestInteractionForSlot(myRole, "contextButton"), describeInteraction);
  const isHoldingRef = useRef(false);
  /** True while the finger (or E) is down, whether or not a hold actually started. */
  const isButtonDownRef = useRef(false);
  const lastHoldStartSentAtRef = useRef(0);

  const startPress = () => {
    isButtonDownRef.current = true;
    lastHoldStartSentAtRef.current = performance.now();
    isHoldingRef.current = pressInteraction(getBestInteractionForSlot(myRole, "contextButton"));
  };
  const endPress = () => {
    isButtonDownRef.current = false;
    if (isHoldingRef.current) {
      sendStopHoldingInteraction();
      isHoldingRef.current = false;
    }
  };

  // Keep holding through hiccups: if the button is still down but the server isn't counting a
  // hold (you pressed before you were in reach, drifted out and back, or Cyrus's cry broke it
  // off), start the hold again as soon as a hold action is in reach. Taps are never repeated.
  useEffect(() => {
    const resumeTimer = setInterval(() => {
      if (!isButtonDownRef.current || myRole !== "parent") {
        return;
      }
      const serverIsCountingAHold = useGameClientStore.getState().latestGameState?.parentStatus.heldInteraction != null;
      const interactionInReach = getBestInteractionForSlot(myRole, "contextButton");
      // Give the server time to answer the last start (a round trip plus a snapshot) before
      // sending another, or a slow connection would keep restarting the hold from zero.
      const hasRecentlySentAStart = performance.now() - lastHoldStartSentAtRef.current < resumeHoldGraceInMilliseconds;
      const isHoldAction =
        interactionInReach?.holdDurationInMilliseconds != null && interactionInReach.holdDurationInMilliseconds > 0;
      if (!serverIsCountingAHold && !hasRecentlySentAStart && isHoldAction) {
        lastHoldStartSentAtRef.current = performance.now();
        isHoldingRef.current = pressInteraction(interactionInReach);
      }
    }, resumeHoldCheckIntervalInMilliseconds);
    return () => clearInterval(resumeTimer);
  }, [myRole]);

  // Keyboard: E presses (and, for hold actions, holds) the context button. Auto-repeat is ignored.
  useEffect(() => {
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.code === contextButtonKeyboardKey.keyCode && !keyboardEvent.repeat) {
        startPress();
      }
    };
    const handleKeyUp = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.code === contextButtonKeyboardKey.keyCode) {
        endPress();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  });

  const isEmergency = bestInteraction?.priority === 0;

  return (
    <button
      type="button"
      data-testid="context-button"
      className={`context-button${bestInteraction ? "" : " action-button-unavailable"}${isEmergency ? " context-button-emergency" : ""}`}
      onPointerDown={(pointerEvent) => {
        // pointerdown, not click: fires immediately on phones, and lets us detect holding.
        pointerEvent.preventDefault();
        pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
        startPress();
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
    >
      {/* Hold progress is drawn over the character in the 3D scene (ProgressBarAboveCharacter), not here. */}
      <span className="context-button-label">{bestInteraction ? bestInteraction.buttonLabel : "Nothing in reach"}</span>
      <kbd className="keyboard-hint">{contextButtonKeyboardKey.keyLabel}</kbd>
    </button>
  );
}

/** A ring drawn with a conic gradient; `fraction` 0–1 of it is filled. */
function ProgressRing({ fraction, className }: { readonly fraction: number; readonly className: string }) {
  const clampedFraction = Math.min(1, Math.max(0, fraction));
  return <span className={className} style={{ ["--ring-fraction" as string]: `${clampedFraction * 360}deg` }} />;
}

function AbilityButton(props: {
  readonly positionIndex: number;
  readonly icon: string;
  readonly label: string;
  readonly isUsableNow: boolean;
  /** Fraction of the cooldown still to go (0 = ready). Drawn as a shrinking ring. */
  readonly cooldownFractionRemaining: number;
  readonly quantityBadge?: number | undefined;
  readonly isEmergency?: boolean;
  /** An empty power-up slot: drawn as a faint dashed outline so it doesn't compete for attention. */
  readonly isEmptySlot?: boolean;
  readonly testIdentifier: string;
  readonly onPress: () => void;
}) {
  const keyboardKey = keyboardKeysByButtonPosition[props.positionIndex];
  return (
    <button
      type="button"
      data-testid={props.testIdentifier}
      className={`ability-button ability-button-position-${props.positionIndex}${props.isUsableNow ? "" : " action-button-unavailable"}${
        props.isEmergency ? " context-button-emergency" : ""
      }${props.isEmptySlot ? " ability-button-empty" : ""}`}
      onPointerDown={(pointerEvent) => {
        pointerEvent.preventDefault();
        if (props.isUsableNow) {
          props.onPress();
        }
      }}
    >
      {props.cooldownFractionRemaining > 0 && (
        <ProgressRing fraction={props.cooldownFractionRemaining} className="cooldown-ring" />
      )}
      <span className="ability-button-icon" aria-hidden="true">
        {props.icon}
      </span>
      <span className="ability-button-label">{props.label}</span>
      {props.quantityBadge !== undefined && <span className="quantity-badge">×{props.quantityBadge}</span>}
      {keyboardKey && <kbd className="keyboard-hint">{keyboardKey.keyLabel}</kbd>}
    </button>
  );
}

/** Listens for Space / 1 / 2 / 3 and calls the matching handler (index 0–3). */
function useAbilityKeyboardKeys(pressAbilityAtPosition: (positionIndex: number) => void) {
  const pressAbilityRef = useRef(pressAbilityAtPosition);
  pressAbilityRef.current = pressAbilityAtPosition;
  useEffect(() => {
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      const positionIndex = keyboardKeysByButtonPosition.findIndex((keyboardKey) => keyboardKey.keyCode === keyboardEvent.code);
      if (positionIndex >= 0 && !keyboardEvent.repeat) {
        // Space would otherwise scroll the page or "click" whatever button has focus.
        keyboardEvent.preventDefault();
        pressAbilityRef.current(positionIndex);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}

function CyrusAbilityButtons() {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const abilityStatuses: CyrusAbilityStatus[] = latestGameState ? getCyrusAbilityStatuses(latestGameState) : [];

  useAbilityKeyboardKeys((positionIndex) => {
    const currentGameState = useGameClientStore.getState().latestGameState;
    const abilityStatus = currentGameState ? getCyrusAbilityStatuses(currentGameState)[positionIndex] : undefined;
    if (abilityStatus?.isUsableNow) {
      sendCyrusAbility(abilityStatus.ability);
    }
  });

  return (
    <>
      {abilityStatuses.map((abilityStatus, positionIndex) => (
        <AbilityButton
          key={abilityStatus.ability}
          positionIndex={positionIndex}
          icon={cyrusAbilityIcons[abilityStatus.ability]}
          label={
            abilityStatus.isUsableNow ? abilityStatus.buttonLabel : (abilityStatus.reasonUnavailable ?? abilityStatus.buttonLabel)
          }
          isUsableNow={abilityStatus.isUsableNow}
          cooldownFractionRemaining={
            abilityStatus.cooldownTotalMilliseconds > 0
              ? abilityStatus.cooldownMillisecondsRemaining / abilityStatus.cooldownTotalMilliseconds
              : 0
          }
          testIdentifier={`ability-button-${abilityStatus.ability}`}
          onPress={() => sendCyrusAbility(abilityStatus.ability)}
        />
      ))}
    </>
  );
}

const describePowerUpSlotStatuses = (slotStatuses: PowerUpSlotStatus[]) =>
  slotStatuses
    .map((slotStatus) => `${slotStatus.powerUpType}:${slotStatus.quantity}:${slotStatus.isUsableNow}:${slotStatus.hint}`)
    .join("|");

function ParentAbilityButtons() {
  const pickUpInteraction = usePolledValue(() => getBestInteractionForSlot("parent", "pickUpButton"), describeInteraction);
  const pickUpCooldownMillisecondsRemaining = useGameClientStore(
    (state) => state.latestGameState?.parentStatus.pickUpCooldownMillisecondsRemaining ?? 0,
  );
  // Power-ups like locks and the pacifier depend on what's in reach, so they're checked from this phone's position.
  const powerUpSlotStatuses = usePolledValue(() => {
    const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView("parent");
    return gameStateFromThisPhone ? getPowerUpSlotStatuses(gameStateFromThisPhone) : [];
  }, describePowerUpSlotStatuses);

  useAbilityKeyboardKeys((positionIndex) => {
    if (positionIndex === 0) {
      pressInteraction(getBestInteractionForSlot("parent", "pickUpButton"));
      return;
    }
    // Keys 1, 2, 3 are power-up slots 0, 1, 2. The server double-checks they can be used.
    sendUsePowerUp(positionIndex - 1);
  });

  const powerUpSlotButtons: ReactNode[] = powerUpSlotNames.map((powerUpSlotName, slotIndex) => {
    const slotStatus = powerUpSlotStatuses[slotIndex];
    const display = slotStatus?.powerUpType ? powerUpDisplay[slotStatus.powerUpType] : null;
    return (
      <AbilityButton
        key={powerUpSlotName}
        positionIndex={slotIndex + 1}
        icon={display?.icon ?? "◌"}
        // Usable: the item's name. Not usable: why not ("Find a cabinet", "Pick Cyrus up first").
        label={display && slotStatus?.isUsableNow ? display.shortName : (slotStatus?.hint ?? "Empty")}
        isUsableNow={slotStatus?.isUsableNow ?? false}
        isEmptySlot={!slotStatus?.powerUpType}
        cooldownFractionRemaining={0}
        quantityBadge={slotStatus?.powerUpType ? slotStatus.quantity : undefined}
        testIdentifier={powerUpSlotName}
        onPress={() => sendUsePowerUp(slotIndex)}
      />
    );
  });

  return (
    <>
      <AbilityButton
        positionIndex={0}
        icon="🤲"
        label={pickUpInteraction?.buttonLabel ?? "Pick up"}
        isUsableNow={pickUpInteraction !== null}
        isEmergency={pickUpInteraction?.priority === 0}
        cooldownFractionRemaining={pickUpCooldownMillisecondsRemaining / gameTuning.parentPickUpCooldownInMilliseconds}
        testIdentifier="pick-up-button"
        onPress={() => pressInteraction(getBestInteractionForSlot("parent", "pickUpButton"))}
      />
      {powerUpSlotButtons}
    </>
  );
}
