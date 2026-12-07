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

/**
 * A second tap this soon after starting a timed action counts as "stop", even before the
 * server's snapshot shows the action going (about a round trip plus a snapshot).
 */
const timedActionStartGraceInMilliseconds = 600;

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
 * The big button: whatever is in reach. Timed actions (soothing, changing, chore steps,
 * Cyrus pushing a door) start with one tap and fill their progress bar by themselves; while
 * one is going the button reads "Stop", and another tap stops it. Nothing needs holding down.
 */
function ContextActionButton({ myRole }: { readonly myRole: PlayerRole }) {
  const actionButtonView = usePolledValue(
    () => {
      const gameStateFromThisPhone = getGameStateFromThisPhonesPointOfView(myRole);
      return gameStateFromThisPhone
        ? describeActionButton(getBestInteractionForSlot(myRole, "contextButton"), gameStateFromThisPhone, myRole)
        : null;
    },
    (view) => (view ? `${view.icon}:${view.label}:${view.state}` : "none"),
  );
  /** When we last asked the server to start a timed action (its snapshot may not have caught up yet). */
  const lastTimedActionStartSentAtRef = useRef(Number.NEGATIVE_INFINITY);

  const tapButton = () => {
    const latestGameState = useGameClientStore.getState().latestGameState;
    const myTimedActionInProgress =
      myRole === "parent" ? latestGameState?.parentStatus.heldInteraction : latestGameState?.cyrusStatus.heldInteraction;
    // A tap straight after starting counts as "stop" too, before the server's snapshot shows it going.
    const justStartedOne = performance.now() - lastTimedActionStartSentAtRef.current < timedActionStartGraceInMilliseconds;
    if (myTimedActionInProgress != null || justStartedOne) {
      sendStopHoldingInteraction();
      lastTimedActionStartSentAtRef.current = Number.NEGATIVE_INFINITY;
      return;
    }
    const didStartATimedAction = pressInteraction(getBestInteractionForSlot(myRole, "contextButton"));
    if (didStartATimedAction) {
      lastTimedActionStartSentAtRef.current = performance.now();
    }
  };

  // Keyboard: E taps the context button. Auto-repeat is ignored, so holding E doesn't toggle on and off.
  const tapButtonRef = useRef(tapButton);
  tapButtonRef.current = tapButton;
  useEffect(() => {
    const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.code === contextButtonKeyCode && !keyboardEvent.repeat) {
        tapButtonRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const view = actionButtonView ?? {
    icon: "hands" as const,
    label: "Nothing in reach",
    state: "idle" as const,
  };
  return (
    <ActionButton
      playerRole={myRole}
      icon={view.icon}
      label={view.label}
      state={view.state}
      keyboardKey="E"
      testIdentifier="context-button"
      onPressStart={tapButton}
    />
  );
}
