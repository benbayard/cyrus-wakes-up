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
  getBlockingFootprintsInGameState,
  type InteractionAction,
  type PlayerRole,
  startRound,
} from "./index.ts";

/**
 * Doors between rooms, and Cyrus not being allowed straight back up the same furniture.
 */

function createAwakeStateWithPlayersAt(positions: { parent: FloorPosition; cyrus: FloorPosition }): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 11 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  // No clutter about, so nothing on the floor competes for the buttons in these tests.
  return { ...awakeState, playerPositions: positions, parentSanity: 70, looseItems: [] };
}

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

/** Just inside the nursery, facing its door to the living room (the door is at x 3.2, z 5). */
const insideTheNurseryByItsDoor = { x: 3.2, z: 5.6 };
/** In the living room, on the other side of the same door. */
const inTheLivingRoomByTheNurseryDoor = { x: 3.2, z: 4.5 };
const besideTheCouch = { x: 1.6, z: 1.5 };
const besideTheOttoman = { x: 4.4, z: 4.55 };
const farAwayInTheKitchen = { x: 9, z: 2.5 };

describe("doors", () => {
  it("the nursery doors are shut when Cyrus wakes up; the others are open", () => {
    const gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: insideTheNurseryByItsDoor });
    expect(gameState.objectStates.nurseryDoor).toMatchObject({ objectKind: "door", isOpen: false });
    expect(gameState.objectStates.nurseryBathroomDoor).toMatchObject({ objectKind: "door", isOpen: false });
    expect(gameState.objectStates.bathroomDoor).toMatchObject({ objectKind: "door", isOpen: true });
  });

  it("Cyrus has to push a shut door again and again before it gives", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: insideTheNurseryByItsDoor });
    const [pushLabel] = getAvailableInteractions(gameState, "cyrus").filter(
      (interaction) => interaction.action === "pushDoorOpen",
    );
    expect(pushLabel?.buttonLabel).toBe(`Push the door! (${gameTuning.cyrusPushesToOpenADoor})`);
    for (let pushNumber = 1; pushNumber < gameTuning.cyrusPushesToOpenADoor; pushNumber += 1) {
      gameState = doInteraction(gameState, "cyrus", "pushDoorOpen", "nurseryDoor");
      expect(gameState.objectStates.nurseryDoor).toMatchObject({ isOpen: false });
    }
    gameState = doInteraction(gameState, "cyrus", "pushDoorOpen", "nurseryDoor");
    expect(gameState.objectStates.nurseryDoor).toMatchObject({ isOpen: true });
    expect(gameState.recentHappenings.at(-1)?.description).toBe("Cyrus pushed the nursery door open!");
    // He can't shut it again.
    expect(availableActions(gameState, "cyrus").some((action) => action.includes("Door"))).toBe(false);
  });

  it("the parent opens and shuts a door with one press, and shutting it makes Cyrus start his pushing over", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: inTheLivingRoomByTheNurseryDoor, cyrus: insideTheNurseryByItsDoor });
    gameState = doInteraction(gameState, "cyrus", "pushDoorOpen", "nurseryDoor");
    gameState = doInteraction(gameState, "cyrus", "pushDoorOpen", "nurseryDoor");
    expect(gameState.objectStates.nurseryDoor).toMatchObject({ cyrusPushesRemaining: gameTuning.cyrusPushesToOpenADoor - 2 });

    gameState = doInteraction(gameState, "parent", "openDoor", "nurseryDoor");
    expect(gameState.objectStates.nurseryDoor).toMatchObject({ isOpen: true });
    gameState = { ...gameState, playerPositions: { ...gameState.playerPositions, cyrus: { x: 2, z: 8 } } };
    gameState = doInteraction(gameState, "parent", "closeDoor", "nurseryDoor");
    expect(gameState.objectStates.nurseryDoor).toEqual({
      objectKind: "door",
      isOpen: false,
      cyrusPushesRemaining: gameTuning.cyrusPushesToOpenADoor,
    });
  });

  it("the parent can open a door with their hands full", () => {
    let gameState = createAwakeStateWithPlayersAt({
      parent: inTheLivingRoomByTheNurseryDoor,
      cyrus: inTheLivingRoomByTheNurseryDoor,
    });
    gameState = doInteraction(gameState, "parent", "pickUpCyrus", null);
    expect(availableActions(gameState, "parent")).toContain("openDoor:nurseryDoor");
  });

  it("a door won't shut on someone standing in the doorway", () => {
    const gameState = createAwakeStateWithPlayersAt({
      parent: { x: 9, z: 4.4 },
      cyrus: { x: 9, z: 5 },
    });
    expect(availableActions(gameState, "parent")).not.toContain("closeDoor:bathroomDoor");
  });

  it("a shut door blocks the doorway for everyone; an open one doesn't", () => {
    const shutState = createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: insideTheNurseryByItsDoor });
    const doorwayCentre = { x: 3.2, z: 5 };
    const isBlocked = (gameState: GameState) =>
      getBlockingFootprintsInGameState(gameState).some(
        (footprint) =>
          Math.abs(doorwayCentre.x - footprint.centre.x) <= footprint.widthAlongX / 2 &&
          Math.abs(doorwayCentre.z - footprint.centre.z) <= footprint.depthAlongZ / 2,
      );
    expect(isBlocked(shutState)).toBe(true);
    const openState = doInteraction(
      { ...shutState, playerPositions: { ...shutState.playerPositions, parent: inTheLivingRoomByTheNurseryDoor } },
      "parent",
      "openDoor",
      "nurseryDoor",
    );
    expect(isBlocked(openState)).toBe(false);
  });
});

