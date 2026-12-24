import type { SoundCue } from "@cyrus/shared/game-rules";

type Recipe = (context: AudioContext, output: AudioNode) => void;
type Strike = readonly [beat: number, hertz: number, strength: number, decay: number, bend?: number];

// Eighth notes swing slightly late in the game's 96 bpm combo. Play the first
// note immediately on the event so there's no wait for a musical downbeat.
const secondsPerBeat = 60 / 96;
const previousPhrase = new WeakMap<AudioNode, GainNode>();

/**
 * A rubber mallet striking a wooden bar. The brief high partial gives the note
 * an edge on small phone speakers, then the rounded fundamental rings alone.
 * Each rescue damps any notes left in the preceding warning, even on a fast save.
 */
function phrase(...notes: Strike[]): Recipe {
  return (context, output) => {
    const now = context.currentTime;
    previousPhrase.get(output)?.gain.setTargetAtTime(0, now, 0.009);
    const bus = context.createGain();
    bus.connect(output);
    previousPhrase.set(output, bus);

    for (const [beat, hertz, strength, decay, bend = 1] of notes) {
      const start = now + beat * secondsPerBeat;
      for (const [ratio, amplitude, sustain] of [
        [1, 1, 1],
        [2.01, 0.22, 0.48],
        [4.06, 0.14, 0.21],
      ] as const) {
        const bar = context.createOscillator();
        const envelope = context.createGain();
        const end = start + decay * sustain;
        bar.frequency.setValueAtTime(hertz * ratio * bend, start);
        bar.frequency.exponentialRampToValueAtTime(hertz * ratio, start + Math.min(0.083, decay * sustain * 0.55));
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(strength * amplitude, start + 0.004);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        bar.connect(envelope).connect(bus);
        bar.start(start);
        bar.stop(end + 0.008);
      }
    }
  };
}

// A little unanswered question on G7. The wobble bends the last note up,
// the final warning squeezes the same figure into less time, and a safe
// outcome resolves B to C with a soft major third above.
const G4 = 392;
const B4 = 493.88;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const F5 = 698.46;
const G5 = 783.99;
export const troubleSounds = {
  uhOh: phrase([0, G5, 0.34, 0.26, 0.94], [0.285, F5, 0.28, 0.23], [0.57, B4, 0.4, 0.5, 1.06]),
  wobbleStarted: phrase([0, G5, 0.34, 0.26], [0.285, F5, 0.27, 0.22, 1.12], [0.57, B4, 0.39, 0.51, 0.82]),
  troubleUrgent: phrase([0, G5, 0.4, 0.19], [0.17, F5, 0.34, 0.18], [0.34, B4, 0.37, 0.23], [0.57, D5, 0.4, 0.37, 0.92]),
  troubleResolved: phrase([0, B4, 0.29, 0.25], [0.285, C5, 0.35, 0.55], [0.285, E5, 0.2, 0.53]),
  mouthedObjectFishedOut: phrase([0, G4, 0.33, 0.21, 0.75], [0.285, C5, 0.36, 0.49], [0.285, E5, 0.22, 0.49]),
} satisfies Partial<Record<SoundCue, Recipe>>;
