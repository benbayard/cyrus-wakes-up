import { describe, expect, it } from "vitest";
import type { FloorPosition } from "../apartment/index.ts";
import {
  activateCyrusAbility,
  advanceGameClock,
  applyInteraction,
  applyReportedPosition,
  type CyrusAbility,
  createInitialGameState,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  getCyrusAbilityStatuses,
  getMaximumMovementSpeedInMetresPerSecond,
  startHoldingInteraction,
  startRound,
  stopHoldingInteraction,
} from "./index.ts";

/**
 * Cyrus's abilities and the parent's hold-to-fill answers to them, written the way the
 * game plan describes them.
 */

function createAwakeStateWithPlayersAt(positions: { parent: FloorPosition; cyrus: FloorPosition }): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 5 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  // No starting clutter, so mess doesn't muddy the morale numbers in these tests.
  return { ...awakeState, playerPositions: positions, parentMorale: 70, clutterItems: [] };
}

function triggerAbility(gameState: GameState, ability: CyrusAbility): GameState {
  const result = activateCyrusAbility(gameState, ability);
  if (!result.wasUsed) {
    throw new Error(`Cyrus couldn't use ${ability}`);
  }
  return result.gameState;
}

const nextToEachOtherInTheLivingRoom = { parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } };
const farApart = { parent: { x: 10, z: 8 }, cyrus: { x: 3.5, z: 4 } };
const besideTheChangingTable = { x: 3.2, z: 7.9 };

describe("Cry", () => {
  it("drains the parent's morale every second until they soothe him", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(farApart), "cry");
    expect(gameState.cyrusStatus.isCrying).toBe(true);
    gameState = advanceGameClock(gameState, 4_000);
    expect(gameState.parentMorale).toBeCloseTo(70 - 4 * gameTuning.parentMoraleDrainPerSecondWhileCyrusCries);
  });

  it("is soothed by the parent standing next to him and holding the button for 2 seconds", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom), "cry");
    const sootheInteraction = getAvailableInteractions(gameState, "parent")[0];
    expect(sootheInteraction).toMatchObject({ action: "sootheCyrus", holdDurationInMilliseconds: 2_000 });

    // A tap isn't enough: soothing only happens by holding.
    expect(applyInteraction(gameState, "parent", { action: "sootheCyrus", targetIdentifier: null }).wasApplied).toBe(false);

    gameState = startHoldingInteraction(gameState, "parent", { action: "sootheCyrus", targetIdentifier: null }).gameState;
    gameState = advanceGameClock(gameState, 1_000);
    expect(gameState.cyrusStatus.isCrying).toBe(true);
    expect(gameState.parentStatus.heldInteraction?.millisecondsHeld).toBe(1_000);
    gameState = advanceGameClock(gameState, 1_100);
    expect(gameState.cyrusStatus.isCrying).toBe(false);
    expect(gameState.parentStatus.heldInteraction).toBeNull();
  });

  it("letting go early loses the progress", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom), "cry");
    gameState = startHoldingInteraction(gameState, "parent", { action: "sootheCyrus", targetIdentifier: null }).gameState;
    gameState = advanceGameClock(gameState, 1_500);
    gameState = stopHoldingInteraction(gameState, "parent");
    gameState = advanceGameClock(gameState, 5_000);
    expect(gameState.cyrusStatus.isCrying).toBe(true);
  });

  it("walking away mid-soothe cancels it", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom), "cry");
    gameState = startHoldingInteraction(gameState, "parent", { action: "sootheCyrus", targetIdentifier: null }).gameState;
    gameState = applyReportedPosition(gameState, {
      role: "parent",
      reportedPosition: { x: 3, z: 1.6 },
      millisecondsSincePreviousReport: 2_000,
    }).gameState;
    gameState = advanceGameClock(gameState, 100);
    expect(gameState.parentStatus.heldInteraction).toBeNull();
  });

  it("has a cooldown and can't be used while already crying", () => {
    const gameState = triggerAbility(createAwakeStateWithPlayersAt(farApart), "cry");
    expect(activateCyrusAbility(gameState, "cry").wasUsed).toBe(false);
    const cryStatus = getCyrusAbilityStatuses(gameState).find((abilityStatus) => abilityStatus.ability === "cry");
    expect(cryStatus).toMatchObject({ isUsableNow: false, reasonUnavailable: "Already crying" });
    expect(cryStatus?.cooldownMillisecondsRemaining).toBe(gameTuning.cryCooldownInMilliseconds);
  });
});

