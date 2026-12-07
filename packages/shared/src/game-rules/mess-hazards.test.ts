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
 * Mess is a hazard: Cyrus can choose to slide about in anything lying on the floor, and
 * the parent has to scoop him up (or clear the mess) before the slip meter fills.
 */

const laundrySpot = { x: 3.4, z: 3.6 };
const besideTheLaundry = { x: 3.4, z: 3.9 };
const farAway = { x: 10, z: 8 };

function createAwakeStateWithLaundryOnTheFloor(positions: { parent: FloorPosition; cyrus: FloorPosition }): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 4 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    playerPositions: positions,
    parentSanity: 90,
    millisecondsUntilNextTicket: 999_999,
    looseItems: [{ looseItemIdentifier: "livingRoomCouchLaundry", whereabouts: { kind: "onFloor", position: laundrySpot } }],
  };
}

function doInteraction(gameState: GameState, role: PlayerRole, action: InteractionAction, targetIdentifier: string | null) {
  const result = applyInteraction(gameState, role, { action, targetIdentifier });
  if (!result.wasApplied) {
    throw new Error(`${role} couldn't ${action}; available: ${JSON.stringify(getAvailableInteractions(gameState, role))}`);
  }
  return result.gameState;
}

describe("sliding about in mess", () => {
  it("is Cyrus's choice: his button offers it, and the slip meter fills to a boo-boo", () => {
    let gameState = createAwakeStateWithLaundryOnTheFloor({ parent: farAway, cyrus: besideTheLaundry });
    expect(getAvailableInteractions(gameState, "cyrus")[0]?.action).toBe("slideInMess");
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "looseItem:livingRoomCouchLaundry");
    expect(gameState.cyrusStatus.slippingOnMess).toEqual({ messKey: "looseItem:livingRoomCouchLaundry", slipMeterFraction: 0 });

    gameState = advanceGameClock(gameState, gameTuning.slipMeterFillDurationInMilliseconds / 2);
    expect(gameState.cyrusStatus.slippingOnMess?.slipMeterFraction).toBeCloseTo(0.5);
    expect(gameState.booBooCount).toBe(0);

    gameState = advanceGameClock(gameState, gameTuning.slipMeterFillDurationInMilliseconds / 2 + 100);
    expect(gameState.booBooCount).toBe(1);
    expect(gameState.cyrusStatus.slippingOnMess).toBeNull();
    expect(gameState.recentHappenings.at(-1)?.description).toBe("Cyrus slipped on the laundry. Boo-boo!");
  });

  it("keeps him stuck in place while he slides (no crawling away, no other buttons)", () => {
    let gameState = createAwakeStateWithLaundryOnTheFloor({ parent: farAway, cyrus: besideTheLaundry });
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "looseItem:livingRoomCouchLaundry");
    expect(getAvailableInteractions(gameState, "cyrus")).toEqual([]);
    const moveAttempt = applyReportedPosition(gameState, {
      role: "cyrus",
      reportedPosition: { x: 3.6, z: 5.2 },
      millisecondsSincePreviousReport: 1_000,
    });
    expect(moveAttempt.wasAcceptedAsReported).toBe(false);
  });

  it("the parent can scoop him out for free (a rescue, like off the couch)", () => {
    let gameState = createAwakeStateWithLaundryOnTheFloor({ parent: besideTheLaundry, cyrus: besideTheLaundry });
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "looseItem:livingRoomCouchLaundry");
    expect(getAvailableInteractions(gameState, "parent")[0]?.action).toBe("rescueCyrusOffFurniture");
    gameState = doInteraction(gameState, "parent", "rescueCyrusOffFurniture", null);
    expect(gameState.cyrusStatus.slippingOnMess).toBeNull();
    expect(gameState.parentStatus.pickUpCooldownMillisecondsRemaining).toBe(0);
    gameState = advanceGameClock(gameState, 10_000);
    expect(gameState.booBooCount).toBe(0);
  });

  it("clearing the mess out from under him makes him safe too", () => {
    let gameState = createAwakeStateWithLaundryOnTheFloor({ parent: besideTheLaundry, cyrus: besideTheLaundry });
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "looseItem:livingRoomCouchLaundry");
    gameState = doInteraction(gameState, "parent", "pickUpLooseItem", "livingRoomCouchLaundry");
    gameState = advanceGameClock(gameState, 200);
    expect(gameState.cyrusStatus.slippingOnMess).toBeNull();
    gameState = advanceGameClock(gameState, 10_000);
    expect(gameState.booBooCount).toBe(0);
  });

  it("broken things are quicker to get hurt on", () => {
    const besideTheVase = { x: 5.5, z: 1.0 };
    let gameState = createAwakeStateWithLaundryOnTheFloor({ parent: farAway, cyrus: besideTheVase });
    gameState = doInteraction(gameState, "cyrus", "pullObjectDown", "livingRoomVase");
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "object:livingRoomVase");
    gameState = advanceGameClock(gameState, gameTuning.brokenMessSlipMeterFillDurationInMilliseconds + 100);
    expect(gameState.booBooCount).toBe(1);
  });

  it("tidy floors are safe floors: no mess in reach, nothing to slide in", () => {
    const gameState: GameState = {
      ...createAwakeStateWithLaundryOnTheFloor({ parent: farAway, cyrus: besideTheLaundry }),
      looseItems: [{ looseItemIdentifier: "livingRoomCouchLaundry", whereabouts: { kind: "putAway" } }],
    };
    expect(
      getAvailableInteractions(gameState, "cyrus").some((availableInteraction) => availableInteraction.action === "slideInMess"),
    ).toBe(false);
  });
});
