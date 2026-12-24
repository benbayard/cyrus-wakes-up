import { type GameState, gameTuning } from "@cyrus/shared/game-rules";
import { createMusicPlayer, type PlayNote } from "./music-instruments.ts";

// Four beats to a bar, with the offbeats just behind straight eighths. At 96 BPM
// the tidy-up lasts twelve bars and the five-minute game lasts another 120.
const beat = 60 / 96;
const swing = 0.57;
const pulseTime = (pulse: number) => (Math.floor(pulse / 2) + (pulse % 2) * swing) * beat;

// Bass note, then the close upper voices of each chord. The melody uses MIDI
// pitches too. Zero leaves space for the room sounds and the other instruments.
type Chord = readonly [bass: number, number, number, number, number];
function measure(chord: Chord, ...melody: number[]) {
  return { chord, melody };
}
const verse = [
  measure([36, 52, 57, 62, 67], 76, 0, 0, 74, 72, 0, 67, 0), // C6/9
  measure([37, 52, 55, 58, 64], 0, 70, 69, 0, 67, 0, 64, 0), // C# diminished
  measure([38, 53, 60, 64, 69], 65, 69, 0, 72, 0, 0, 76, 0), // Dm9
  measure([43, 53, 59, 64, 69], 74, 0, 69, 0, 0, 67, 0, 0), // G13
  measure([40, 55, 59, 62, 67], 0, 71, 74, 76, 0, 79, 0, 76), // Em7
  measure([45, 55, 61, 64, 69], 0, 73, 76, 0, 79, 0, 76, 0), // A7
  measure([38, 53, 60, 64, 69], 77, 0, 76, 74, 0, 69, 0, 72),
  measure([43, 53, 59, 62, 69], 71, 69, 67, 0, 0, 0, 0, 0),
];
const reply = [
  measure([41, 52, 57, 60, 67], 0, 69, 72, 76, 0, 79, 77, 76),
  measure([40, 55, 59, 62, 67], 74, 0, 0, 0, 71, 0, 67, 0),
  measure([38, 53, 60, 64, 69], 69, 72, 0, 65, 0, 67, 0, 69),
  measure([36, 52, 55, 59, 62], 0, 67, 64, 0, 62, 0, 0, 0),
  measure([35, 53, 57, 62, 65], 65, 0, 0, 69, 71, 0, 74, 0), // B half-diminished
  measure([40, 56, 59, 62, 66], 0, 71, 68, 0, 64, 0, 62, 0), // E9
  measure([45, 55, 60, 64, 71], 60, 64, 67, 69, 0, 71, 72, 0),
  measure([43, 53, 59, 64, 69], 74, 0, 0, 71, 67, 0, 0, 0),
];
const bridge = [
  measure([41, 52, 57, 60, 67], 69, 0, 72, 0, 76, 77, 0, 76), // Fmaj9
  measure([41, 51, 56, 60, 65], 0, 75, 0, 72, 68, 0, 0, 67), // Fm7
  measure([40, 52, 55, 59, 64], 67, 0, 0, 64, 0, 67, 71, 0), // Cmaj7/E
  measure([45, 55, 61, 64, 69], 73, 0, 0, 0, 76, 0, 73, 0),
  measure([38, 53, 60, 64, 69], 74, 0, 0, 72, 69, 0, 65, 0),
  measure([43, 53, 59, 64, 69], 0, 67, 71, 0, 74, 0, 71, 0),
  measure([45, 55, 60, 64, 71], 72, 0, 0, 0, 0, 71, 69, 0), // Am9
  measure([43, 53, 59, 62, 69], 0, 67, 0, 62, 67, 0, 0, 0),
];
const sections = [verse, reply, bridge, verse, reply, verse, bridge, reply, verse, bridge, reply, verse, reply, bridge, verse];
const measureAt = (bar: number) => sections[Math.floor(bar / 8) % sections.length]![bar % 8]!;
const napChanges = [0, 4, 2, 3, 0, 5, 2, 3, 4, 5, 2, 7] as const;

function lullaby(play: PlayNote, bar: number, pulse: number, at: number) {
  const { chord } = verse[napChanges[bar % napChanges.length]!]!;
  const voice = [0, 1, 3, 2, 4, 2, 3, 1][pulse]!;
  if (pulse === 0) play("keys", chord[0] + 12, at, 0.104, 1.86);
  else if (pulse % 2 === 0 || (pulse === 5 && bar % 2)) play("keys", chord[voice]!, at, 0.066, 1.3);
  if (pulse === 3 || (pulse === 6 && bar % 2 === 0)) {
    play("bell", chord[bar % 3 === 2 ? 2 : voice]! + 12, at, 0.071, 1.44);
  }
}

function urgency(state: GameState) {
  const baby = state.cyrusStatus;
  const food = baby.itemInCyrusHands;
  const chew = food?.stage === "chewing" ? 1 - food.millisecondsLeftInStage / gameTuning.uhOhTimerDurationInMilliseconds : 0;
  const risk = Math.max(chew, baby.wobbleMeterFraction, baby.slippingOnMess?.slipMeterFraction ?? 0);
  const inTrouble = food || baby.climbingObjectIdentifier || baby.slippingOnMess;
  if (baby.gremlinRoarMillisecondsRemaining > 0 || baby.gremlinSpeedBurstMillisecondsRemaining > 0) return 1;
  return Math.min(
    1,
    Math.max(
      inTrouble ? 0.36 + 0.64 * risk : 0,
      state.goblin.phase === "visiting" ? 0.44 : 0,
      baby.isCrying ? 0.34 : 0,
      (34 - state.parentSanity) / 48,
      1 - (gameTuning.awakeRoundDurationInRealMilliseconds - state.millisecondsElapsedInCurrentPhase) / 25000,
    ),
  );
}

