import {
  type FloorPosition,
  type InteractiveObjectDefinition,
  interactiveObjectDefinitions,
  looseItemDefinitions,
  pickStartingClutterSpots,
  roleStartingPositions,
} from "../apartment/index.ts";
import { createSeededRandomNumberGenerator, pickDistinctItemsWithSeededRandom } from "../random/index.ts";
import { createInitialGoblinState, type GoblinState } from "./goblin.ts";
import { gameTuning } from "./tuning.ts";

export type PlayerRole = "parent" | "cyrus";

/**
 * The life of one round:
 * waitingForPlayers → tidyUpRush (30 s, Cyrus asleep) → cyrusAwake (the 2 in-game hours) → finished.
 */
export type GamePhase = "waitingForPlayers" | "tidyUpRush" | "cyrusAwake" | "finished";

export type RoundEndReason =
  | "cyrusFellAsleepSafely"
  | "tooManyBooBoos"
  | "parentSanityRanOut"
  | "parentForfeitedByDisconnecting"
  | "cyrusForfeitedByDisconnecting"
  | "parentLeftTheGame"
  | "cyrusLeftTheGame";

/**
 * Where a loose item (see apartment/loose-items.ts) is right now. Exactly one of these at
 * a time, so an item can never be both on the floor and in someone's hands.
 */
export type LooseItemWhereabouts =
  | { readonly kind: "onFloor"; readonly position: FloorPosition }
  /** In the parent's hands, on the way to its home. The parent carries one thing at a time. */
  | { readonly kind: "carriedByParent" }
  /** Cyrus has it: carrying it off somewhere, grabbing it or chewing it (see CyrusStatus.itemInCyrusHands). */
  | { readonly kind: "inCyrusHands" }
  | { readonly kind: "putAway" }
  /** Swallowed: gone for the rest of the round (and it cost a boo-boo). */
  | { readonly kind: "eaten" };

export interface LooseItemState {
  readonly looseItemIdentifier: string;
  readonly whereabouts: LooseItemWhereabouts;
}

/**
 * Something in Cyrus's hands: he's going for something he shouldn't eat. First he grabs it
 * (a short window), then he chews it while the Uh-oh countdown runs. The parent can take it
 * off him at any stage.
 */
export interface ItemInCyrusHands {
  readonly looseItemIdentifier: string;
  readonly stage: "grabbing" | "chewing";
  /** Time left in the grabbing or chewing stage. */
  readonly millisecondsLeftInStage: number;
}

/**
 * A mess Cyrus is slipping on. `messKey` names it: "looseItem:<identifier>" for a loose
 * item on the floor, "object:<identifier>" for something knocked over.
 */
export interface SlippingOnMess {
  readonly messKey: string;
  /** 0 = just started, 1 = falls (boo-boo). */
  readonly slipMeterFraction: number;
}

/** True while Cyrus is grabbing or chewing something (the only things he ever holds), with a boo-boo at the end. */
export function isCyrusTryingToEatSomething(itemInCyrusHands: ItemInCyrusHands | null): boolean {
  return itemInCyrusHands !== null;
}

/** What's going on with each interactive object right now. Furniture with no changing state has no entry. */
export type InteractiveObjectState =
  | { readonly objectKind: "openable"; readonly isOpen: boolean; readonly isLocked: boolean }
  | { readonly objectKind: "tippable"; readonly tippableStatus: "onSurface" | "onFloor" | "cleanedUp" }
  /** A door between rooms (Cyrus opens a shut one by holding his button and pushing; see doors-and-climbing.ts). */
  | { readonly objectKind: "door"; readonly isOpen: boolean };

/** Cyrus's four ability slots: Space, 1, 2, 3 on a keyboard. */
export type CyrusAbility = "cry" | "soilDiaper" | "gremlinMode" | "wriggle";

/** Power-ups the parent earns from tasks finished on time (milestone 5b), held in slots 1–3. */
export type PowerUpType =
  | "cabinetLock"
  | "drawerLatch"
  | "pacifier"
  | "babyGate"
  | "playpen"
  | "highChair"
  | "squeakyToy"
  | "fancyCoffee";

