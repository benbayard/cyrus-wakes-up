import { detectSoundCues, type PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect, useSyncExternalStore } from "react";
import { useGameClientStore } from "../state/game-client-store.ts";
import {
  getIsSoundMuted,
  playSoundCue,
  setIsSoundMuted,
  subscribeToMuteChanges,
  unlockAudioOnFirstInteraction,
} from "./sound-effects.ts";

/**
 * Plays the game's sound effects for as long as the in-game screen is showing: every new
 * snapshot is compared with the previous one (detectSoundCues, in the shared rules package)
 * and each resulting cue is played. Renders nothing; the store subscription runs outside React
 * renders so sounds never cause re-renders.
 */
export function useGameSoundEffects(myRole: PlayerRole): void {
  useEffect(() => unlockAudioOnFirstInteraction(), []);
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

/** The 🔊 / 🔇 toggle in the corner; the choice is remembered on this phone. */
export function MuteToggleButton() {
  const isSoundMuted = useSyncExternalStore(subscribeToMuteChanges, getIsSoundMuted);
  return (
    <button
      type="button"
      className="mute-toggle-button"
      data-testid="mute-toggle-button"
      aria-label={isSoundMuted ? "Turn sound on" : "Turn sound off"}
      aria-pressed={isSoundMuted}
      onClick={() => setIsSoundMuted(!isSoundMuted)}
    >
      {isSoundMuted ? "🔇" : "🔊"}
    </button>
  );
}
