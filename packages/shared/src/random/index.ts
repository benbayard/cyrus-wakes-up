/**
 * Seeded pseudo-random numbers.
 *
 * Game rules never call Math.random(). They take a seed instead, so that a test (or a
 * bug report) can replay exactly the same round: the same messy apartment, the same
 * order tickets, the same everything. Mulberry32 is tiny, fast and good enough for
 * gameplay variety; it is not meant for anything security-related.
 */
export type SeededRandomNumberGenerator = () => number;

export function createSeededRandomNumberGenerator(randomSeed: number): SeededRandomNumberGenerator {
  // Force the seed into an unsigned 32-bit integer so any number (including negatives
  // or fractions coming from tests) produces a valid, deterministic sequence.
  let internalGeneratorState = randomSeed >>> 0;

  return function nextRandomNumberBetweenZeroAndOne(): number {
    internalGeneratorState = (internalGeneratorState + 0x6d2b79f5) >>> 0;
    let mixedBits = internalGeneratorState;
    mixedBits = Math.imul(mixedBits ^ (mixedBits >>> 15), mixedBits | 1);
    mixedBits ^= mixedBits + Math.imul(mixedBits ^ (mixedBits >>> 7), mixedBits | 61);
    return ((mixedBits ^ (mixedBits >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks `numberOfItemsToPick` distinct items, in a seed-determined order. */
export function pickDistinctItemsWithSeededRandom<ItemType>(
  candidateItems: readonly ItemType[],
  numberOfItemsToPick: number,
  nextRandomNumber: SeededRandomNumberGenerator,
): ItemType[] {
  // Fisher–Yates shuffle on a copy, then take the front of the shuffled list.
  const shuffledCandidates = [...candidateItems];
  for (let currentIndex = shuffledCandidates.length - 1; currentIndex > 0; currentIndex -= 1) {
    const swapIndex = Math.floor(nextRandomNumber() * (currentIndex + 1));
    const itemAtCurrentIndex = shuffledCandidates[currentIndex] as ItemType;
    shuffledCandidates[currentIndex] = shuffledCandidates[swapIndex] as ItemType;
    shuffledCandidates[swapIndex] = itemAtCurrentIndex;
  }
  return shuffledCandidates.slice(0, Math.max(0, Math.min(numberOfItemsToPick, shuffledCandidates.length)));
}

/**
 * One step of the same Mulberry32 generator, for code that keeps the generator's state in
 * plain data (the game state travels over the network, so it can't hold a closure).
 * Returns a number in [0, 1) and the state to store for next time.
 */
export function drawRandomFractionFromStoredState(storedGeneratorState: number): {
  readonly randomFraction: number;
  readonly nextGeneratorState: number;
} {
  const nextGeneratorState = (storedGeneratorState + 0x6d2b79f5) >>> 0;
  let mixedBits = nextGeneratorState;
  mixedBits = Math.imul(mixedBits ^ (mixedBits >>> 15), mixedBits | 1);
  mixedBits ^= mixedBits + Math.imul(mixedBits ^ (mixedBits >>> 7), mixedBits | 61);
  return { randomFraction: ((mixedBits ^ (mixedBits >>> 14)) >>> 0) / 4294967296, nextGeneratorState };
}
