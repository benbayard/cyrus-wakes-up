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

export interface CyrusStatus {
  /** The object currently in his mouth, if any; the Uh-oh timer is running while this is set. */
  readonly mouthedObjectIdentifier: string | null;
  readonly uhOhMillisecondsRemaining: number | null;
  /** The furniture he's standing on, if any; the wobble meter fills while this is set. */
  readonly climbingObjectIdentifier: string | null;
  /** 0 = steady, 1 = falls off (boo-boo). */
  readonly wobbleMeterFraction: number;
  readonly isBeingCarried: boolean;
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
    },
    parentStatus: { carryMillisecondsRemaining: null, pickUpCooldownMillisecondsRemaining: 0, isCurrentCarryAFreeRescue: false },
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
