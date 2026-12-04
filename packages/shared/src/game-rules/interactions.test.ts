import { describe, expect, it } from "vitest";
import type { FloorPosition } from "../apartment/index.ts";
import {
  advanceGameClock,
  applyInteraction,
  applyReportedPosition,
  createInitialGameState,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  type InteractionAction,
  type PlayerRole,
  startRound,
} from "./index.ts";

/**
 * Interaction rules, one behaviour per test, written the way the game design describes them.
 */

function createAwakeStateWithPlayersAt(positions: { parent: FloorPosition; cyrus: FloorPosition }): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 11 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return { ...awakeState, playerPositions: positions, parentSanity: 70 };
}

/** Applies an interaction and fails the test loudly if it wasn't allowed. */
function doInteraction(
  gameState: GameState,
  role: PlayerRole,
  action: InteractionAction,
  targetIdentifier: string | null,
): GameState {
  const result = applyInteraction(gameState, role, { action, targetIdentifier });
  if (!result.wasApplied) {
    throw new Error(
      `${role} couldn't ${action} ${targetIdentifier ?? ""}; available: ${JSON.stringify(getAvailableInteractions(gameState, role))}`,
    );
  }
  return result.gameState;
}

function availableActions(gameState: GameState, role: PlayerRole): string[] {
  return getAvailableInteractions(gameState, role).map(
    (availableInteraction) => `${availableInteraction.action}:${availableInteraction.targetIdentifier ?? ""}`,
  );
}

const farAwayInTheBathroom = { x: 10, z: 8 };
const besideTheUtensilDrawer = { x: 7.6, z: 1.3 };
const besideTheCouch = { x: 1.6, z: 1.5 };
const besideTheVase = { x: 5.5, z: 1.0 };

describe("drawers and cabinets", () => {
  it("Cyrus can open a drawer he's next to, and the parent can close it", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheUtensilDrawer, cyrus: besideTheUtensilDrawer });
    gameState = doInteraction(gameState, "cyrus", "openObject", "kitchenUtensilDrawer");
    expect(gameState.objectStates.kitchenUtensilDrawer).toEqual({ objectKind: "openable", isOpen: true, isLocked: false });
    gameState = doInteraction(gameState, "parent", "closeObject", "kitchenUtensilDrawer");
    expect(gameState.objectStates.kitchenUtensilDrawer).toEqual({ objectKind: "openable", isOpen: false, isLocked: false });
  });

  it("nothing is in reach from across the apartment", () => {
    const gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: farAwayInTheBathroom });
    expect(
      applyInteraction(gameState, "cyrus", { action: "openObject", targetIdentifier: "kitchenUtensilDrawer" }).wasApplied,
    ).toBe(false);
  });
});

describe("climbing and the wobble meter", () => {
  it("standing on the couch fills the wobble meter, and a full meter is a tumble and a boo-boo", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCouch });
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    expect(gameState.cyrusStatus.climbingObjectIdentifier).toBe("livingRoomCouch");

    gameState = advanceGameClock(gameState, gameTuning.wobbleMeterFillDurationInMilliseconds / 2);
    expect(gameState.cyrusStatus.wobbleMeterFraction).toBeCloseTo(0.5);

    gameState = advanceGameClock(gameState, gameTuning.wobbleMeterFillDurationInMilliseconds / 2 + 100);
    expect(gameState.booBooCount).toBe(1);
    expect(gameState.cyrusStatus.climbingObjectIdentifier).toBeNull();
    expect(gameState.cyrusStatus.wobbleMeterFraction).toBe(0);
  });

  it("climbing down safely before the meter fills resets it, with no boo-boo", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCouch });
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    gameState = advanceGameClock(gameState, 3_000);
    gameState = applyReportedPosition(gameState, {
      role: "cyrus",
      reportedPosition: { x: 1.6, z: 1.6 },
      millisecondsSincePreviousReport: 1_000,
    }).gameState;
    expect(gameState.cyrusStatus.climbingObjectIdentifier).toBeNull();
    expect(gameState.cyrusStatus.wobbleMeterFraction).toBe(0);
    expect(advanceGameClock(gameState, 10_000).booBooCount).toBe(0);
  });

  it("the parent can rescue him off the furniture for free, even when Pick up is cooling down", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCouch, cyrus: besideTheCouch });
    gameState = { ...gameState, parentStatus: { ...gameState.parentStatus, pickUpCooldownMillisecondsRemaining: 9_000 } };
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    expect(getAvailableInteractions(gameState, "parent")[0]?.action).toBe("rescueCyrusOffFurniture");

    gameState = doInteraction(gameState, "parent", "rescueCyrusOffFurniture", null);
    expect(gameState.cyrusStatus.isBeingCarried).toBe(true);
    expect(gameState.cyrusStatus.climbingObjectIdentifier).toBeNull();

    gameState = doInteraction(gameState, "parent", "putCyrusDown", null);
    // The cooldown carries on from where it was instead of restarting.
    expect(gameState.parentStatus.pickUpCooldownMillisecondsRemaining).toBe(9_000);
  });

  it("the parent can reach Cyrus from the far end of the couch, not just its middle", () => {
    const farEndOfTheCouch = { x: 3.1, z: 1.3 };
    let gameState = createAwakeStateWithPlayersAt({ parent: farEndOfTheCouch, cyrus: besideTheCouch });
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    expect(availableActions(gameState, "parent")).toContain("rescueCyrusOffFurniture:");
  });
});

