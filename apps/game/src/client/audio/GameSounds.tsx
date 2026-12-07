import { detectSoundCues, type PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect } from "react";
import { useGameClientStore } from "../state/game-client-store.ts";
import { playSoundCue, unlockAudioOnFirstInteraction } from "./sound-effects.ts";

/**
 * Plays the game's sound effects for as long as the in-game screen is showing: every new
 * snapshot is compared with the previous one (detectSoundCues, in the shared rules package)
 * and each resulting cue is played. Crying also repeats its wail for as long as it lasts. Renders nothing; the store subscription runs outside React
 * renders so sounds never cause re-renders.
 */
/** How often the wail repeats while Cyrus keeps crying (the first one plays the moment he starts). */
const cryingWailRepeatIntervalInMilliseconds = 2_200;

export function useGameSoundEffects(myRole: PlayerRole): void {
  useEffect(() => unlockAudioOnFirstInteraction(), []);
  // Crying keeps going until the parent soothes him, so the wail does too: a nagging,
  // repeating "waaah" is what sends a parent running.
  useEffect(() => {
    let lastWailAtMilliseconds = performance.now();
    const cryingWailTimer = setInterval(() => {
      const latestGameState = useGameClientStore.getState().latestGameState;
      const isCryingRightNow = latestGameState?.phase === "cyrusAwake" && latestGameState.cyrusStatus.isCrying;
      if (!isCryingRightNow) {
        // The next wail starts the repeat over (the first one comes from the "cry started" cue).
        lastWailAtMilliseconds = performance.now();
        return;
      }
      if (performance.now() - lastWailAtMilliseconds >= cryingWailRepeatIntervalInMilliseconds) {
        lastWailAtMilliseconds = performance.now();
        playSoundCue("cryStarted");
      }
    }, 200);
    return () => clearInterval(cryingWailTimer);
  }, []);
  useEffect(
    () =>
      useGameClientStore.subscribe((nextStoreState, previousStoreState) => {
        const previousGameState = previousStoreState.latestGameState;
        const nextGameState = nextStoreState.latestGameState;
        if (!previousGameState || !nextGameState || previousGameState === nextGameState) {
          return;
        }
        for (const soundCue of detectSoundCues(previousGameState, nextGameState, myRole)) {
          playSoundCue(soundCue);
        }
      }),
    [myRole],
  );
}