/** One of the parent's power-up slots: a stack of the same item. */
export interface PowerUpSlot {
  readonly powerUpType: PowerUpType;
  readonly quantity: number;
}

/** The parent's household jobs, Overcooked-style (see task-tickets.ts). */
export type TaskType = "loadDishwasher" | "chopVegetables" | "makeBottle" | "takeOutTrash" | "answerWorkCall";

/** An order ticket on the rail: finish its steps before the timer runs out to earn its power-up. */
export interface TaskTicket {
  readonly ticketNumber: number;
  readonly taskType: TaskType;
  readonly completedStepCount: number;
  readonly millisecondsRemaining: number;
  readonly rewardPowerUp: PowerUpType;
}

/** Cyrus stuck in something until he escapes it with a little minigame. */
export interface CyrusContainment {
  readonly containmentKind: "squeakyToy" | "highChair" | "playpen";
  /** Presses still needed to get free (squeak along, throw peas, wriggle). */
  readonly escapePressesRemaining: number;
  /** He gets free on his own after this long anyway, so nobody is stuck forever. */
  readonly millisecondsRemaining: number;
  /** Where the high chair or playpen stands (the squeaky toy goes wherever he is). */
  readonly position: FloorPosition;
}

/**
 * Something a player is holding the button down for, filling a progress bar: the parent
 * soothing, changing or doing a chore step; Cyrus pushing a heavy door open.
 */
export interface HeldInteraction {
  readonly action: string;
  readonly targetIdentifier: string | null;
  readonly millisecondsHeld: number;
  readonly millisecondsRequired: number;
}

export interface CyrusStatus {
  /** Something he's carrying off, grabbing or chewing, if any. A finished chew is a boo-boo. */
  readonly itemInCyrusHands: ItemInCyrusHands | null;
  /** The furniture he's standing on, if any; the wobble meter fills while this is set. */
  readonly climbingObjectIdentifier: string | null;
  /**
   * Risky things he's just done, and how long until he can do each again. Keys are
   * "climb:<furniture>" and "slip:<mess key>" (see doors-and-climbing.ts). The countdown
   * starts when he's off it (climbed down, tumbled, slid out, or got rescued), so he can't
   * go straight back up the same couch or into the same dishes; anything else is fair game.
   */
  readonly doItAgainCooldownMillisecondsByTarget: Readonly<Record<string, number>>;
  /**
   * Sliding about in a mess on the floor (he chose to, with his button): a slip meter fills
   * while he's stuck there, and a full meter is a boo-boo. Null when he isn't. See mess-hazards.ts.
   */
  readonly slippingOnMess: SlippingOnMess | null;
  /** 0 = steady, 1 = falls off (boo-boo). */
  readonly wobbleMeterFraction: number;
  readonly isBeingCarried: boolean;

  /** Milliseconds until each ability can be used again (0 = ready). Wriggle has no cooldown. */
  readonly abilityCooldownMillisecondsRemaining: Readonly<Record<Exclude<CyrusAbility, "wriggle">, number>>;
  /** Crying until the parent soothes him; drains sanity meanwhile. */
  readonly isCrying: boolean;
  readonly hasDirtyDiaper: boolean;
  readonly dirtyDiaperMillisecondsElapsed: number;
  /** A dirty diaper causes at most one boo-boo, however long it's left. */
  readonly hasDirtyDiaperAlreadyCausedBooBoo: boolean;
  readonly soiledDiaperCount: number;
  /** Gremlin mode: first he roars (standing still), then he's fast. */
  readonly gremlinRoarMillisecondsRemaining: number;
  readonly gremlinSpeedBurstMillisecondsRemaining: number;
  /** Set while he's busy with a squeaky toy or stuck in a high chair or playpen. */
  readonly containment: CyrusContainment | null;
  /** Something he's holding his button down for (pushing a door open), with its progress bar. */
  readonly heldInteraction: HeldInteraction | null;
}

