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
  /** The role intro card before a round: starts when both phones are ready, or after this long anyway. */
  roleIntroductionMaximumDurationInMilliseconds: 8_000,

  /** Base walking speeds in metres per second, before the parent's morale multiplier. */
  parentBaseWalkingSpeedInMetresPerSecond: 2.4,
  cyrusBaseCrawlingSpeedInMetresPerSecond: 1.3,

  /** How often the game room server advances the clock and sends a snapshot (10 per second). */
  serverTickIntervalInMilliseconds: 100,
  /** How often each phone reports its own position (about 15 per second). */
  clientPositionReportIntervalInMilliseconds: 66,

  /** How many clutter items the apartment starts with. */
  startingClutterItemCount: 5,

  /** How close (metres, from the player to the object's edge) you must be to interact with something. */
  interactionReachInMetres: 1.0,

  /** Cyrus put something in his mouth: the parent has this long to fish it out before it's a boo-boo. */
  uhOhTimerDurationInMilliseconds: 5_000,
  /** Standing on furniture fills the wobble meter in this long; a full meter means he falls (boo-boo). */
  wobbleMeterFillDurationInMilliseconds: 4_000,

  /** "Pick up Cyrus" is a parent ability: how long they can hold him, and the wait before they can again. */
  parentMaximumCarryDurationInMilliseconds: 8_000,
  parentPickUpCooldownInMilliseconds: 15_000,
  /** Carrying a wriggly one-year-old slows you down. */
  parentCarryingSpeedMultiplier: 0.8,

  /** Every mess on the floor (leftover clutter, things Cyrus knocked down) slowly drains morale. */
  parentMoraleDrainPerMessItemPerSecond: 0.03,
  parentMoraleLostWhenSomethingBreaks: 5,
  parentMoraleGainedForCleaningUp: 3,
  parentMoraleGainedForFishingSomethingOut: 2,

  // ── Cyrus's abilities (Space, 1, 2, 3) ──────────────────────────────────────
  /** Cry: the parent's morale drains every second until they come and soothe him. */
  cryCooldownInMilliseconds: 25_000,
  parentMoraleDrainPerSecondWhileCyrusCries: 1.5,
  /** Soothing: stand next to a crying Cyrus and hold the button this long. */
  sootheHoldDurationInMilliseconds: 2_000,
  parentMoraleGainedForSoothing: 2,

  /** Soil diaper: a slow morale drain until changed; unchanged for too long is a boo-boo (once per diaper). */
  soilDiaperCooldownInMilliseconds: 45_000,
  maximumSoiledDiapersPerRound: 3,
  parentMoraleDrainPerSecondWhileDiaperIsDirty: 0.5,
  dirtyDiaperMillisecondsBeforeBooBoo: 20_000,
  /** Changing: carry Cyrus to the changing table and hold the button this long. */
  diaperChangeHoldDurationInMilliseconds: 3_000,
  parentMoraleGainedForChangingDiaper: 3,

  /** Gremlin mode: a roar (he stands still), then a burst of double speed. */
  gremlinModeCooldownInMilliseconds: 30_000,
  gremlinRoarDurationInMilliseconds: 1_000,
  gremlinSpeedBurstDurationInMilliseconds: 5_000,
  gremlinSpeedMultiplier: 2,

  /** The parent's power-up slots (keys 1, 2, 3). Several of the same item stack in one slot. */
  parentPowerUpSlotCount: 3,

  // ── Task tickets (milestone 5b) ─────────────────────────────────────────────
  /** The first ticket arrives this long after Cyrus wakes; then one every interval (shorter in the second hour). */
  firstTaskTicketDelayInMilliseconds: 5_000,
  taskTicketIntervalFirstHourInMilliseconds: 20_000,
  taskTicketIntervalSecondHourInMilliseconds: 14_000,
  maximumOpenTaskTickets: 3,
  parentMoraleGainedForFinishingTicket: 4,
  parentMoraleLostForMissedTicket: 5,

  // ── Power-ups ───────────────────────────────────────────────────────────────
  fancyCoffeeMoraleBoost: 20,
  /** A pacifier stops crying on the spot and keeps Cyrus from crying again for a while. */
  pacifierCryCooldownInMilliseconds: 20_000,
  /** Escape minigames: presses needed, and the longest he can be kept busy. */
  squeakyToyEscapePresses: 6,
  squeakyToyMaximumDurationInMilliseconds: 5_000,
  highChairEscapePresses: 12,
  highChairMaximumDurationInMilliseconds: 12_000,
  playpenEscapePresses: 18,
  playpenMaximumDurationInMilliseconds: 15_000,

  /** How many recent happenings ("Cyrus pulled down the vase!") the HUD keeps. */
  recentHappeningsToKeep: 4,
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
