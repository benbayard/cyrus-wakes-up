import { describe, expect, it } from "vitest";
import { distanceFromPositionToFootprint, getInteractiveObjectDefinition, getLooseItemDefinition } from "../apartment/index.ts";
import {
  advanceGameClock,
  applyInteraction,
  createInitialGameState,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  goblinDenPosition,
  startRound,
} from "./index.ts";

/**
 * The goblin keeps the apartment messy: when the floor gets too tidy it creeps out of the
 * kitchen trash can, drops clutter back on the floor, and goes away for a while. The parent
 * can shoo it.
 */

const farAwayInTheNursery = { x: 1.5, z: 6.5 };
const cyrusOutOfTheWay = { x: 11, z: 8.5 };

/** Cyrus awake, every bit of clutter tidied away (as if the parent smashed the tidy-up). */
function createTidyAwakeState(randomSeed = 5): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    parentSanity: 70,
    playerPositions: { parent: farAwayInTheNursery, cyrus: cyrusOutOfTheWay },
    looseItems: awakeState.looseItems.map((looseItem) => ({ ...looseItem, whereabouts: { kind: "putAway" } })),
  };
}

/** Advances the clock in small steps (like the real server tick) for up to `milliseconds`, stopping early if `until` is met. */
function runClock(gameState: GameState, milliseconds: number, until?: (state: GameState) => boolean): GameState {
  let updatedState = gameState;
  for (let elapsed = 0; elapsed < milliseconds; elapsed += 100) {
    updatedState = advanceGameClock(updatedState, 100);
    // Keep the players where they are (the clock doesn't move them, but be explicit).
    if (until?.(updatedState)) {
      break;
    }
  }
  return updatedState;
}

function countClutterOnTheFloor(gameState: GameState): number {
  return gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "onFloor").length;
}

describe("the goblin", () => {
  it("waits a moment after Cyrus wakes, then comes out of the trash can when the floor is tidy", () => {
    let gameState = createTidyAwakeState();
    expect(gameState.goblin.phase).toBe("away");
    gameState = runClock(gameState, gameTuning.goblinFirstVisitNoSoonerThanMilliseconds - 500);
    expect(gameState.goblin.phase).toBe("away");
    gameState = runClock(gameState, 1_000);
    expect(gameState.goblin).toMatchObject({ phase: "visiting", isRunningAway: false });
    if (gameState.goblin.phase === "visiting") {
      expect(gameState.goblin.plannedDrops).toHaveLength(gameTuning.goblinMessesPerVisit);
    }
    expect(gameState.recentHappenings.some((happening) => happening.description.includes("goblin crept out"))).toBe(true);
  });

  it("drops clutter well away from where it belongs, then goes back and stays away for a while", () => {
    let gameState = runClock(createTidyAwakeState(), 60_000, (state) => state.goblin.phase === "visiting");
    gameState = runClock(gameState, 60_000, (state) => state.goblin.phase === "away");
    expect(gameState.goblin).toEqual({
      phase: "away",
      millisecondsUntilItCanCome: gameTuning.goblinCooldownAfterVisitInMilliseconds,
    });
    const droppedItems = gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "onFloor");
    expect(droppedItems).toHaveLength(gameTuning.goblinMessesPerVisit);
    for (const droppedItem of droppedItems) {
      const looseItemDefinition = getLooseItemDefinition(droppedItem.looseItemIdentifier)!;
      // Only the early-game kind of mess: never the sponge that lives in the sink cabinet.
      expect(looseItemDefinition.startsOut.where).toBe("onFloor");
      const homeObject = getInteractiveObjectDefinition(looseItemDefinition.homeIdentifier);
      if (droppedItem.whereabouts.kind === "onFloor" && homeObject && "footprint" in homeObject) {
        expect(distanceFromPositionToFootprint(droppedItem.whereabouts.position, homeObject.footprint)).toBeGreaterThan(3);
      }
    }
    // Still fewer than 3 messes? Doesn't matter: it waits out its cooldown first.
    gameState = { ...gameState, looseItems: gameState.looseItems.map((item) => ({ ...item, whereabouts: { kind: "putAway" } })) };
    gameState = runClock(gameState, gameTuning.goblinCooldownAfterVisitInMilliseconds - 500);
    expect(gameState.goblin.phase).toBe("away");
  });

  it("stays away while there's mess enough already", () => {
    const messyState = createInitialGameState({ randomSeed: 5 });
    let gameState: GameState = {
      ...createTidyAwakeState(),
      looseItems: messyState.looseItems,
    };
    expect(countClutterOnTheFloor(gameState)).toBeGreaterThanOrEqual(gameTuning.goblinComesWhenFewerMessesThan);
    gameState = runClock(gameState, 40_000);
    expect(gameState.goblin.phase).toBe("away");
  });

  it("can be shooed: it drops nothing more and runs back to the trash can", () => {
    let gameState = runClock(createTidyAwakeState(), 60_000, (state) => state.goblin.phase === "visiting");
    // Walk right up to it before it drops anything.
    if (gameState.goblin.phase !== "visiting") {
      throw new Error("expected the goblin to be out");
    }
    gameState = { ...gameState, playerPositions: { ...gameState.playerPositions, parent: gameState.goblin.position } };
    const shoo = getAvailableInteractions(gameState, "parent").find((interaction) => interaction.action === "shooGoblin");
    expect(shoo).toBeDefined();
    const sanityBefore = gameState.parentSanity;
    gameState = applyInteraction(gameState, "parent", { action: "shooGoblin", targetIdentifier: null }).gameState;
    expect(gameState.goblin).toMatchObject({ phase: "visiting", isRunningAway: true, plannedDrops: [] });
    expect(gameState.parentSanity).toBe(sanityBefore + gameTuning.parentSanityGainedForShooingTheGoblin);
    const floorClutterWhenShooed = countClutterOnTheFloor(gameState);
    gameState = runClock(gameState, 30_000, (state) => state.goblin.phase === "away");
    expect(gameState.goblin.phase).toBe("away");
    expect(countClutterOnTheFloor(gameState)).toBe(floorClutterWhenShooed);
  });

  it("comes and goes the same way for the same seed", () => {
    const goblinVisit = (randomSeed: number) =>
      runClock(createTidyAwakeState(randomSeed), 60_000, (state) => state.goblin.phase === "visiting").goblin;
    expect(goblinVisit(9)).toEqual(goblinVisit(9));
    expect(goblinDenPosition).toEqual({ x: 7, z: 4.5 });
  });
});
