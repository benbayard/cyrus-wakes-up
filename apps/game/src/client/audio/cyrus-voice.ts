/**
 * Cyrus's voice. Each exhalation has its own pitch contour, mouth shape and
 * flow of air. A short glottal pulse excites four moving vocal tract resonances.
 * Render once at voice bandwidth and let Web Audio resample to the device.
 */
const sampleRate = 24_000;
const samplesPerMillisecond = sampleRate / 1000;
const tau = Math.PI * 2;

type Vowel = readonly [first: number, second: number, third: number];
const ah: Vowel = [1180, 2460, 4240];
const eh: Vowel = [996, 2800, 4360];
const ee: Vowel = [510, 3420, 4290];
const uh: Vowel = [890, 1930, 3660];
const oh: Vowel = [790, 1440, 3460];
const oo: Vowel = [520, 1190, 3330];

type Point = readonly [milliseconds: number, pitchHz: number, volume: number, vowel: Vowel, breath: number];
interface Phrase {
  readonly points: readonly Point[];
  readonly level: number;
  readonly rasp?: number;
}

// A catch of breath, a long open wail, then a little hitch as the air runs out.
const cry: Phrase = {
  level: 0.43,
  rasp: 0.085,
  points: [
    [0, 294, 0, oo, 0.84],
    [32, 370, 0.21, oo, 0.34],
    [75, 480, 0.63, oh, 0.24],
    [148, 593, 0.92, ah, 0.12],
    [174, 572, 0.95, ah, 0.1],
    [217, 547, 0.74, ah, 0.18],
    [267, 567, 0.93, ah, 0.11],
    [351, 531, 0.86, ah, 0.16],
    [394, 528, 0.95, ah, 0.18],
    [461, 503, 0.84, ah, 0.14],
    [568, 496, 0.86, ah, 0.16],
    [670, 477, 0.73, ah, 0.16],
    [743, 459, 0.81, ah, 0.14],
    [802, 447, 0.67, eh, 0.17],
    [840, 426, 0.44, eh, 0.21],
    [883, 452, 0.62, eh, 0.15],
    [961, 420, 0.51, ah, 0.17],
    [1064, 378, 0.33, ah, 0.39],
    [1151, 300, 0, uh, 0.95],
    [1184, 360, 0, eh, 1],
    [1242, 507, 0.46, eh, 0.92],
    [1326, 453, 0.21, eh, 1],
    [1354, 400, 0, eh, 1],
    [1373, 434, 0.04, eh, 0.76],
    [1430, 491, 0.48, ah, 0.14],
    [1493, 451, 0.54, ah, 0.15],
    [1596, 408, 0.39, ah, 0.23],
    [1694, 349, 0.34, uh, 0.37],
    [1775, 292, 0.15, uh, 0.82],
    [1814, 250, 0, uh, 1],
  ],
};

const sob: Phrase = {
  level: 0.41,
  rasp: 0.17,
  points: [
    [0, 352, 0, eh, 0.89],
    [45, 438, 0.31, ah, 0.32],
    [85, 477, 0.61, ah, 0.16],
    [162, 414, 0.43, eh, 0.24],
    [202, 363, 0.09, uh, 0.92],
    [262, 458, 0.43, oh, 0.37],
    [336, 581, 1, ah, 0.13],
    [399, 575, 0.82, ah, 0.12],
    [501, 533, 0.96, ah, 0.12],
    [631, 528, 0.79, ah, 0.19],
    [730, 489, 0.73, ah, 0.17],
    [807, 461, 0.69, eh, 0.16],
    [891, 435, 0.57, eh, 0.16],
    [950, 398, 0.55, eh, 0.2],
    [1004, 402, 0.45, eh, 0.19],
    [1094, 356, 0.38, eh, 0.37],
    [1207, 275, 0, uh, 0.86],
    [1250, 350, 0, eh, 1],
    [1312, 567, 0.35, eh, 0.83],
    [1388, 613, 0.27, ee, 0.82],
    [1536, 429, 0, eh, 1],
  ],
};

const relieved: Phrase = {
  level: 0.34,
  points: [
    [0, 342, 0, eh, 1],
    [37, 402, 0.21, eh, 0.92],
    [92, 356, 0.38, uh, 0.41],
    [181, 418, 0.65, oh, 0.18],
    [240, 426, 0.77, oo, 0.11],
    [320, 383, 0.66, oo, 0.23],
    [397, 366, 0.39, oo, 0.64],
    [441, 411, 0.35, oo, 0.51],
    [521, 446, 0.45, oo, 0.25],
    [585, 397, 0.36, oo, 0.41],
    [672, 311, 0.23, uh, 0.82],
    [732, 281, 0, uh, 1],
  ],
};

