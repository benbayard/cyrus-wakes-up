import type { SoundCue } from "@cyrus/shared/game-rules";

/**
 * Every sound in the game is synthesized with the Web Audio API: a few oscillators and some
 * filtered noise per cue. That keeps the download at zero bytes of audio, keeps the sounds
 * cartoonish (which suits a toddler's birthday), and means a sound can't fail to load.
 *
 * Phones only allow audio after the player touches the screen, so the audio context is created
 * lazily and resumed on the first tap or key press (see unlockAudioOnFirstInteraction).
 */

let sharedAudioContext: AudioContext | null = null;
let masterVolumeNode: GainNode | null = null;
let cachedWhiteNoiseBuffer: AudioBuffer | null = null;

const mutePreferenceStorageKey = "cyrus-wakes-up:sound-muted";
let isSoundMuted = readStoredMutePreference();
const muteChangeListeners = new Set<() => void>();

function readStoredMutePreference(): boolean {
  try {
    return globalThis.localStorage?.getItem(mutePreferenceStorageKey) === "true";
  } catch {
    // Storage can throw in private browsing or embedded previews; default to sound on.
    return false;
  }
}

export function getIsSoundMuted(): boolean {
  return isSoundMuted;
}

export function setIsSoundMuted(shouldMute: boolean): void {
  isSoundMuted = shouldMute;
  try {
    globalThis.localStorage?.setItem(mutePreferenceStorageKey, String(shouldMute));
  } catch {
    // Not remembering the choice between visits is fine.
  }
  for (const notifyListener of muteChangeListeners) {
    notifyListener();
  }
}

/** For useSyncExternalStore: re-render the mute button whenever the setting changes. */
export function subscribeToMuteChanges(onChange: () => void): () => void {
  muteChangeListeners.add(onChange);
  return () => muteChangeListeners.delete(onChange);
}

function getAudioContext(): AudioContext | null {
  if (sharedAudioContext) {
    return sharedAudioContext;
  }
  const AudioContextConstructor =
    globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) {
    return null;
  }
  sharedAudioContext = new AudioContextConstructor();
  masterVolumeNode = sharedAudioContext.createGain();
  // Kept moderate: two phones close together at a party shouldn't be piercing.
  masterVolumeNode.gain.value = 0.35;
  masterVolumeNode.connect(sharedAudioContext.destination);
  return sharedAudioContext;
}

/** Call once; resumes (creates) the audio context on the first touch, click or key press. */
export function unlockAudioOnFirstInteraction(): () => void {
  const resumeAudio = () => {
    void getAudioContext()?.resume();
  };
  window.addEventListener("pointerdown", resumeAudio);
  window.addEventListener("keydown", resumeAudio);
  return () => {
    window.removeEventListener("pointerdown", resumeAudio);
    window.removeEventListener("keydown", resumeAudio);
  };
}

interface ToneOptions {
  readonly startFrequencyInHertz: number;
  readonly endFrequencyInHertz?: number;
  readonly durationInSeconds: number;
  readonly waveform?: OscillatorType;
  readonly volume?: number;
  readonly delayInSeconds?: number;
  /** Wobbles the pitch: a crying wail or a wobbly-furniture warble. */
  readonly vibrato?: { readonly rateInHertz: number; readonly depthInHertz: number };
  /** Softens buzzy waveforms (sawtooth/square) so they sound cuddly rather than harsh. */
  readonly lowPassCutoffInHertz?: number;
}

function playTone(audioContext: AudioContext, outputNode: AudioNode, options: ToneOptions): void {
  const startTime = audioContext.currentTime + (options.delayInSeconds ?? 0);
  const endTime = startTime + options.durationInSeconds;
  const oscillator = audioContext.createOscillator();
  oscillator.type = options.waveform ?? "sine";
  oscillator.frequency.setValueAtTime(options.startFrequencyInHertz, startTime);
  if (options.endFrequencyInHertz !== undefined) {
    oscillator.frequency.exponentialRampToValueAtTime(options.endFrequencyInHertz, endTime);
  }

  // Quick attack, smooth exponential release: no clicks at the start or end.
  const envelope = audioContext.createGain();
  const peakVolume = options.volume ?? 0.5;
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(peakVolume, startTime + Math.min(0.02, options.durationInSeconds / 4));
  envelope.gain.exponentialRampToValueAtTime(0.0001, endTime);

  let lastNodeInChain: AudioNode = oscillator;
  if (options.lowPassCutoffInHertz !== undefined) {
    const lowPassFilter = audioContext.createBiquadFilter();
    lowPassFilter.type = "lowpass";
    lowPassFilter.frequency.value = options.lowPassCutoffInHertz;
    lastNodeInChain.connect(lowPassFilter);
    lastNodeInChain = lowPassFilter;
  }
  lastNodeInChain.connect(envelope).connect(outputNode);

  if (options.vibrato) {
    const vibratoOscillator = audioContext.createOscillator();
    const vibratoDepth = audioContext.createGain();
    vibratoOscillator.frequency.value = options.vibrato.rateInHertz;
    vibratoDepth.gain.value = options.vibrato.depthInHertz;
    vibratoOscillator.connect(vibratoDepth).connect(oscillator.frequency);
    vibratoOscillator.start(startTime);
    vibratoOscillator.stop(endTime);
  }
  oscillator.start(startTime);
  oscillator.stop(endTime + 0.02);
}

