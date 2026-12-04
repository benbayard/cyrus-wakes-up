import { detectSoundCues, type PlayerRole, type SoundCue } from "@cyrus/shared/game-rules";
import { useEffect } from "react";
import { useGameClientStore } from "../state/game-client-store.ts";

/*
 * Game feel: the small physical reactions that make moments land. They're driven by the same
 * moments that play sounds (detectSoundCues), so a boo-boo sounds, shakes, flashes and buzzes
 * together. Everything here is skipped for players who ask their phone for reduced motion.
 */

/** Read by the camera every frame: while `untilMilliseconds` is in the future, it jitters. */
export const cameraShake = { untilMilliseconds: 0, strengthInMetres: 0, durationInMilliseconds: 1 };

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

function shakeCamera(strengthInMetres: number, durationInMilliseconds: number) {
  if (prefersReducedMotion()) {
    return;
  }
  cameraShake.untilMilliseconds = performance.now() + durationInMilliseconds;
  cameraShake.strengthInMetres = strengthInMetres;
  cameraShake.durationInMilliseconds = durationInMilliseconds;
}

/** Android phones buzz; iPhones ignore this (Safari has no vibration API). */
function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Some browsers throw if vibration isn't allowed yet; a missing buzz is fine.
  }
}

/** What each moment does, per phone. Only moments that deserve a physical reaction are here. */
function reactToMoment(soundCue: SoundCue, myRole: PlayerRole) {
  switch (soundCue) {
    case "booBoo":
      shakeCamera(0.22, 450);
      buzz(myRole === "parent" ? [80, 60, 140] : 60);
      return;
    case "gremlinRoar":
      shakeCamera(myRole === "parent" ? 0.12 : 0.06, 700);
      buzz(myRole === "parent" ? 200 : 0);
      return;
    case "uhOh":
    case "cryStarted":
      if (myRole === "parent") {
        buzz(70);
      }
      return;
    case "rewardEarned":
      if (myRole === "parent") {
        buzz([30, 40, 30]);
      }
      return;
    case "roundWon":
      buzz([40, 60, 40, 60, 120]);
      return;
    default:
      return;
  }
}

/** Watches each new snapshot for moments worth reacting to. Call once on the in-game screen. */
export function useGameFeel(myRole: PlayerRole): void {
  useEffect(
    () =>
      useGameClientStore.subscribe((nextStoreState, previousStoreState) => {
        const previousGameState = previousStoreState.latestGameState;
        const nextGameState = nextStoreState.latestGameState;
        if (!previousGameState || !nextGameState || previousGameState === nextGameState) {
          return;
        }
        for (const soundCue of detectSoundCues(previousGameState, nextGameState, myRole)) {
          reactToMoment(soundCue, myRole);
        }
      }),
    [myRole],
  );
}

/** The camera's jitter offset right now (zero when not shaking), easing out over the shake. */
export function getCameraShakeOffset(nowInMilliseconds: number): { x: number; y: number } {
  const millisecondsLeft = cameraShake.untilMilliseconds - nowInMilliseconds;
  if (millisecondsLeft <= 0) {
    return { x: 0, y: 0 };
  }
  const strength = cameraShake.strengthInMetres * (millisecondsLeft / cameraShake.durationInMilliseconds);
  return { x: (Math.random() * 2 - 1) * strength, y: (Math.random() * 2 - 1) * strength * 0.6 };
}