const giggle: Phrase = {
  level: 0.43,
  points: [
    [0, 303, 0, uh, 1],
    [27, 455, 0.33, eh, 0.89],
    [72, 551, 0.77, eh, 0.23],
    [117, 674, 1, eh, 0.12],
    [145, 608, 0.75, eh, 0.29],
    [189, 457, 0.2, eh, 0.95],
    [214, 485, 0.37, eh, 0.72],
    [251, 589, 0.94, eh, 0.18],
    [283, 572, 0.71, eh, 0.23],
    [336, 406, 0.19, uh, 0.91],
    [364, 364, 0.32, eh, 0.82],
    [399, 493, 0.76, ah, 0.21],
    [451, 408, 0.46, eh, 0.36],
    [504, 343, 0.13, uh, 0.96],
    [532, 390, 0.25, eh, 0.87],
    [569, 451, 0.56, ah, 0.29],
    [605, 370, 0.35, uh, 0.47],
    [664, 270, 0, uh, 1],
    [725, 450, 0, eh, 1],
    [783, 638, 0.27, ee, 0.94],
    [885, 540, 0, ee, 1],
  ],
};

const roar: Phrase = {
  level: 0.5,
  rasp: 0.95,
  points: [
    [0, 231, 0, oo, 0.83],
    [76, 260, 0.32, oh, 0.37],
    [156, 336, 0.65, uh, 0.26],
    [233, 383, 0.81, ah, 0.24],
    [326, 392, 0.96, ah, 0.2],
    [420, 351, 0.84, ah, 0.26],
    [514, 324, 0.87, ah, 0.23],
    [669, 247, 0.84, uh, 0.33],
    [810, 191, 0.61, oh, 0.44],
    [886, 168, 0.46, oh, 0.51],
    [1000, 131, 0, uh, 0.85],
  ],
};

// A pair of damped poles for each formant. Changing the centre frequency
// without resetting the delay line lets one vowel glide into the next.
class Resonance {
  private a = 0;
  private b = 0;
  private previous = 0;
  private older = 0;

  tune(frequency: number, width: number) {
    const r = Math.exp((-Math.PI * width) / sampleRate);
    this.a = 2 * r * Math.cos((tau * frequency) / sampleRate);
    this.b = -r * r;
  }

  filter(input: number) {
    const sample = (1 - this.a - this.b) * input + this.a * this.previous + this.b * this.older;
    this.older = this.previous;
    this.previous = sample;
    return sample;
  }
}