interface NoiseOptions {
  readonly durationInSeconds: number;
  readonly filterType?: BiquadFilterType;
  readonly startFilterFrequencyInHertz: number;
  readonly endFilterFrequencyInHertz?: number;
  readonly volume?: number;
  readonly delayInSeconds?: number;
}

function getWhiteNoiseBuffer(audioContext: AudioContext): AudioBuffer {
  if (!cachedWhiteNoiseBuffer) {
    const oneSecondOfSamples = audioContext.sampleRate;
    cachedWhiteNoiseBuffer = audioContext.createBuffer(1, oneSecondOfSamples, audioContext.sampleRate);
    const noiseSamples = cachedWhiteNoiseBuffer.getChannelData(0);
    for (let sampleIndex = 0; sampleIndex < noiseSamples.length; sampleIndex += 1) {
      noiseSamples[sampleIndex] = Math.random() * 2 - 1;
    }
  }
  return cachedWhiteNoiseBuffer;
}

/** Filtered noise: whooshes, thumps, the rumble under a roar. */
function playNoise(audioContext: AudioContext, outputNode: AudioNode, options: NoiseOptions): void {
  const startTime = audioContext.currentTime + (options.delayInSeconds ?? 0);
  const endTime = startTime + options.durationInSeconds;
  const noiseSource = audioContext.createBufferSource();
  noiseSource.buffer = getWhiteNoiseBuffer(audioContext);
  noiseSource.loop = true;

  const noiseFilter = audioContext.createBiquadFilter();
  noiseFilter.type = options.filterType ?? "bandpass";
  noiseFilter.frequency.setValueAtTime(options.startFilterFrequencyInHertz, startTime);
  if (options.endFilterFrequencyInHertz !== undefined) {
    noiseFilter.frequency.exponentialRampToValueAtTime(options.endFilterFrequencyInHertz, endTime);
  }

  const envelope = audioContext.createGain();
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(options.volume ?? 0.4, startTime + 0.02);
  envelope.gain.exponentialRampToValueAtTime(0.0001, endTime);

  noiseSource.connect(noiseFilter).connect(envelope).connect(outputNode);
  noiseSource.start(startTime);
  noiseSource.stop(endTime + 0.02);
}

/** Plays a quick rising (or falling) run of notes, e.g. a reward jingle. */
function playArpeggio(
  audioContext: AudioContext,
  outputNode: AudioNode,
  frequenciesInHertz: readonly number[],
  options: { readonly secondsBetweenNotes: number; readonly noteDurationInSeconds: number; readonly waveform?: OscillatorType },
): void {
  frequenciesInHertz.forEach((frequencyInHertz, noteIndex) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: frequencyInHertz,
      durationInSeconds: options.noteDurationInSeconds,
      waveform: options.waveform ?? "triangle",
      volume: 0.4,
      delayInSeconds: noteIndex * options.secondsBetweenNotes,
    });
  });
}

// Note frequencies used in the jingles (equal temperament).
const noteFrequencies = {
  G4: 392,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
  E6: 1318.5,
} as const;

