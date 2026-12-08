import {
  distanceBetweenFloorPositions,
  type FloorPosition,
  getLooseItemDefinition,
  type LooseItemDefinition,
  pickStartingClutterSpots,
  planWalkingRoute,
} from "../apartment/index.ts";
import { drawRandomFractionFromStoredState } from "../random/index.ts";
import { addRecentHappening, countMessItemsOnTheFloor, type GameState } from "./game-state.ts";
import { changeParentSanity } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * The goblin: what keeps the apartment messy, so tidying up is never finished. (Cyrus gets
 * into trouble; he doesn't make the mess.)
 *
 * Whenever the floor gets too tidy, a goblin creeps out of the kitchen trash can and scurries
 * room to room, dropping clutter that had been put away (the same kind of mess the round
 * starts with) at random spots, well away from where each thing belongs. Then it dives back
 * into the trash can and stays away for a while. It squeezes under shut doors and hops over
 * furniture; nobody can block it. The parent can shoo it: it drops nothing more and runs.
 */

/** Where it comes from and goes back to: beside the kitchen trash can. */
export const goblinDenPosition: FloorPosition = { x: 7.0, z: 4.5 };

export interface GoblinDropPlan {
  readonly looseItemIdentifier: string;
  readonly dropSpot: FloorPosition;
}

export type GoblinState =
  | {
      readonly phase: "away";
      /** It can't come back until this runs out (it counts down while Cyrus is awake). */
      readonly millisecondsUntilItCanCome: number;
    }
  | {
      readonly phase: "visiting";
      readonly position: FloorPosition;
      /** Which way it faces (same convention as the players: 0 = facing north, -z). */
      readonly headingInRadians: number;
      /** Where it's scurrying to next, in order (room to room through the doorways). */
      readonly waypoints: readonly FloorPosition[];
      /** The things it still means to drop, and where, in order. */
      readonly plannedDrops: readonly GoblinDropPlan[];
      /** Shooed (or done): heading straight back to the trash can, faster. */
      readonly isRunningAway: boolean;
      /** A short stop while it drops something. */
      readonly pauseMillisecondsRemaining: number;
    };

export function createInitialGoblinState(): GoblinState {
  return { phase: "away", millisecondsUntilItCanCome: gameTuning.goblinFirstVisitNoSoonerThanMilliseconds };
}

/** Clutter that starts the round on the floor and is currently put away: what the goblin can drag back out. */
function listClutterTheGoblinCanDropAgain(gameState: GameState): LooseItemDefinition[] {
  return gameState.looseItems.flatMap((looseItem) => {
    const looseItemDefinition = getLooseItemDefinition(looseItem.looseItemIdentifier);
    return looseItem.whereabouts.kind === "putAway" && looseItemDefinition?.startsOut.where === "onFloor"
      ? [looseItemDefinition]
      : [];
  });
}

/** Seeded random numbers drawn from the game state's stored generator (so replays and tests are repeatable). */
function drawRandomNumbers(gameState: GameState): { readonly nextRandomNumber: () => number; readonly finish: () => GameState } {
  let generatorState = gameState.randomNumberGeneratorState;
  return {
    nextRandomNumber: () => {
      const { randomFraction, nextGeneratorState } = drawRandomFractionFromStoredState(generatorState);
      generatorState = nextGeneratorState;
      return randomFraction;
    },
    finish: () => ({ ...gameState, randomNumberGeneratorState: generatorState }),
  };
}

function planRoute(from: FloorPosition, to: FloorPosition): FloorPosition[] {
  return planWalkingRoute(from, to).map((waypoint) => waypoint.position);
}

/** The goblin creeps out: picks what to drop and where, nearest stop first. */
function startGoblinVisit(gameState: GameState): GameState {
  const randomNumbers = drawRandomNumbers(gameState);
  const candidates = [...listClutterTheGoblinCanDropAgain(gameState)];
  // Shuffle, then take as many as it drops per visit.
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(randomNumbers.nextRandomNumber() * (index + 1));
    [candidates[index], candidates[swapIndex]] = [candidates[swapIndex]!, candidates[index]!];
  }
  const itemsToDrop = candidates.slice(0, gameTuning.goblinMessesPerVisit);
  const dropSpots = pickStartingClutterSpots(itemsToDrop, randomNumbers.nextRandomNumber);

  // Visit the drop spots nearest-first, so it scurries about the apartment rather than back and forth.
  const remainingDrops: GoblinDropPlan[] = itemsToDrop.flatMap((looseItemDefinition) => {
    const dropSpot = dropSpots.get(looseItemDefinition.looseItemIdentifier);
    return dropSpot ? [{ looseItemIdentifier: looseItemDefinition.looseItemIdentifier, dropSpot }] : [];
  });
  const orderedDrops: GoblinDropPlan[] = [];
  let currentSpot = goblinDenPosition;
  while (remainingDrops.length > 0) {
    let nearestIndex = 0;
    for (let index = 1; index < remainingDrops.length; index += 1) {
      if (
        distanceBetweenFloorPositions(currentSpot, remainingDrops[index]!.dropSpot) <
        distanceBetweenFloorPositions(currentSpot, remainingDrops[nearestIndex]!.dropSpot)
      ) {
        nearestIndex = index;
      }
    }
    const [nearestDrop] = remainingDrops.splice(nearestIndex, 1);
    orderedDrops.push(nearestDrop!);
    currentSpot = nearestDrop!.dropSpot;
  }

  const firstDrop = orderedDrops[0];
  const stateWithGoblin: GameState = {
    ...randomNumbers.finish(),
    goblin: {
      phase: "visiting",
      position: goblinDenPosition,
      headingInRadians: 0,
      waypoints: firstDrop ? planRoute(goblinDenPosition, firstDrop.dropSpot) : [],
      plannedDrops: orderedDrops,
      isRunningAway: false,
      pauseMillisecondsRemaining: 0,
    },
  };
  return addRecentHappening(stateWithGoblin, "A goblin crept out of the trash can!");
}