/** Each eight-bar chorus changes who's leading. Two short breaks let the keys
 * carry the tune alone. The busier answering part climbs as a rescue gets urgent. */
function groove(play: PlayNote, bar: number, pulse: number, at: number, energy: number) {
  const chorus = Math.floor(bar / 8);
  const { chord, melody } = measureAt(bar);
  const root = chord[0];
  const rest = (chorus === 4 || chorus === 10) && bar % 8 < 4;
  const accent = pulse === 0 || pulse === 4;
  const quiet = rest ? 0.7 : 1;
  if (accent) {
    // A lightly muted fifth on the back half of a measure.
    const bass = pulse === 0 || bar % 4 === 3 ? root : root + (root === 37 || root === 35 ? 6 : 7);
    play("bass", bass, at, quiet * (pulse === 0 ? 0.168 : 0.128), pulse === 0 ? 0.86 : 0.49);
    if (!rest) play("kick", 36, at, 0.094 + energy * 0.03);
  }
  if (pulse === 0 || pulse === (bar % 2 ? 5 : 3) || (pulse === 6 && bar % 4 === 3)) {
    const sustain = rest ? 1.1 : pulse === 0 ? 0.76 : 0.34;
    for (let i = 1; i <= 3; i++) {
      play("keys", chord[i]!, at + i * 0.012, pulse === 0 ? 0.079 : 0.061, sustain);
    }
  }
  if (!rest) {
    if (pulse === 2 || pulse === 6) play("brush", pulse === 2 ? 60 : 59, at + 0.015, 0.078);
    if (pulse % 2 === 1 || energy > 0.5) play("shaker", accent ? 57 : 62, at + 0.006, 0.029 + energy * 0.017);
  }

  const note = melody[pulse];
  if (note && (!rest || pulse % 2 === 0)) {
    const voice = rest ? "keys" : chorus % 3 === 0 ? "wood" : chorus % 3 === 1 ? "keys" : "bell";
    const strength = (accent ? 0.123 : 0.094) * (1 - energy * 0.38);
    play(voice, note, at + 0.011, strength, melody[pulse + 1] ? 0.22 : 0.64);
  } else if (bar % 4 === 3 && pulse >= 5 && !rest) {
    play("keys", chord[8 - pulse]!, at, 0.053, 0.32);
  }

  if (energy > 0.18 && (pulse % 2 === 1 || energy > 0.64)) {
    const tone = chord[[1, 2, 3, 4, 3, 2, 1, 2][pulse]!]!;
    play("wood", tone + (energy > 0.82 ? 12 : 0), at, 0.042 + 0.058 * energy, 0.145);
  }
  if (energy > 0.7 && pulse === 7) play("bass", measureAt(bar + 1).chord[0] - 1, at, 0.1, 0.135);
}

function finalChord(play: PlayNote, at: number) {
  // Leave room for both the winner's fanfare and the longer losing slide.
  play("bass", 36, at, 0.137, 1.28);
  for (const [i, pitch] of [52, 55, 60, 64, 69, 72].entries()) {
    play(i < 4 ? "keys" : "bell", pitch, at + i * 0.12, 0.084, 1.9);
  }
}

/** Only this transport owns the music timer. Network snapshots change the
 * arrangement, while the audio clock schedules notes independently of frames. */
export function createAdaptiveMusic(context: AudioContext, output: AudioNode) {
  const player = createMusicPlayer(context, output);
  let state: GameState | null = null;
  let timer: number | undefined;
  let origin = 0;
  let next = 0;
  let endingPlayed = false;
  let disposed = false;
  function queueAhead() {
    if (!state || context.state !== "running") return;
    const now = context.currentTime;
    // A slow frame can miss a beat. Skip missed notes to avoid a catch-up burst.
    next = Math.max(next, Math.floor((now - origin) / beat) * 2);
    while (origin + pulseTime(next) < now + 0.24) {
      const at = origin + pulseTime(next);
      const bar = Math.floor(next / 8);
      const pulse = next++ % 8;
      if (at < now - 0.021) continue;
      if (state.phase === "tidyUpRush") lullaby(player.play, bar, pulse, at);
      else groove(player.play, bar, pulse, at, urgency(state));
    }
  }

  function pause() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    player.silence();
    state = null;
  }

  return {
    update(snapshot: GameState | null) {
      if (disposed) return;
      if (!snapshot || snapshot.phase === "waitingForPlayers" || context.state !== "running") {
        if (state) pause();
        return;
      }
      if (snapshot.phase === state?.phase) {
        state = snapshot;
        return;
      }
      if (state) pause();
      state = snapshot;
      if (state.phase === "finished") {
        if (!endingPlayed) {
          endingPlayed = true;
          player.resume();
          finalChord(player.play, context.currentTime + 2.46);
        }
        return;
      }
      endingPlayed = false;
      player.resume();
      // A first snapshot may arrive one tick in. Preserve the initial downbeat.
      const elapsed = state.millisecondsElapsedInCurrentPhase < 170 ? 0 : state.millisecondsElapsedInCurrentPhase / 1000;
      origin = context.currentTime + 0.04 - elapsed;
      next = Math.floor(elapsed / beat) * 2;
      queueAhead();
      timer = window.setInterval(queueAhead, 75);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (timer !== undefined) window.clearInterval(timer);
      state = null;
      player.dispose();
    },
  };
}