/** What each cue sounds like. */
const soundRecipes: Record<SoundCue, (audioContext: AudioContext, outputNode: AudioNode) => void> = {
  // A little lullaby: the round starts while Cyrus naps.
  napTimeChime: (audioContext, outputNode) =>
    playArpeggio(audioContext, outputNode, [noteFrequencies.E5, noteFrequencies.C5, noteFrequencies.G4], {
      secondsBetweenNotes: 0.28,
      noteDurationInSeconds: 0.6,
      waveform: "sine",
    }),
  // An alarm-clock-ish rising bell: he's up!
  cyrusWakesUp: (audioContext, outputNode) =>
    playArpeggio(audioContext, outputNode, [noteFrequencies.C5, noteFrequencies.E5, noteFrequencies.G5, noteFrequencies.C6], {
      secondsBetweenNotes: 0.09,
      noteDurationInSeconds: 0.35,
    }),
  // "Waaaah": a wailing, wobbling sawtooth, softened so it's funny rather than grating.
  cryStarted: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 520,
      endFrequencyInHertz: 400,
      durationInSeconds: 0.9,
      waveform: "sawtooth",
      volume: 0.35,
      vibrato: { rateInHertz: 7, depthInHertz: 25 },
      lowPassCutoffInHertz: 1800,
    });
  },
  // A soft "aww" coming down: calm again.
  crySoothed: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 660,
      endFrequencyInHertz: 440,
      durationInSeconds: 0.5,
      volume: 0.35,
    }),
  // A flappy "pbbbt", the comedy highlight for a one-year-old's party.
  diaperSoiled: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 110,
      endFrequencyInHertz: 70,
      durationInSeconds: 0.55,
      waveform: "sawtooth",
      volume: 0.5,
      vibrato: { rateInHertz: 28, depthInHertz: 30 },
      lowPassCutoffInHertz: 600,
    });
    playNoise(audioContext, outputNode, { durationInSeconds: 0.4, startFilterFrequencyInHertz: 300, volume: 0.2 });
  },
  // Sparkly-clean.
  diaperChanged: (audioContext, outputNode) =>
    playArpeggio(audioContext, outputNode, [noteFrequencies.G5, noteFrequencies.C6, noteFrequencies.E6], {
      secondsBetweenNotes: 0.06,
      noteDurationInSeconds: 0.25,
    }),
  // A tiny-dinosaur roar: a growly falling tone over rumbly noise.
  gremlinRoar: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 180,
      endFrequencyInHertz: 90,
      durationInSeconds: 1,
      waveform: "sawtooth",
      volume: 0.45,
      vibrato: { rateInHertz: 18, depthInHertz: 20 },
      lowPassCutoffInHertz: 900,
    });
    playNoise(audioContext, outputNode, {
      durationInSeconds: 1,
      filterType: "lowpass",
      startFilterFrequencyInHertz: 900,
      endFilterFrequencyInHertz: 200,
      volume: 0.35,
    });
  },
  // The goblin creeping out of the trash can: a quick, wicked little "hee-hee-hee".
  goblinAppeared: (audioContext, outputNode) => {
    for (const [noteIndex, startFrequencyInHertz] of [880, 940, 1000].entries()) {
      setTimeout(
        () =>
          playTone(audioContext, outputNode, {
            startFrequencyInHertz,
            endFrequencyInHertz: startFrequencyInHertz * 0.8,
            durationInSeconds: 0.11,
            waveform: "square",
            volume: 0.22,
            lowPassCutoffInHertz: 2400,
          }),
        noteIndex * 120,
      );
    }
  },
  // Something dumped on the floor: a soft "plop".
  goblinDroppedSomething: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 260,
      endFrequencyInHertz: 120,
      durationInSeconds: 0.18,
      volume: 0.35,
    });
    playNoise(audioContext, outputNode, { durationInSeconds: 0.08, startFilterFrequencyInHertz: 700, volume: 0.15 });
  },
  // Shooed: a startled squeak that zips upward as it legs it.
  goblinShooed: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 600,
      endFrequencyInHertz: 1500,
      durationInSeconds: 0.3,
      waveform: "triangle",
      volume: 0.35,
    }),
  // A cartoon "bonk".
  booBoo: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 320,
      endFrequencyInHertz: 80,
      durationInSeconds: 0.35,
      volume: 0.6,
    });
    playNoise(audioContext, outputNode, {
      durationInSeconds: 0.12,
      filterType: "lowpass",
      startFilterFrequencyInHertz: 500,
      volume: 0.4,
    });
  },
  // "Uh-oh!": two notes, the second lower.
  uhOh: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 520,
      durationInSeconds: 0.18,
      waveform: "square",
      volume: 0.25,
      lowPassCutoffInHertz: 2000,
    });
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 390,
      durationInSeconds: 0.3,
      waveform: "square",
      volume: 0.25,
      delayInSeconds: 0.2,
      lowPassCutoffInHertz: 2000,
    });
  },
  // A "pop" as the parent fishes the thing out of his mouth.
  mouthedObjectFishedOut: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 400,
      endFrequencyInHertz: 950,
      durationInSeconds: 0.12,
      volume: 0.45,
    }),
  // A wobbly warble: he's up on the furniture.
  wobbleStarted: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 330,
      durationInSeconds: 0.6,
      waveform: "triangle",
      volume: 0.35,
      vibrato: { rateInHertz: 9, depthInHertz: 40 },
    }),
  // "Wheee!": up in the parent's arms.
  cyrusPickedUp: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 300,
      endFrequencyInHertz: 900,
      durationInSeconds: 0.3,
      waveform: "triangle",
      volume: 0.35,
    }),
  // A tiny tidy pop.
  clutterPutAway: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 700,
      endFrequencyInHertz: 1100,
      durationInSeconds: 0.08,
      volume: 0.35,
    }),
  // A kitchen-order "ding ding", like Overcooked.
  newTicket: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: noteFrequencies.E6,
      durationInSeconds: 0.25,
      waveform: "triangle",
      volume: 0.3,
    });
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: noteFrequencies.E6,
      durationInSeconds: 0.35,
      waveform: "triangle",
      volume: 0.3,
      delayInSeconds: 0.14,
    });
  },
  taskStepDone: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: noteFrequencies.A5,
      durationInSeconds: 0.3,
      waveform: "triangle",
      volume: 0.35,
    }),
  // A gentle game-show buzzer.
  ticketMissed: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 150,
      endFrequencyInHertz: 120,
      durationInSeconds: 0.4,
      waveform: "square",
      volume: 0.25,
      lowPassCutoffInHertz: 900,
    }),
  rewardEarned: (audioContext, outputNode) =>
    playArpeggio(audioContext, outputNode, [noteFrequencies.C5, noteFrequencies.E5, noteFrequencies.G5, noteFrequencies.C6], {
      secondsBetweenNotes: 0.07,
      noteDurationInSeconds: 0.3,
    }),
  // A swish as the power-up is used.
  powerUpUsed: (audioContext, outputNode) =>
    playNoise(audioContext, outputNode, {
      durationInSeconds: 0.35,
      startFilterFrequencyInHertz: 400,
      endFilterFrequencyInHertz: 3000,
      volume: 0.35,
    }),
  // A rubber-duck squeak for every escape press.
  escapePress: (audioContext, outputNode) =>
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 950,
      endFrequencyInHertz: 1500,
      durationInSeconds: 0.09,
      volume: 0.3,
    }),
  escapedContainment: (audioContext, outputNode) => {
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 400,
      endFrequencyInHertz: 950,
      durationInSeconds: 0.12,
      volume: 0.45,
    });
    playArpeggio(audioContext, outputNode, [noteFrequencies.G5, noteFrequencies.C6], {
      secondsBetweenNotes: 0.08,
      noteDurationInSeconds: 0.2,
    });
  },
  // A short fanfare.
  roundWon: (audioContext, outputNode) =>
    playArpeggio(
      audioContext,
      outputNode,
      [noteFrequencies.C5, noteFrequencies.C5, noteFrequencies.C5, noteFrequencies.G5, noteFrequencies.E5, noteFrequencies.C6],
      { secondsBetweenNotes: 0.14, noteDurationInSeconds: 0.3, waveform: "square" },
    ),
  // The sad trombone: wah, wah, wah, waaah.
  roundLost: (audioContext, outputNode) => {
    const slideNotesInHertz = [noteFrequencies.D5, 554.37, noteFrequencies.C5];
    slideNotesInHertz.forEach((frequencyInHertz, noteIndex) => {
      playTone(audioContext, outputNode, {
        startFrequencyInHertz: frequencyInHertz / 2,
        durationInSeconds: 0.4,
        waveform: "sawtooth",
        volume: 0.35,
        delayInSeconds: noteIndex * 0.45,
        lowPassCutoffInHertz: 1200,
      });
    });
    playTone(audioContext, outputNode, {
      startFrequencyInHertz: 493.88 / 2,
      endFrequencyInHertz: noteFrequencies.A4 / 2,
      durationInSeconds: 1.1,
      waveform: "sawtooth",
      volume: 0.35,
      delayInSeconds: 1.35,
      vibrato: { rateInHertz: 5, depthInHertz: 6 },
      lowPassCutoffInHertz: 1200,
    });
  },
};

export function playSoundCue(soundCue: SoundCue): void {
  if (isSoundMuted) {
    return;
  }
  const audioContext = getAudioContext();
  // Before the first tap the context is suspended; skip rather than queue a burst of old sounds.
  if (!audioContext || !masterVolumeNode || audioContext.state !== "running") {
    return;
  }
  soundRecipes[soundCue](audioContext, masterVolumeNode);
}