describe("Soil diaper", () => {
  it("drains morale slowly, and left unchanged for 20 seconds it's one boo-boo (not more)", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(farApart), "soilDiaper");
    gameState = advanceGameClock(gameState, gameTuning.dirtyDiaperMillisecondsBeforeBooBoo - 100);
    expect(gameState.booBooCount).toBe(0);
    gameState = advanceGameClock(gameState, 200);
    expect(gameState.booBooCount).toBe(1);
    gameState = { ...gameState, parentMorale: 70 };
    gameState = advanceGameClock(gameState, 30_000);
    expect(gameState.booBooCount).toBe(1);
  });

  it("can only be changed by carrying Cyrus to the changing table and holding for 3 seconds", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom), "soilDiaper");
    // Not carrying him yet: no change available.
    expect(getAvailableInteractions(gameState, "parent").map((interaction) => interaction.action)).not.toContain("changeDiaper");

    gameState = applyInteraction(gameState, "parent", { action: "pickUpCyrus", targetIdentifier: null }).gameState;
    gameState = { ...gameState, playerPositions: { parent: besideTheChangingTable, cyrus: besideTheChangingTable } };
    expect(getAvailableInteractions(gameState, "parent")[0]).toMatchObject({
      action: "changeDiaper",
      holdDurationInMilliseconds: 3_000,
    });

    gameState = startHoldingInteraction(gameState, "parent", { action: "changeDiaper", targetIdentifier: null }).gameState;
    gameState = advanceGameClock(gameState, 3_100);
    expect(gameState.cyrusStatus.hasDirtyDiaper).toBe(false);
  });

  it("only works three times a round", () => {
    let gameState = createAwakeStateWithPlayersAt(farApart);
    for (let diaperNumber = 1; diaperNumber <= gameTuning.maximumSoiledDiapersPerRound; diaperNumber += 1) {
      gameState = triggerAbility(gameState, "soilDiaper");
      gameState = {
        ...gameState,
        parentMorale: 100,
        booBooCount: 0,
        cyrusStatus: {
          ...gameState.cyrusStatus,
          hasDirtyDiaper: false,
          abilityCooldownMillisecondsRemaining: { ...gameState.cyrusStatus.abilityCooldownMillisecondsRemaining, soilDiaper: 0 },
        },
      };
    }
    expect(activateCyrusAbility(gameState, "soilDiaper").wasUsed).toBe(false);
  });
});

describe("Gremlin mode", () => {
  it("roars for a second (standing still), then doubles his speed for 5 seconds", () => {
    let gameState = triggerAbility(createAwakeStateWithPlayersAt(farApart), "gremlinMode");
    const normalSpeed = gameTuning.cyrusBaseCrawlingSpeedInMetresPerSecond;

    const moveDuringRoar = applyReportedPosition(gameState, {
      role: "cyrus",
      reportedPosition: { x: 3.8, z: 4 },
      millisecondsSincePreviousReport: 200,
    });
    expect(moveDuringRoar.wasAcceptedAsReported).toBe(false);

    gameState = advanceGameClock(gameState, gameTuning.gremlinRoarDurationInMilliseconds);
    expect(getMaximumMovementSpeedInMetresPerSecond("cyrus", gameState)).toBe(normalSpeed * 2);
    gameState = advanceGameClock(gameState, gameTuning.gremlinSpeedBurstDurationInMilliseconds);
    expect(getMaximumMovementSpeedInMetresPerSecond("cyrus", gameState)).toBe(normalSpeed);
  });

  it("can't be used while he's being held", () => {
    let gameState = createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom);
    gameState = applyInteraction(gameState, "parent", { action: "pickUpCyrus", targetIdentifier: null }).gameState;
    expect(activateCyrusAbility(gameState, "gremlinMode").wasUsed).toBe(false);
  });
});

describe("ability timing", () => {
  it("nothing works while Cyrus is still napping", () => {
    const tidyUpState = startRound(createInitialGameState({ randomSeed: 5 }));
    expect(getCyrusAbilityStatuses(tidyUpState).every((abilityStatus) => !abilityStatus.isUsableNow)).toBe(true);
  });

  it("Pick up lives on its own button (Space), separate from the context button", () => {
    const gameState = createAwakeStateWithPlayersAt(nextToEachOtherInTheLivingRoom);
    const pickUp = getAvailableInteractions(gameState, "parent").find((interaction) => interaction.action === "pickUpCyrus");
    expect(pickUp?.inputSlot).toBe("pickUpButton");
  });
});
