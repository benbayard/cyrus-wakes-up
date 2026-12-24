/** A tiny sampled combo. Generate each instrument once, then transpose the sample
 * for every note. No audio files, oscillators per overtone, or frame-rate DSP. */
function makeInstruments(context: AudioContext) {
  const rate = 22050;
  let seed = 43;
  let lastNoise = 0;
  function sample(root: number, duration: number, sound: (seconds: number, phase: number, noise: number) => number) {
    const frequency = 440 * 2 ** ((root - 69) / 12);
    const buffer = context.createBuffer(1, Math.ceil(rate * duration), rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const t = i / rate;
      const edges = Math.min(1, t * 350, (duration - t) * 50);
      samples[i] = edges * sound(t, 2 * Math.PI * frequency * t, 0.78 * noise - 0.32 * lastNoise);
      lastNoise = noise;
    }
    return { buffer, root };
  }
  const { sin, exp } = Math;
  return {
    // Felt electric piano. The brighter, slightly detuned tine dies away first.
    keys: sample(60, 2.4, (t, p) => {
      const tine = 0.44 * exp(-6 * t) * sin(2.005 * p);
      return (
        (1 - exp(-190 * t)) * exp(-1.48 * t) * (0.68 * sin(p + tine) + 0.26 * sin(1.002 * p) + 0.1 * exp(-3 * t) * sin(2 * p))
      );
    }),
    // A rounded celesta and a much shorter hollow wooden mallet.
    bell: sample(
      72,
      2.3,
      (t, p) => 0.75 * exp(-2 * t) * sin(p) + 0.19 * exp(-6 * t) * sin(3.014 * p) + 0.125 * exp(-14 * t) * sin(5.42 * p),
    ),
    wood: sample(
      64,
      0.85,
      (t, p, n) => 0.78 * exp(-5.2 * t) * sin(p) + 0.19 * exp(-16 * t) * sin(4.03 * p) + 0.08 * exp(-90 * t) * n,
    ),
    // A little pitch sag and enough second harmonic to survive phone speakers.
    bass: sample(40, 1.8, (t, p) => {
      const bend = p + 0.43 * (1 - exp(-56 * t));
      return exp(-2.3 * t) * (0.61 * sin(bend) + 0.47 * sin(2 * bend) + 0.23 * exp(-4 * t) * sin(3 * bend));
    }),
    kick: sample(36, 0.38, (t, p) => exp(-13 * t) * sin(p + 9 * (1 - exp(-51 * t)))),
    brush: sample(60, 0.38, (t, p, n) => (1 - exp(-110 * t)) * exp(-15 * t) * (0.44 * n + 0.42 * sin(0.79 * p) * exp(-8 * t))),
    shaker: sample(60, 0.17, (t, _p, n) => n * exp(-29 * t) * (1 - exp(-175 * t))),
  };
}

const instrumentCache = new WeakMap<AudioContext, ReturnType<typeof makeInstruments>>();
type Instrument = keyof ReturnType<typeof makeInstruments>;
export type PlayNote = (voice: Instrument, midi: number, at: number, volume: number, sustain?: number) => void;

export function createMusicPlayer(context: AudioContext, output: AudioNode) {
  const instruments = instrumentCache.get(context) ?? makeInstruments(context);
  instrumentCache.set(context, instruments);
  const live = new Set<AudioBufferSourceNode>();
  const mix = context.createGain();
  mix.connect(output);

  // Two quiet, offset early reflections give the piano and bells a little space.
  const stereo = context.createChannelMerger(2);
  const room = context.createGain();
  room.gain.value = 0.15;
  const taps = [0.083, 0.126].map((seconds, i) => {
    const delay = context.createDelay(0.2);
    delay.delayTime.value = seconds;
    room.connect(delay).connect(stereo, 0, i);
    return delay;
  });
  stereo.connect(mix);

  const play: PlayNote = (voice, midi, at, volume, sustain = 0.42) => {
    const patch = instruments[voice];
    const note = context.createBufferSource();
    note.buffer = patch.buffer;
    note.playbackRate.value = 2 ** ((midi - patch.root) / 12);
    const level = context.createGain();
    level.gain.value = volume;
    level.gain.setTargetAtTime(0, at + sustain, 0.065);
    note.connect(level).connect(mix);
    if (voice === "keys" || voice === "bell" || voice === "wood") level.connect(room);
    live.add(note);
    note.onended = () => {
      live.delete(note);
      note.disconnect();
      level.disconnect();
    };
    note.start(at);
    note.stop(at + sustain + 0.46);
  };

  return {
    play,
    silence() {
      const now = context.currentTime;
      mix.gain.cancelScheduledValues(now);
      mix.gain.setTargetAtTime(0, now, 0.004);
      for (const note of live) note.stop(now + 0.02);
    },
    resume() {
      // Finish a preceding phase's short release before opening the bus again.
      mix.gain.setTargetAtTime(1, context.currentTime + 0.021, 0.015);
    },
    dispose() {
      for (const note of live) {
        note.stop();
        note.disconnect();
        note.onended = null;
      }
      live.clear();
      room.disconnect();
      for (const delay of taps) delay.disconnect();
      stereo.disconnect();
      mix.disconnect();
    },
  };
}