describe("reaching across walls", () => {
  it("Cyrus can't grab a crayon through the shut nursery door, but can once it's open", () => {
    const crayonInTheLivingRoom = { x: 3.2, z: 4.6 };
    let gameState: GameState = {
      ...createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: insideTheNurseryByItsDoor }),
      looseItems: [
        { looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: crayonInTheLivingRoom } },
      ],
    };
    expect(availableActions(gameState, "cyrus")).not.toContain("grabLooseItem:livingRoomCrayon");
    for (let pushNumber = 0; pushNumber < gameTuning.cyrusPushesToOpenADoor; pushNumber += 1) {
      gameState = doInteraction(gameState, "cyrus", "pushDoorOpen", "nurseryDoor");
    }
    expect(availableActions(gameState, "cyrus")).toContain("grabLooseItem:livingRoomCrayon");
  });

  it("the parent can't use the kitchen trash can from the bathroom side of the wall", () => {
    const gameState: GameState = {
      ...createAwakeStateWithPlayersAt({ parent: { x: 7.4, z: 5.4 }, cyrus: insideTheNurseryByItsDoor }),
      parentStatus: {
        ...createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: insideTheNurseryByItsDoor }).parentStatus,
        carriedLooseItemIdentifier: "kitchenDogKibble",
      },
      looseItems: [{ looseItemIdentifier: "kitchenDogKibble", whereabouts: { kind: "carriedByParent" } }],
    };
    expect(availableActions(gameState, "parent")).not.toContain("putLooseItemAway:kitchenDogKibble");
    const fromTheKitchenSide = { ...gameState, playerPositions: { ...gameState.playerPositions, parent: { x: 6.4, z: 3.8 } } };
    expect(availableActions(fromTheKitchenSide, "parent")).toContain("putLooseItemAway:kitchenDogKibble");
  });
});

describe("doing the same risky thing again", () => {
  it("after sliding about in the dishes, Cyrus can't slide in them again for a while", () => {
    const besideTheDishes = { x: 9, z: 2.5 };
    let gameState: GameState = {
      ...createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: besideTheDishes }),
      looseItems: [
        { looseItemIdentifier: "kitchenCounterDishes", whereabouts: { kind: "onFloor", position: { x: 9, z: 3 } } },
        { looseItemIdentifier: "livingRoomRugToys", whereabouts: { kind: "onFloor", position: { x: 8.6, z: 2.5 } } },
      ],
    };
    gameState = doInteraction(gameState, "cyrus", "slideInMess", "looseItem:kitchenCounterDishes");
    // The parent scoops him out of it.
    gameState = { ...gameState, playerPositions: { ...gameState.playerPositions, parent: besideTheDishes } };
    gameState = doInteraction(gameState, "parent", "rescueCyrusOffFurniture", null);
    gameState = doInteraction(gameState, "parent", "putCyrusDown", null);
    gameState = { ...gameState, playerPositions: { ...gameState.playerPositions, cyrus: besideTheDishes } };
    gameState = advanceGameClock(gameState, 1_000);
    expect(availableActions(gameState, "cyrus")).not.toContain("slideInMess:looseItem:kitchenCounterDishes");
    // A different mess right next to it is fine.
    expect(availableActions(gameState, "cyrus")).toContain("slideInMess:looseItem:livingRoomRugToys");
    gameState = advanceGameClock(gameState, gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds);
    expect(availableActions(gameState, "cyrus")).toContain("slideInMess:looseItem:kitchenCounterDishes");
  });

  it("after getting off the couch, Cyrus can't climb it again for a while, but can climb something else", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheKitchen, cyrus: besideTheCouch });
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    // Stays up a while (no countdown yet: it's held at full while he's on it), then climbs down.
    gameState = advanceGameClock(gameState, 2_000);
    expect(gameState.cyrusStatus.doItAgainCooldownMillisecondsByTarget["climb:livingRoomCouch"]).toBe(
      gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds,
    );
    gameState = applyReportedPosition(gameState, {
      role: "cyrus",
      reportedPosition: besideTheCouch,
      millisecondsSincePreviousReport: 1_000,
    }).gameState;
    expect(gameState.cyrusStatus.climbingObjectIdentifier).toBeNull();
    expect(availableActions(gameState, "cyrus")).not.toContain("climbOnto:livingRoomCouch");

    // Almost long enough…
    gameState = advanceGameClock(gameState, gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds - 200);
    expect(availableActions(gameState, "cyrus")).not.toContain("climbOnto:livingRoomCouch");
    // …but the ottoman was fine all along.
    const atTheOttoman = { ...gameState, playerPositions: { ...gameState.playerPositions, cyrus: besideTheOttoman } };
    expect(availableActions(atTheOttoman, "cyrus")).toContain("climbOnto:livingRoomOttoman");

    gameState = advanceGameClock(gameState, 300);
    expect(availableActions(gameState, "cyrus")).toContain("climbOnto:livingRoomCouch");
  });

  it("the wait starts again after a tumble or a rescue, too", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCouch, cyrus: besideTheCouch });
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    gameState = doInteraction(gameState, "parent", "rescueCyrusOffFurniture", null);
    gameState = doInteraction(gameState, "parent", "putCyrusDown", null);
    gameState = advanceGameClock(gameState, 1_000);
    expect(gameState.cyrusStatus.doItAgainCooldownMillisecondsByTarget["climb:livingRoomCouch"]).toBeGreaterThan(
      gameTuning.cyrusDoTheSameRiskyThingAgainCooldownInMilliseconds - 1_500,
    );
  });
});
