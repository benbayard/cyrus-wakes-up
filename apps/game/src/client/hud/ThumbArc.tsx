import { getCyrusAbilityStatuses, type PlayerRole } from "@cyrus/shared/game-rules";
import {
  type AbilityButtonView,
  describeActionButton,
  describeCyrusAbilityButtons,
  describeParentArcButtons,
} from "@cyrus/shared/hud-view";
import { useEffect, useRef } from "react";
import { sendCyrusAbility, sendStopHoldingInteraction, sendUsePowerUp } from "../network/game-room-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";
import { AbilityButton, ActionArc, ActionButton } from "../ui/index.ts";
import {
  getBestInteractionForSlot,
  getGameStateFromThisPhonesPointOfView,
  pressInteraction,
  usePolledValue,
} from "./this-phone-state.ts";

/*
 * The right-thumb cluster: the big context button in the corner and four round buttons in an
 * arc around it.
 *
 *   Keyboard   Cyrus            Parent
 *   E          context button   context button (hold for hold-to-fill actions)
 *   Space      Cry              Pick up / Put down / Rescue
 *   1          Diaper           Power-up slot 1
 *   2          Gremlin          Power-up slot 2
 *   3          Wriggle          Power-up slot 3
 *
 * Every button keeps its place even when it can't be used, so nothing moves under a thumb.
 */

const contextButtonKeyCode = "KeyE";
const arcKeyCodesInOrder = ["Space", "Digit1", "Digit2", "Digit3"] as const;
const arcKeyLabelsInOrder = ["␣", "1", "2", "3"] as const;

/** How often a held-down context button checks whether its hold needs restarting (≥ 2 snapshots). */
const resumeHoldCheckIntervalInMilliseconds = 250;
/** After sending a hold start, wait this long for the server to confirm before trying again. */
const resumeHoldGraceInMilliseconds = 1_200;

const describeAbilityButtonsForComparison = (abilityButtons: readonly AbilityButtonView[]) =>
  abilityButtons
    .map((button) => `${button.buttonKey}:${button.state}:${button.label}:${button.quantity}:${button.cooldownSecondsText}`)
    .join("|");

export function ThumbArc({ myRole }: { readonly myRole: PlayerRole }) {
  return myRole === "parent" ? <ParentThumbArc /> : <CyrusThumbArc />;
}

function ParentThumbArc() {
  return <ArcLayout myRole="parent" arcButtons={useParentArcButtons()} />;
}

function CyrusThumbArc() {
  return <ArcLayout myRole="cyrus" arcButtons={useCyrusArcButtons()} />;
}

function ArcLayout({
  myRole,
  arcButtons,
}: {
  readonly myRole: PlayerRole;
  readonly arcButtons: readonly { readonly view: AbilityButtonView; readonly press: () => void }[];
}) {
  return (
    <ActionArc
      actionButton={<ContextActionButton myRole={myRole} />}
      abilityButtons={arcButtons.map((arcButton, buttonPosition) => ({
        buttonKey: arcButton.view.buttonKey,
        button: (
          <AbilityButton
            icon={arcButton.view.icon}
            label={arcButton.view.label}
            state={arcButton.view.state}
            cooldownFractionRemaining={arcButton.view.cooldownFractionRemaining}
            {...(arcButton.view.cooldownSecondsText ? { cooldownSecondsText: arcButton.view.cooldownSecondsText } : {})}
            quantity={arcButton.view.quantity}
            keyboardKey={arcKeyLabelsInOrder[buttonPosition] ?? ""}
            highlightRole={myRole}
            testIdentifier={arcButton.view.testIdentifier}
            onPress={arcButton.press}
          />
        ),
      }))}
    />
  );
}

