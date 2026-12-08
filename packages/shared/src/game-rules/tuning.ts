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
  /** Each boo-boo also knocks the parent's sanity down by this much. */
  parentSanityLostPerBooBoo: 15,

  startingParentSanity: 70,
  maximumParentSanity: 100,

  /** A dropped phone pauses the round for this long before the other player wins by forfeit. */
  reconnectGracePeriodInMilliseconds: 30_000,
  /** The role intro card before a round: starts when both phones are ready, or after this long anyway. */
  roleIntroductionMaximumDurationInMilliseconds: 8_000,

  /** Base walking speeds in metres per second, before the parent's sanity multiplier. */
  parentBaseWalkingSpeedInMetresPerSecond: 2.4,
  cyrusBaseCrawlingSpeedInMetresPerSecond: 1.3,

  /** How often the game room server advances the clock and sends a snapshot (10 per second). */
  serverTickIntervalInMilliseconds: 100,
  /** How often each phone reports its own position (about 15 per second). */
  clientPositionReportIntervalInMilliseconds: 66,

  /** How many pieces of random clutter join the always-there loose items each round (see loose-items.ts). */
  startingRandomClutterCount: 4,

  /** How close (metres, from the player to the object's edge) you must be to interact with something. */
  interactionReachInMetres: 1.0,

  // ── Balance: how quickly Cyrus gets hurt ──────────────────────────────────
  // A Cyrus playing hard to win used to make the round nearly unwinnable for the parent, so
  // every danger now takes twice as long to turn into a boo-boo (time for the parent to get
  // there), and there's a breather between dangers (see cyrusTroubleBreatherInMilliseconds).

  /**
   * Cyrus going for something he shouldn't eat: he spends this long grabbing it, then the
   * Uh-oh countdown runs while he chews. The parent can take it off him any time before
   * the countdown ends; after that it's swallowed (a boo-boo).
   */
  cyrusGrabDurationInMilliseconds: 3_000,
  uhOhTimerDurationInMilliseconds: 8_000,
  /**
   * Slipping about in mess on the floor (Cyrus starts it with his button) fills the slip
   * meter in this long; a full meter is a boo-boo. Broken things (shards!) are quicker.
   */
  slipMeterFillDurationInMilliseconds: 9_000,
  brokenMessSlipMeterFillDurationInMilliseconds: 6_000,
  /** Standing on furniture fills the wobble meter in this long; a full meter means he falls (boo-boo). */
  wobbleMeterFillDurationInMilliseconds: 8_000,
  /**
   * After any trouble ends (climbing, sliding in a mess, chewing something), Cyrus can't get
   * into new trouble for this long: no climbing, sliding or putting things in his mouth. He
   * can still crawl about, make a mess, cry, open cabinets and use his other abilities.
   */
  cyrusTroubleBreatherInMilliseconds: 15_000,
  /**
   * After climbing a piece of furniture or sliding about in a mess, Cyrus has to wait this
   * long before doing that same thing again (counted from when he's off it, however that
   * happened), so he can't hop up and down the couch or keep diving into the same dishes.
   * Other furniture and other messes are still fair game.
   */
  cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds: 30_000,

  // ── The goblin (see goblin.ts): what keeps the apartment messy ──────────────
  /** It comes out when fewer than this many messes are lying about… */
  goblinComesWhenFewerMessesThan: 3,
  /** …drops up to this many things per visit… */
  goblinMessesPerVisit: 3,
  /** …and then stays away this long before it can come again. */
  goblinCooldownAfterVisitInMilliseconds: 30_000,
  /** Not in the first moments after Cyrus wakes, even if the parent tidied everything during the rush. */
  goblinFirstVisitNoSoonerThanMilliseconds: 15_000,
  goblinScurryingSpeedInMetresPerSecond: 1.6,
  goblinRunningAwaySpeedInMetresPerSecond: 3.2,
  goblinPauseToDropSomethingInMilliseconds: 700,
  /** How close the parent has to get to shoo it (a bit more than arm's reach: it's a stamp and a "shoo!"). */
  goblinShooReachInMetres: 1.4,
  parentSanityGainedForShooingTheGoblin: 3,

  /**
   * When Cyrus starts crying or fills his diaper, the parent has to drop everything and go
   * to him, so the timers on their open chores stop for this long (topped up, not stacked,
   * if both happen together).
   */
  ticketTimersPauseWhenCyrusNeedsTheParentInMilliseconds: 10_000,

  /**
   * Doors: the parent opens or shuts one with a single press. Cyrus can't reach the
   * handle, so he has to hold his button and push a shut door this long to get it open
   * (letting go loses the progress, like the parent's chores).
   */
  cyrusPushDoorOpenHoldDurationInMilliseconds: 4_000,

  /** "Pick up Cyrus" is a parent ability: how long they can hold him, and the wait before they can again. */
  parentMaximumCarryDurationInMilliseconds: 8_000,
  parentPickUpCooldownInMilliseconds: 15_000,
  /** Carrying a wriggly one-year-old slows you down. */
  parentCarryingSpeedMultiplier: 0.8,
  /** Carrying a loose item home slows you down a little (not as much as carrying Cyrus). */
  parentCarryingItemSpeedMultiplier: 0.9,

  /** Every mess on the floor (leftover clutter, things Cyrus knocked down) slowly drains sanity. */
  parentSanityDrainPerMessItemPerSecond: 0.03,
  parentSanityLostWhenSomethingBreaks: 5,
  parentSanityGainedForCleaningUp: 3,
  /** Putting one loose item back where it belongs. */
  parentSanityGainedForPuttingItemAway: 2,
  /** Taking something off Cyrus before he swallows it. */
  parentSanityGainedForTakingItemFromCyrus: 3,

  // ── Cyrus's abilities (Space, 1, 2, 3) ──────────────────────────────────────
  /** Cry: the parent's sanity drains every second until they come and soothe him. */
  cryCooldownInMilliseconds: 25_000,
  parentSanityDrainPerSecondWhileCyrusCries: 1.5,
  /** Soothing: stand next to a crying Cyrus and hold the button this long. */
  sootheHoldDurationInMilliseconds: 2_000,
  parentSanityGainedForSoothing: 2,

  /** Soil diaper: a slow sanity drain until changed; unchanged for too long is a boo-boo (once per diaper). */
  soilDiaperCooldownInMilliseconds: 45_000,
  maximumSoiledDiapersPerRound: 3,
  parentSanityDrainPerSecondWhileDiaperIsDirty: 0.5,
  dirtyDiaperMillisecondsBeforeBooBoo: 20_000,
  /** Changing: carry Cyrus to the changing table and hold the button this long. */
  diaperChangeHoldDurationInMilliseconds: 3_000,
  parentSanityGainedForChangingDiaper: 3,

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
  /** Chores are the big sanity swings: finishing one restores this much, letting it run out costs this much. */
  parentSanityGainedForFinishingTicket: 10,
  parentSanityLostForMissedTicket: 10,

  // ── Power-ups ───────────────────────────────────────────────────────────────
  fancyCoffeeSanityBoost: 20,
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
 * Sanity sets the parent's speed for walking and tasks. Bands are checked top-down and
 * the first one whose minimum the sanity reaches wins.
 */
export const parentSanitySpeedBands = [
  { minimumSanity: 80, moodLabel: "Super parent", speedMultiplier: 1.25 },
  { minimumSanity: 40, moodLabel: "Coping", speedMultiplier: 1.0 },
  { minimumSanity: 20, moodLabel: "Frazzled", speedMultiplier: 0.85 },
  { minimumSanity: 0, moodLabel: "Running on fumes", speedMultiplier: 0.7 },
] as const;