export interface ParentStatus {
  /** Counts down while carrying Cyrus; null when not carrying. At 0 the parent has to put him down. */
  readonly carryMillisecondsRemaining: number | null;
  /** Counts down after putting Cyrus down; "Pick up" is unavailable until it reaches 0. */
  readonly pickUpCooldownMillisecondsRemaining: number;
  /**
   * True when the current carry started as a rescue off wobbly furniture. Rescues are
   * free: they don't need the ability to be ready and don't start the cooldown.
   */
  readonly isCurrentCarryAFreeRescue: boolean;
  readonly heldInteraction: HeldInteraction | null;
  /**
   * How much longer the open chores' timers are stopped for, because Cyrus started crying
   * or filled his diaper and the parent has to go to him first. 0 when they're running.
   */
  readonly ticketTimersPausedMillisecondsRemaining: number;
  /** The loose item in the parent's hands (taking it home), if any. Hands full means no chores and no picking up Cyrus. */
  readonly carriedLooseItemIdentifier: string | null;
  /** Slots 1, 2, 3. Empty slots are null. */
  readonly powerUpSlots: readonly (PowerUpSlot | null)[];
}

/** A short line for the HUD's "what just happened" feed. Numbered so the client can animate new ones. */
export interface RecentHappening {
  readonly happeningNumber: number;
  readonly description: string;
}

/**
 * Everything the referee (the game room server) needs to decide who is winning.
 * Plain data only, so it can be sent over the wire, snapshotted in tests and compared.
 */
export interface GameState {
  readonly phase: GamePhase;
  /** Milliseconds spent in the current phase; resets on each phase change. */
  readonly millisecondsElapsedInCurrentPhase: number;
  readonly parentSanity: number;
  readonly booBooCount: number;
  readonly winningRole: PlayerRole | null;
  readonly roundEndReason: RoundEndReason | null;
  /** Kept on the state so any round can be replayed from its first snapshot. */
  readonly randomSeed: number;
  /** Every loose item in play this round, in a fixed order. */
  readonly looseItems: readonly LooseItemState[];
  /** Where each player is standing, as last accepted by the referee. */
  readonly playerPositions: Readonly<Record<PlayerRole, FloorPosition>>;
  readonly objectStates: Readonly<Record<string, InteractiveObjectState>>;
  readonly cyrusStatus: CyrusStatus;
  readonly parentStatus: ParentStatus;
  readonly recentHappenings: readonly RecentHappening[];
  /** Open order tickets, oldest first (at most 3). */
  readonly taskTickets: readonly TaskTicket[];
  readonly nextTicketNumber: number;
  /** Tickets finished on time this round (shown on the result card). */
  readonly completedTicketCount: number;
  readonly millisecondsUntilNextTicket: number;
  /** Seeded random generator state for tickets and rewards, kept in the state so rounds replay exactly. */
  readonly randomNumberGeneratorState: number;
  /** The goblin that keeps the apartment messy (see goblin.ts). */
  readonly goblin: GoblinState;
}

function createStartingObjectState(objectDefinition: InteractiveObjectDefinition): InteractiveObjectState | null {
  switch (objectDefinition.objectKind) {
    case "openable":
      return { objectKind: "openable", isOpen: false, isLocked: false };
    case "tippable":
      return { objectKind: "tippable", tippableStatus: "onSurface" };
    case "door":
      return { objectKind: "door", isOpen: !objectDefinition.startsClosed };
    case "station":
    case "climbable":
    case "solidFurniture":
      return null;
  }
}

