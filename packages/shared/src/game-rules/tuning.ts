/**
 * Every balance number in the game lives here, so playtest tweaks are a one-line change
 * and tests can reference the same values instead of hard-coding them.
 *
 * Values are starting guesses from the game plan doc ("Cyrus Wakes Up — Game Plan").
 */
export const gameTuning = {
  /** The parent's 30-second scramble before Cyrus wakes; the round clock is frozen during it. */
  tidyUpRushDurationInMilliseconds: 30_000,

  /** Two in-game hours are squeezed into this much real time. */
  awakeRoundDurationInRealMilliseconds: 5 * 60_000,
  awakeRoundDurationInInGameMinutes: 120,

  /** Cyrus wins the moment this many boo-boos happen. */
  booBooCountThatEndsTheRound: 3,
  /** Each boo-boo also knocks the parent's morale down by this much. */
  parentMoraleLostPerBooBoo: 15,

  startingParentMorale: 70,
  maximumParentMorale: 100,

  /** A dropped phone pauses the round for this long before the other player wins by forfeit. */
  reconnectGracePeriodInMilliseconds: 30_000,

  /** Base walking speeds in metres per second, before the parent's morale multiplier. */
  parentBaseWalkingSpeedInMetresPerSecond: 2.4,
  cyrusBaseCrawlingSpeedInMetresPerSecond: 1.3,

  /** How often the game room server advances the clock and sends a snapshot (10 per second). */
  serverTickIntervalInMilliseconds: 100,
  /** How often each phone reports its own position (about 15 per second). */
  clientPositionReportIntervalInMilliseconds: 66,

  /** How many clutter items the apartment starts with. */
  startingClutterItemCount: 5,
} as const;

/**
 * Morale sets the parent's speed for walking and tasks. Bands are checked top-down and
 * the first one whose minimum the morale reaches wins.
 */
export const parentMoraleSpeedBands = [
  { minimumMorale: 80, moodLabel: "Super parent", speedMultiplier: 1.25 },
  { minimumMorale: 40, moodLabel: "Coping", speedMultiplier: 1.0 },
  { minimumMorale: 20, moodLabel: "Frazzled", speedMultiplier: 0.85 },
  { minimumMorale: 0, moodLabel: "Running on fumes", speedMultiplier: 0.7 },
] as const;