/** Puts one planned item on the floor at its spot (if it's still put away). */
function dropPlannedItem(gameState: GameState, drop: GoblinDropPlan): GameState {
  const looseItem = gameState.looseItems.find((candidate) => candidate.looseItemIdentifier === drop.looseItemIdentifier);
  if (looseItem?.whereabouts.kind !== "putAway") {
    return gameState;
  }
  const itemName = getLooseItemDefinition(drop.looseItemIdentifier)?.displayName ?? "something";
  return addRecentHappening(
    {
      ...gameState,
      looseItems: gameState.looseItems.map((candidate) =>
        candidate.looseItemIdentifier === drop.looseItemIdentifier
          ? { ...candidate, whereabouts: { kind: "onFloor", position: drop.dropSpot } }
          : candidate,
      ),
    },
    `The goblin dumped the ${itemName} on the floor!`,
  );
}

/** Moves along the waypoints by `distanceInMetres`, turning to face the way it's going. */
function moveAlongWaypoints(
  position: FloorPosition,
  headingInRadians: number,
  waypoints: readonly FloorPosition[],
  distanceInMetres: number,
): { position: FloorPosition; headingInRadians: number; waypoints: readonly FloorPosition[] } {
  let currentPosition = position;
  let currentHeading = headingInRadians;
  let remainingWaypoints = waypoints;
  let distanceLeft = distanceInMetres;
  while (distanceLeft > 0 && remainingWaypoints.length > 0) {
    const nextWaypoint = remainingWaypoints[0]!;
    const offsetAlongX = nextWaypoint.x - currentPosition.x;
    const offsetAlongZ = nextWaypoint.z - currentPosition.z;
    const distanceToWaypoint = Math.hypot(offsetAlongX, offsetAlongZ);
    if (distanceToWaypoint > 1e-6) {
      currentHeading = Math.atan2(-offsetAlongX, -offsetAlongZ);
    }
    if (distanceToWaypoint <= distanceLeft) {
      currentPosition = nextWaypoint;
      remainingWaypoints = remainingWaypoints.slice(1);
      distanceLeft -= distanceToWaypoint;
    } else {
      currentPosition = {
        x: currentPosition.x + (offsetAlongX / distanceToWaypoint) * distanceLeft,
        z: currentPosition.z + (offsetAlongZ / distanceToWaypoint) * distanceLeft,
      };
      distanceLeft = 0;
    }
  }
  return { position: currentPosition, headingInRadians: currentHeading, waypoints: remainingWaypoints };
}