export function createInitialGameState(options: { readonly randomSeed: number }): GameState {
  const nextRandomNumber = createSeededRandomNumberGenerator(options.randomSeed);
  // Some loose items are in every round; a seeded handful of the random clutter joins them.
  const chosenRandomClutterIdentifiers = new Set(
    pickDistinctItemsWithSeededRandom(
      looseItemDefinitions.filter((looseItemDefinition) => looseItemDefinition.isRandomClutter),
      gameTuning.startingRandomClutterCount,
      nextRandomNumber,
    ).map((looseItemDefinition) => looseItemDefinition.looseItemIdentifier),
  );

  const looseItemsInThisRound = looseItemDefinitions.filter(
    (looseItemDefinition) =>
      !looseItemDefinition.isRandomClutter || chosenRandomClutterIdentifiers.has(looseItemDefinition.looseItemIdentifier),
  );
  // Everything that starts on the floor gets a random spot, anywhere in the apartment and well away from its home.
  const startingClutterSpots = pickStartingClutterSpots(
    looseItemsInThisRound.filter((looseItemDefinition) => looseItemDefinition.startsOut.where === "onFloor"),
    nextRandomNumber,
  );

  const objectStates: Record<string, InteractiveObjectState> = {};
  for (const objectDefinition of interactiveObjectDefinitions) {
    const startingObjectState = createStartingObjectState(objectDefinition);
    if (startingObjectState) {
      objectStates[objectDefinition.objectIdentifier] = startingObjectState;
    }
  }

  return {
    phase: "waitingForPlayers",
    millisecondsElapsedInCurrentPhase: 0,
    parentSanity: gameTuning.startingParentSanity,
    booBooCount: 0,
    winningRole: null,
    roundEndReason: null,
    randomSeed: options.randomSeed,
    looseItems: looseItemsInThisRound.map((looseItemDefinition): LooseItemState => {
      const startingSpot = startingClutterSpots.get(looseItemDefinition.looseItemIdentifier);
      return {
        looseItemIdentifier: looseItemDefinition.looseItemIdentifier,
        whereabouts: startingSpot ? { kind: "onFloor", position: startingSpot } : { kind: "putAway" },
      };
    }),
    playerPositions: { parent: roleStartingPositions.parent, cyrus: roleStartingPositions.cyrus },
    objectStates,
    cyrusStatus: {
      itemInCyrusHands: null,
      climbingObjectIdentifier: null,
      doItAgainCooldownMillisecondsByTarget: {},
      slippingOnMess: null,
      wobbleMeterFraction: 0,
      isBeingCarried: false,
      abilityCooldownMillisecondsRemaining: { cry: 0, soilDiaper: 0, gremlinMode: 0 },
      isCrying: false,
      hasDirtyDiaper: false,
      dirtyDiaperMillisecondsElapsed: 0,
      hasDirtyDiaperAlreadyCausedBooBoo: false,
      soiledDiaperCount: 0,
      gremlinRoarMillisecondsRemaining: 0,
      gremlinSpeedBurstMillisecondsRemaining: 0,
      containment: null,
      heldInteraction: null,
    },
    parentStatus: {
      carryMillisecondsRemaining: null,
      pickUpCooldownMillisecondsRemaining: 0,
      isCurrentCarryAFreeRescue: false,
      heldInteraction: null,
      ticketTimersPausedMillisecondsRemaining: 0,
      carriedLooseItemIdentifier: null,
      powerUpSlots: Array.from({ length: gameTuning.parentPowerUpSlotCount }, () => null),
    },
    recentHappenings: [],
    taskTickets: [],
    nextTicketNumber: 1,
    completedTicketCount: 0,
    millisecondsUntilNextTicket: gameTuning.firstTaskTicketDelayInMilliseconds,
    // Offset from the loose-item seed so tickets don't repeat the clutter's random sequence.
    randomNumberGeneratorState: (options.randomSeed ^ 0x9e3779b9) >>> 0,
    goblin: createInitialGoblinState(),
  };
}

export function isRoundInProgress(gameState: GameState): boolean {
  return gameState.phase === "tidyUpRush" || gameState.phase === "cyrusAwake";
}

export function getOpposingRole(role: PlayerRole): PlayerRole {
  return role === "parent" ? "cyrus" : "parent";
}

/** Adds a line to the HUD feed, keeping only the most recent few. */
export function addRecentHappening(gameState: GameState, description: string): GameState {
  const previousHappeningNumber = gameState.recentHappenings.at(-1)?.happeningNumber ?? 0;
  return {
    ...gameState,
    recentHappenings: [...gameState.recentHappenings, { happeningNumber: previousHappeningNumber + 1, description }].slice(
      -gameTuning.recentHappeningsToKeep,
    ),
  };
}

/** Loose items lying on the floor plus anything knocked off a surface: each one drains sanity. */
export function countMessItemsOnTheFloor(gameState: GameState): number {
  const looseItemsOnTheFloor = gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "onFloor").length;
  const knockedDownObjects = Object.values(gameState.objectStates).filter(
    (objectState) => objectState.objectKind === "tippable" && objectState.tippableStatus === "onFloor",
  ).length;
  return looseItemsOnTheFloor + knockedDownObjects;
}
