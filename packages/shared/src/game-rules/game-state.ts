import {
  clutterSpawnPoints,
  type FloorPosition,
  type InteractiveObjectDefinition,
  interactiveObjectDefinitions,
  roleStartingPositions,
} from "../apartment/index.ts";
import { createSeededRandomNumberGenerator, pickDistinctItemsWithSeededRandom } from "../random/index.ts";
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
  | "parentMoraleRanOut"
  | "parentForfeitedByDisconnecting"
  | "cyrusForfeitedByDisconnecting";

export interface ClutterItem {
  readonly clutterItemIdentifier: string;
  readonly position: FloorPosition;
  readonly isPutAway: boolean;
}

/** What's going on with each interactive object right now. Furniture with no changing state has no entry. */
export type InteractiveObjectState =
  | { readonly objectKind: "openable"; readonly isOpen: boolean }
  | { readonly objectKind: "tippable"; readonly tippableStatus: "onSurface" | "onFloor" | "cleanedUp" }
  | { readonly objectKind: "mouthable"; readonly mouthableStatus: "lyingAround" | "inCyrusMouth" | "putAwaySafely" | "eaten" };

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

/** Something the parent is holding the button down for, filling a progress bar (soothing, changing, tasks). */
export interface HeldInteraction {
  readonly action: string;
  readonly targetIdentifier: string | null;
  readonly millisecondsHeld: number;
  readonly millisecondsRequired: number;
}

export interface CyrusStatus {
  /** The object currently in his mouth, if any; the Uh-oh timer is running while this is set. */
  readonly mouthedObjectIdentifier: string | null;
  readonly uhOhMillisecondsRemaining: number | null;
  /** The furniture he's standing on, if any; the wobble meter fills while this is set. */
  readonly climbingObjectIdentifier: string | null;
  /** 0 = steady, 1 = falls off (boo-boo). */
  readonly wobbleMeterFraction: number;
  readonly isBeingCarried: boolean;

  /** Milliseconds until each ability can be used again (0 = ready). Wriggle has no cooldown. */
  readonly abilityCooldownMillisecondsRemaining: Readonly<Record<Exclude<CyrusAbility, "wriggle">, number>>;
  /** Crying until the parent soothes him; drains morale meanwhile. */
  readonly isCrying: boolean;
  readonly hasDirtyDiaper: boolean;
  readonly dirtyDiaperMillisecondsElapsed: number;
  /** A dirty diaper causes at most one boo-boo, however long it's left. */
  readonly hasDirtyDiaperAlreadyCausedBooBoo: boolean;
  readonly soiledDiaperCount: number;
  /** Gremlin mode: first he roars (standing still), then he's fast. */
  readonly gremlinRoarMillisecondsRemaining: number;
  readonly gremlinSpeedBurstMillisecondsRemaining: number;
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
  readonly parentMorale: number;
  readonly booBooCount: number;
  readonly winningRole: PlayerRole | null;
  readonly roundEndReason: RoundEndReason | null;
  /** Kept on the state so any round can be replayed from its first snapshot. */
  readonly randomSeed: number;
  readonly clutterItems: readonly ClutterItem[];
  /** Where each player is standing, as last accepted by the referee. */
  readonly playerPositions: Readonly<Record<PlayerRole, FloorPosition>>;
  readonly objectStates: Readonly<Record<string, InteractiveObjectState>>;
  readonly cyrusStatus: CyrusStatus;
  readonly parentStatus: ParentStatus;
  readonly recentHappenings: readonly RecentHappening[];
}

function createStartingObjectState(objectDefinition: InteractiveObjectDefinition): InteractiveObjectState | null {
  switch (objectDefinition.objectKind) {
    case "openable":
      return { objectKind: "openable", isOpen: false };
    case "tippable":
      return { objectKind: "tippable", tippableStatus: "onSurface" };
    case "mouthable":
      return { objectKind: "mouthable", mouthableStatus: "lyingAround" };
    case "climbable":
    case "station":
    case "solidFurniture":
      return null;
  }
}

export function createInitialGameState(options: { readonly randomSeed: number }): GameState {
  const nextRandomNumber = createSeededRandomNumberGenerator(options.randomSeed);
  const chosenClutterSpawnPoints = pickDistinctItemsWithSeededRandom(
    clutterSpawnPoints,
    gameTuning.startingClutterItemCount,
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
    parentMorale: gameTuning.startingParentMorale,
    booBooCount: 0,
    winningRole: null,
    roundEndReason: null,
    randomSeed: options.randomSeed,
    clutterItems: chosenClutterSpawnPoints.map((spawnPoint) => ({
      clutterItemIdentifier: spawnPoint.spawnPointIdentifier,
      position: spawnPoint.position,
      isPutAway: false,
    })),
    playerPositions: { parent: roleStartingPositions.parent, cyrus: roleStartingPositions.cyrus },
    objectStates,
    cyrusStatus: {
      mouthedObjectIdentifier: null,
      uhOhMillisecondsRemaining: null,
      climbingObjectIdentifier: null,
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
    },
    parentStatus: {
      carryMillisecondsRemaining: null,
      pickUpCooldownMillisecondsRemaining: 0,
      isCurrentCarryAFreeRescue: false,
      heldInteraction: null,
      powerUpSlots: Array.from({ length: gameTuning.parentPowerUpSlotCount }, () => null),
    },
    recentHappenings: [],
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

/** Clutter still lying around plus anything knocked onto the floor: each one drains morale. */
export function countMessItemsOnTheFloor(gameState: GameState): number {
  const clutterStillOut = gameState.clutterItems.filter((clutterItem) => !clutterItem.isPutAway).length;
  const knockedDownObjects = Object.values(gameState.objectStates).filter(
    (objectState) => objectState.objectKind === "tippable" && objectState.tippableStatus === "onFloor",
  ).length;
  return clutterStillOut + knockedDownObjects;
}