function* renderVoice(context: AudioContext, { points, level, rasp = 0 }: Phrase): Generator<void, AudioBuffer> {
  const duration = points[points.length - 1]![0];
  const buffer = context.createBuffer(1, duration * samplesPerMillisecond, sampleRate);
  const samples = buffer.getChannelData(0);
  const first = new Resonance(),
    second = new Resonance(),
    third = new Resonance(),
    fourth = new Resonance();
  fourth.tune(5530, 670);
  let phase = 0,
    cycle = 0,
    jitter = 1,
    shimmer = 1,
    peak = 0;
  let previous = 0,
    flutter = 1,
    growl = 0;
  let i = 0;
  for (let p = 1; p < points.length; p++) {
    const from = points[p - 1]!,
      to = points[p]!;
    const end = to[0] * samplesPerMillisecond;
    const start = i;
    for (; i < end; i++) {
      if (i % 1024 === 0 && i !== 0) yield;
      const t = i / sampleRate;
      const mix = (i - start) / (end - start);
      const move = mix * mix * (3 - 2 * mix);
      const breath = from[4] + move * (to[4] - from[4]);
      const volume = from[2] + move * (to[2] - from[2]);
      const pitch = from[1] + move * (to[1] - from[1]);
      // Retune once a millisecond, keeping each filter's state across vowels.
      if (i % samplesPerMillisecond === 0) {
        const a = from[3],
          b = to[3];
        const stretch = 1 - 0.22 * rasp + 0.013 * Math.sin(37 * t);
        first.tune((a[0] + move * (b[0] - a[0])) * stretch, 185 + 90 * breath + 100 * rasp);
        second.tune((a[1] + move * (b[1] - a[1])) * stretch, 267 + 93 * breath + 140 * rasp);
        third.tune((a[2] + move * (b[2] - a[2])) * stretch, 420 + 160 * breath + 160 * rasp);
        flutter = 1 + (0.017 + rasp * 0.042) * Math.sin(43 * t + Math.sin(23 * t)) + 0.011 * Math.sin(91 * t);
        growl = 0.22 * Math.sin(t * 151);
      }
      phase += (pitch * jitter * flutter) / sampleRate;
      if (phase >= 1) {
        phase -= 1;
        cycle++;
        jitter = 1 + (Math.random() - 0.5) * (0.061 + rasp * 0.13);
        shimmer = 1 + (Math.random() - 0.5) * (0.18 + rasp * 0.24);
      }
      // Air builds slowly, cuts off sharply, then leaves a breathy gap.
      const close = 0.157 + 0.11 * breath - 0.047 * rasp;
      const pulse =
        phase < 0.48
          ? Math.sin((Math.PI * phase) / 0.48)
          : phase < 0.48 + close
            ? (-0.48 / close) * Math.sin((Math.PI * (phase - 0.48)) / close)
            : 0;
      // Uneven successive pulses add a subharmonic to the little monster's growl.
      const snarl = 1 - rasp * (0.75 * (cycle % 2) + growl);
      const voiced = pulse * shimmer * (1 - breath) * snarl;
      const air = (Math.random() * 2 - 1) * (0.035 + breath * 1.18 + rasp * 0.14);
      const throat = fourth.filter(third.filter(second.filter(first.filter(voiced + air))));
      previous += 0.6 * (throat - previous);
      // Two quiet, early room reflections at 13 and 30 ms.
      const reflections = (samples[i - 313] ?? 0) * 0.14 + (samples[i - 709] ?? 0) * 0.09;
      const sample = reflections + volume * Math.tanh(previous * 0.125 + voiced * 0.096);
      samples[i] = sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  }
  const gain = level / Math.max(peak, 0.01);
  for (let j = 0; j < samples.length; j++) samples[j] = samples[j]! * gain * Math.min(1, (samples.length - 1 - j) / 200);
  return buffer;
}

const voices = new Map<Phrase, AudioBuffer>();
const inProgress = new Map<Phrase, Generator<void, AudioBuffer>>();

/** A cue needed immediately can finish its pending synthesis synchronously. */
function renderUntil(context: AudioContext, phrase: Phrase, deadline = Infinity) {
  const cached = voices.get(phrase);
  if (cached) return cached;
  let rendering = inProgress.get(phrase);
  if (!rendering) {
    rendering = renderVoice(context, phrase);
    inProgress.set(phrase, rendering);
  }
  do {
    const step = rendering.next();
    if (step.done) {
      voices.set(phrase, step.value);
      inProgress.delete(phrase);
      return step.value;
    }
  } while (performance.now() < deadline);
  return null;
}

/** Warm the five short clips from the first touch, leaving time for the game between slices. */
export function prepareCyrusVoice(context: AudioContext) {
  const pending = [cry, giggle, relieved, roar, sob];
  function warm() {
    if (context.state === "closed") return;
    const deadline = performance.now() + 2;
    while (pending.length && renderUntil(context, pending[0]!, deadline)) {
      pending.shift();
      if (performance.now() >= deadline) break;
    }
    if (pending.length) setTimeout(warm, 12);
  }
  setTimeout(warm, 12);
}

let crying: GainNode | null = null;
let secondCry = false;

function play(context: AudioContext, output: AudioNode, phrase: Phrase) {
  const source = context.createBufferSource();
  source.buffer = renderUntil(context, phrase);
  // Vary timing and pitch subtly to keep repeated cries from sounding looped.
  source.playbackRate.value = 0.965 + Math.random() * 0.07;
  source.connect(output);
  source.onended = () => {
    if (crying === output) crying = null;
  };
  source.start();
}

export function quietCry() {
  crying?.gain.setTargetAtTime(0, crying.context.currentTime, 0.022);
  crying = null;
}

export const cyrusVoice = {
  cryStarted(context: AudioContext, output: AudioNode) {
    quietCry();
    crying = context.createGain();
    crying.connect(output);
    play(context, crying, secondCry ? sob : cry);
    secondCry = !secondCry;
  },
  crySoothed(context: AudioContext, output: AudioNode) {
    quietCry();
    play(context, output, relieved);
  },
  cyrusPickedUp(context: AudioContext, output: AudioNode) {
    play(context, output, giggle);
  },
  gremlinRoar(context: AudioContext, output: AudioNode) {
    play(context, output, roar);
  },
};