describe("the parent's Pick up ability", () => {
  it("carries Cyrus along, then needs to cool down after he's put down", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } });
    gameState = doInteraction(gameState, "parent", "pickUpCyrus", null);
    expect(getAvailableInteractions(gameState, "cyrus")).toEqual([]);

    gameState = applyReportedPosition(gameState, {
      role: "parent",
      reportedPosition: { x: 4, z: 4.5 },
      millisecondsSincePreviousReport: 1_000,
    }).gameState;
    expect(gameState.playerPositions.cyrus).toEqual({ x: 4, z: 4.5 });

    gameState = doInteraction(gameState, "parent", "putCyrusDown", null);
    expect(gameState.parentStatus.pickUpCooldownMillisecondsRemaining).toBe(gameTuning.parentPickUpCooldownInMilliseconds);
    expect(availableActions(gameState, "parent")).not.toContain("pickUpCyrus:");

    gameState = advanceGameClock(gameState, gameTuning.parentPickUpCooldownInMilliseconds);
    expect(availableActions(gameState, "parent")).toContain("pickUpCyrus:");
  });

  it("the parent's arms give out after 8 seconds and Cyrus is put down", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } });
    gameState = doInteraction(gameState, "parent", "pickUpCyrus", null);
    gameState = advanceGameClock(gameState, gameTuning.parentMaximumCarryDurationInMilliseconds + 100);
    expect(gameState.cyrusStatus.isBeingCarried).toBe(false);
    expect(gameState.parentStatus.carryMillisecondsRemaining).toBeNull();
  });

  it("Cyrus can't crawl away while being carried", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } });
    gameState = doInteraction(gameState, "parent", "pickUpCyrus", null);
    const moveAttempt = applyReportedPosition(gameState, {
      role: "cyrus",
      reportedPosition: { x: 3.2, z: 4.6 },
      millisecondsSincePreviousReport: 1_000,
    });
    expect(moveAttempt.wasAcceptedAsReported).toBe(false);
    expect(moveAttempt.gameState.playerPositions.cyrus).toEqual({ x: 3, z: 4 });
  });
});

describe("knocking things over and mess", () => {
  it("a breakable vase costs sanity when it falls, and the parent can clean it up", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheVase, cyrus: besideTheVase });
    gameState = { ...gameState, looseItems: [] };
    gameState = doInteraction(gameState, "cyrus", "pullObjectDown", "livingRoomVase");
    expect(gameState.parentSanity).toBe(70 - gameTuning.parentSanityLostWhenSomethingBreaks);
    expect(gameState.recentHappenings.at(-1)?.description).toContain("CRASH");

    // While it's on the floor it slowly drains sanity.
    const sanityBeforeWaiting = gameState.parentSanity;
    gameState = advanceGameClock(gameState, 10_000);
    expect(gameState.parentSanity).toBeCloseTo(sanityBeforeWaiting - 10 * gameTuning.parentSanityDrainPerMessItemPerSecond);

    gameState = doInteraction(gameState, "parent", "cleanUpObject", "livingRoomVase");
    expect(gameState.objectStates.livingRoomVase).toEqual({ objectKind: "tippable", tippableStatus: "cleanedUp" });
  });
});