/** Everything the goblin does in one tick of the clock (only while Cyrus is awake). */
export function advanceGoblin(gameState: GameState, elapsedMilliseconds: number): GameState {
  const goblin = gameState.goblin;

  if (goblin.phase === "away") {
    const millisecondsUntilItCanCome = Math.max(0, goblin.millisecondsUntilItCanCome - elapsedMilliseconds);
    const isTooTidy = countMessItemsOnTheFloor(gameState) < gameTuning.goblinComesWhenFewerMessesThan;
    if (millisecondsUntilItCanCome === 0 && isTooTidy && listClutterTheGoblinCanDropAgain(gameState).length > 0) {
      return startGoblinVisit(gameState);
    }
    return millisecondsUntilItCanCome === goblin.millisecondsUntilItCanCome
      ? gameState
      : { ...gameState, goblin: { ...goblin, millisecondsUntilItCanCome } };
  }

  // Stopped to drop something.
  if (goblin.pauseMillisecondsRemaining > 0) {
    return {
      ...gameState,
      goblin: { ...goblin, pauseMillisecondsRemaining: Math.max(0, goblin.pauseMillisecondsRemaining - elapsedMilliseconds) },
    };
  }

  const speedInMetresPerSecond = goblin.isRunningAway
    ? gameTuning.goblinRunningAwaySpeedInMetresPerSecond
    : gameTuning.goblinScurryingSpeedInMetresPerSecond;
  const moved = moveAlongWaypoints(
    goblin.position,
    goblin.headingInRadians,
    goblin.waypoints,
    (speedInMetresPerSecond * elapsedMilliseconds) / 1000,
  );
  if (moved.waypoints.length > 0) {
    return { ...gameState, goblin: { ...goblin, ...moved } };
  }

  // Arrived somewhere: back at the trash can (gone), or at the next drop spot.
  const [nextDrop, ...dropsAfterThat] = goblin.plannedDrops;
  if (goblin.isRunningAway || !nextDrop) {
    return {
      ...gameState,
      goblin: { phase: "away", millisecondsUntilItCanCome: gameTuning.goblinCooldownAfterVisitInMilliseconds },
    };
  }
  const stateAfterDrop = dropPlannedItem(gameState, nextDrop);
  const followingDrop = dropsAfterThat[0];
  return {
    ...stateAfterDrop,
    goblin: {
      ...goblin,
      ...moved,
      plannedDrops: dropsAfterThat,
      // Done dropping: home it goes, at an ordinary scurry.
      waypoints: planRoute(moved.position, followingDrop ? followingDrop.dropSpot : goblinDenPosition),
      pauseMillisecondsRemaining: gameTuning.goblinPauseToDropSomethingInMilliseconds,
    },
  };
}

/** Whether the parent is close enough to the goblin to shoo it. */
export function canParentShooTheGoblin(gameState: GameState): boolean {
  const goblin = gameState.goblin;
  return (
    goblin.phase === "visiting" &&
    !goblin.isRunningAway &&
    distanceBetweenFloorPositions(gameState.playerPositions.parent, goblin.position) <= gameTuning.goblinShooReachInMetres
  );
}

/** The parent shoos the goblin: it drops nothing more and dashes back to the trash can. */
export function shooTheGoblin(gameState: GameState): GameState {
  const goblin = gameState.goblin;
  if (goblin.phase !== "visiting" || goblin.isRunningAway) {
    return gameState;
  }
  const stateWithGoblinRunning: GameState = {
    ...gameState,
    goblin: {
      ...goblin,
      isRunningAway: true,
      plannedDrops: [],
      pauseMillisecondsRemaining: 0,
      waypoints: planRoute(goblin.position, goblinDenPosition),
    },
  };
  return addRecentHappening(
    changeParentSanity(stateWithGoblinRunning, gameTuning.parentSanityGainedForShooingTheGoblin),
    "Shoo! The goblin ran back to the trash can.",
  );
}
