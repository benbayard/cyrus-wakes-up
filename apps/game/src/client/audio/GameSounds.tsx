import { detectSoundCues, type PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect } from "react";
import { useGameClientStore } from "../state/game-client-store.ts";
import { createAdaptiveMusic } from "./adaptive-music.ts";
import { quietCry } from "./cyrus-voice.ts";
import { playSoundCue, runningAudioOutput, subscribeToMuteChanges } from "./sound-effects.ts";

const cryingWailRepeatIntervalInMilliseconds = 2_200;

/** Snapshots drive both phones' scores and one-shot effects outside React's render loop. */
export function useGameSoundEffects(myRole: PlayerRole): void {
  useEffect(() => {
    let music: ReturnType<typeof createAdaptiveMusic> | undefined;
    let repeatCry: number | undefined;
    const stopCrying = () => {
      if (repeatCry !== undefined) window.clearInterval(repeatCry);
      repeatCry = undefined;
      quietCry();
    };

    const syncPlayback = () => {
      const output = runningAudioOutput();
      const state = useGameClientStore.getState().latestGameState;
      // The transition cue plays the first wail. Repeat only while it can be heard,
      // and release an unfinished cry even if a round ends before Cyrus is soothed.
      if (output && state?.phase === "cyrusAwake" && state.cyrusStatus.isCrying) {
        repeatCry ??= window.setInterval(() => playSoundCue("cryStarted"), cryingWailRepeatIntervalInMilliseconds);
      } else if (repeatCry !== undefined) {
        stopCrying();
      }
      if (!output || !state || state.phase === "waitingForPlayers") {
        music?.update(null);
        return;
      }
      if (!music && state.phase === "finished") return;
      music ??= createAdaptiveMusic(output.context as AudioContext, output);
      music.update(state);
    };

    syncPlayback();
    const unsubscribeMute = subscribeToMuteChanges(syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    const unsubscribeGame = useGameClientStore.subscribe((next, previous) => {
      if (previous.latestGameState === next.latestGameState) return;
      syncPlayback();
      if (!previous.latestGameState || !next.latestGameState) return;
      for (const cue of detectSoundCues(previous.latestGameState, next.latestGameState, myRole)) {
        playSoundCue(cue);
      }
    });
    return () => {
      unsubscribeGame();
      unsubscribeMute();
      document.removeEventListener("visibilitychange", syncPlayback);
      stopCrying();
      music?.dispose();
    };
  }, [myRole]);
}
