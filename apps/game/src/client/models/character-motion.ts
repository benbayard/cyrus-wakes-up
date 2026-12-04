/**
 * How a character is moving right now, measured from where it's actually drawn each frame.
 * Measuring the drawn position (rather than reading the joystick) means the other player's
 * character animates too, even though its position only arrives over the network.
 *
 * It's a plain mutable object: the scene writes it every frame and the models read it in
 * their own animation loop, so nothing re-renders 60 times a second.
 */
export interface CharacterMotion {
  /** Smoothed ground speed. */
  speedInMetresPerSecond: number;
}

export function createCharacterMotion(speedInMetresPerSecond = 0): CharacterMotion {
  return { speedInMetresPerSecond };
}

/**
 * Moves `currentValue` towards `targetValue`, covering most of the gap in about
 * 1/`ratePerSecond` seconds whatever the frame rate. Used to blend between poses so they
 * ease in and out instead of snapping.
 */
export function easeTowards(currentValue: number, targetValue: number, ratePerSecond: number, secondsElapsed: number): number {
  return currentValue + (targetValue - currentValue) * (1 - Math.exp(-ratePerSecond * secondsElapsed));
}

/** Clamps to 0…1. */
export function clampToUnitRange(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Animation clocks that advance with distance travelled rather than time, so feet don't
 * slide: walk twice as fast and the legs cycle twice as fast. Returns the new phase in
 * radians; one full cycle (2π) is one left step plus one right step.
 */
export function advanceStridePhase(
  currentPhaseInRadians: number,
  speedInMetresPerSecond: number,
  metresPerFullStrideCycle: number,
  secondsElapsed: number,
): number {
  return (
    (currentPhaseInRadians + (speedInMetresPerSecond * secondsElapsed * Math.PI * 2) / metresPerFullStrideCycle) %
    (Math.PI * 1000)
  );
}
