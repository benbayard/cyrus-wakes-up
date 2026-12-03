import { clutterSpawnPoints, type FloorPosition } from "../apartment/index.ts";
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
}

export function createInitialGameState(options: { readonly randomSeed: number }): GameState {
  const nextRandomNumber = createSeededRandomNumberGenerator(options.randomSeed);
  const chosenClutterSpawnPoints = pickDistinctItemsWithSeededRandom(
    clutterSpawnPoints,
    gameTuning.startingClutterItemCount,
    nextRandomNumber,
  );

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
  };
}

export function isRoundInProgress(gameState: GameState): boolean {
  return gameState.phase === "tidyUpRush" || gameState.phase === "cyrusAwake";
}

export function getOpposingRole(role: PlayerRole): PlayerRole {
  return role === "parent" ? "cyrus" : "parent";
}