/** Listens for Space / 1 / 2 / 3 and calls the matching press handler. */
function useArcKeyboardKeys(pressArcButtonAtPosition: (buttonPosition: number) => void) {
  const pressRef = useRef(pressArcButtonAtPosition);
  pressRef.current = pressArcButtonAtPosition;
  useEffect(() => {
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      const buttonPosition = (arcKeyCodesInOrder as readonly string[]).indexOf(keyboardEvent.code);
      if (buttonPosition >= 0 && !keyboardEvent.repeat) {
        // Space would otherwise scroll the page or "click" whatever button has focus.
        keyboardEvent.preventDefault();
        pressRef.current(buttonPosition);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}

function useParentArcButtons() {
  const arcButtonViews = usePolledValue(() => {
    const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView("parent");
    return gameStateFromThisPhone
      ? describeParentArcButtons(gameStateFromThisPhone, getBestInteractionForSlot("parent", "pickUpButton"))
      : [];
  }, describeAbilityButtonsForComparison);

  const pressArcButton = (buttonPosition: number) => {
    if (buttonPosition === 0) {
      pressInteraction(getBestInteractionForSlot("parent", "pickUpButton"));
      return;
    }
    // Positions 1–3 are power-up slots 0–2. The server double-checks they can be used.
    sendUsePowerUp(buttonPosition - 1);
  };
  useArcKeyboardKeys(pressArcButton);
  return arcButtonViews.map((view, buttonPosition) => ({ view, press: () => pressArcButton(buttonPosition) }));
}

function useCyrusArcButtons() {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const arcButtonViews = latestGameState ? describeCyrusAbilityButtons(latestGameState) : [];

  const pressArcButton = (buttonPosition: number) => {
    const currentGameState = useGameClientStore.getState().latestGameState;
    const abilityStatus = currentGameState ? getCyrusAbilityStatuses(currentGameState)[buttonPosition] : undefined;
    if (abilityStatus?.isUsableNow) {
      sendCyrusAbility(abilityStatus.ability);
    }
  };
  useArcKeyboardKeys(pressArcButton);
  return arcButtonViews.map((view, buttonPosition) => ({ view, press: () => pressArcButton(buttonPosition) }));
}

/**
 * The big button: whatever is in reach. Hold-to-fill actions (soothing, changing, most chores)
 * keep going while the thumb (or E) stays down, and restart by themselves after a hiccup.
 */
function ContextActionButton({ myRole }: { readonly myRole: PlayerRole }) {
  const actionButtonView = usePolledValue(
    () => {
      const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView(myRole);
      return gameStateFromThisPhone
        ? describeActionButton(getBestInteractionForSlot(myRole, "contextButton"), gameStateFromThisPhone)
        : null;
    },
    (view) => (view ? `${view.icon}:${view.label}:${view.state}:${view.isHoldAction}` : "none"),
  );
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
      if (!isButtonDownRef.current) {
        return;
      }
      const latestGameState = useGameClientStore.getState().latestGameState;
      const myHeldInteraction =
        myRole === "parent" ? latestGameState?.parentStatus.heldInteraction : latestGameState?.cyrusStatus.heldInteraction;
      const serverIsCountingAHold = myHeldInteraction != null;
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
  const pressHandlersRef = useRef({ startPress, endPress });
  pressHandlersRef.current = { startPress, endPress };
  useEffect(() => {
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.code === contextButtonKeyCode && !keyboardEvent.repeat) {
        pressHandlersRef.current.startPress();
      }
    };
    const handleKeyUp = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.code === contextButtonKeyCode) {
        pressHandlersRef.current.endPress();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  const view = actionButtonView ?? {
    icon: "hands" as const,
    label: "Nothing in reach",
    state: "idle" as const,
    isHoldAction: false,
  };
  return (
    <ActionButton
      playerRole={myRole}
      icon={view.icon}
      label={view.label}
      state={view.state}
      isHoldAction={view.isHoldAction}
      keyboardKey="E"
      testIdentifier="context-button"
      onPressStart={startPress}
      onPressEnd={endPress}
    />
  );
}
