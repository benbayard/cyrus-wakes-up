import type { PlayerRole } from "@cyrus/shared/game-rules";
import { describeProgressOverCharacter } from "@cyrus/shared/hud-view";
import { useEffect, useRef } from "react";
import { characterHeadScreenPositions } from "../scene/ProgressBarAboveCharacter.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { ProgressOverHead } from "../ui/index.ts";

/**
 * The server sends snapshots 10 times a second, so between snapshots a hold's bar creeps
 * forward at real time. It stops creeping a little after the last snapshot, so if the parent
 * lets go the bar doesn't keep filling on its own.
 */
const maximumExtrapolationInMilliseconds = 160;

const bothRoles: readonly PlayerRole[] = ["parent", "cyrus"];

/**
 * Labelled progress bars over the characters' heads ("Chopping", "Soothing", "Escaping", and
 * the coral danger bars over Cyrus: "Wobbling!", "Grabbing…", "Chewing!").
 * Both phones see both bars. Positions come from the 3D scene every frame; the bars are moved
 * with transforms in an animation-frame loop, so React doesn't re-render 60 times a second.
 */
export function ProgressOverCharacters() {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const barElementsByRole = useRef<Record<PlayerRole, HTMLDivElement | null>>({ parent: null, cyrus: null });
  const snapshotArrivedAtRef = useRef(performance.now());

  // Every new snapshot restarts the creep-forward clock.
  useEffect(() => {
    if (latestGameState) {
      snapshotArrivedAtRef.current = performance.now();
    }
  }, [latestGameState]);

  useEffect(() => {
    let animationFrameHandle = 0;
    const positionBars = () => {
      const currentGameState = useGameClientStore.getState().latestGameState;
      for (const characterRole of bothRoles) {
        const barElement = barElementsByRole.current[characterRole];
        if (!barElement) {
          continue;
        }
        const progress = currentGameState ? describeProgressOverCharacter(currentGameState, characterRole) : null;
        const headPosition = characterHeadScreenPositions[characterRole];
        if (!progress || !headPosition.isOnScreen) {
          barElement.style.visibility = "hidden";
          continue;
        }
        const millisecondsSinceSnapshot = Math.min(
          performance.now() - snapshotArrivedAtRef.current,
          maximumExtrapolationInMilliseconds,
        );
        const fraction = progress.fillsOverTime
          ? Math.min(1, progress.fractionAtSnapshot + millisecondsSinceSnapshot / progress.millisecondsRequired)
          : progress.fractionAtSnapshot;
        barElement.style.visibility = "visible";
        barElement.style.transform = `translate(${headPosition.x}px, ${headPosition.y}px) translate(-50%, -100%)`;
        barElement.style.setProperty("--ui-progress-fraction", String(fraction));
        barElement.dataset.danger = String(progress.isDanger);
        const labelElement = barElement.querySelector<HTMLElement>("[data-progress-label]");
        if (labelElement && labelElement.textContent !== progress.label) {
          labelElement.textContent = progress.label;
        }
      }
      animationFrameHandle = requestAnimationFrame(positionBars);
    };
    animationFrameHandle = requestAnimationFrame(positionBars);
    return () => cancelAnimationFrame(animationFrameHandle);
  }, []);

  return (
    <>
      {bothRoles.map((characterRole) => (
        <ProgressOverHead
          key={characterRole}
          playerRole={characterRole}
          barRef={(barElement) => {
            barElementsByRole.current[characterRole] = barElement;
          }}
        />
      ))}
    </>
  );
}
