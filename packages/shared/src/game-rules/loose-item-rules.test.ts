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
  getLooseItemState,
  getMaximumMovementSpeedInMetresPerSecond,
  type InteractionAction,
  type LooseItemState,
  type PlayerRole,
  startRound,
} from "./index.ts";

/**
 * Loose items, written as the game design describes them: Cyrus grabs, then chews; the
 * parent takes it off him and has to carry it home; Cyrus dumps homes back out.
 */

/** A crayon on the floor, a sock on the floor, the sponge put away under the sink. Nothing else, so counts are exact. */
const testLooseItems: readonly LooseItemState[] = [
  { looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: { x: 3.4, z: 4.3 } } },
  { looseItemIdentifier: "hallwaySock", whereabouts: { kind: "onFloor", position: { x: 7.5, z: 5.5 } } },
  { looseItemIdentifier: "kitchenDishSponge", whereabouts: { kind: "putAway" } },
];

const besideTheCrayon = { x: 3.4, z: 4.6 };
const besideTheSock = { x: 7.5, z: 5.2 };
const besideTheToyBox = { x: 5.2, z: 7.8 };
const besideTheSinkCabinet = { x: 9.4, z: 1.4 };
const farAwayInTheBathroom = { x: 10, z: 8 };

function createAwakeStateWithPlayersAt(positions: { parent: FloorPosition; cyrus: FloorPosition }): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 11 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    playerPositions: positions,
    parentSanity: 70,
    looseItems: testLooseItems,
    millisecondsUntilNextTicket: 999_999,
  };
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

function whereIs(gameState: GameState, looseItemIdentifier: string): string | undefined {
  return getLooseItemState(gameState, looseItemIdentifier)?.whereabouts.kind;
}

/** Walks a player somewhere in one go (slowly enough that the referee accepts it). */
function walkTo(gameState: GameState, role: PlayerRole, destination: FloorPosition): GameState {
  return applyReportedPosition(gameState, { role, reportedPosition: destination, millisecondsSincePreviousReport: 10_000 })
    .gameState;
}

describe("Cyrus going for something he shouldn't eat", () => {
  it("grabbing takes a moment, then he chews while the Uh-oh countdown runs, then it's a boo-boo", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCrayon });
    gameState = doInteraction(gameState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    expect(gameState.cyrusStatus.itemInCyrusHands).toEqual({
      looseItemIdentifier: "livingRoomCrayon",
      stage: "grabbing",
      millisecondsLeftInStage: gameTuning.cyrusGrabDurationInMilliseconds,
    });
    expect(whereIs(gameState, "livingRoomCrayon")).toBe("inCyrusHands");

    gameState = advanceGameClock(gameState, gameTuning.cyrusGrabDurationInMilliseconds + 500);
    expect(gameState.cyrusStatus.itemInCyrusHands).toMatchObject({
      stage: "chewing",
      millisecondsLeftInStage: gameTuning.uhOhTimerDurationInMilliseconds - 500,
    });
    expect(gameState.booBooCount).toBe(0);

    gameState = advanceGameClock(gameState, gameTuning.uhOhTimerDurationInMilliseconds);
    expect(gameState.booBooCount).toBe(1);
    expect(whereIs(gameState, "livingRoomCrayon")).toBe("eaten");
    expect(gameState.cyrusStatus.itemInCyrusHands).toBeNull();
  });

  it("only things that fit in his mouth can be grabbed, one at a time", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCrayon });
    gameState = {
      ...gameState,
      looseItems: [
        ...gameState.looseItems,
        // Laundry isn't mouthable, so it never shows up as something to grab.
        { looseItemIdentifier: "livingRoomCouchLaundry", whereabouts: { kind: "onFloor", position: { x: 3.6, z: 4.6 } } },
      ],
    };
    expect(availableActions(gameState, "cyrus")).toContain("grabLooseItem:livingRoomCrayon");
    expect(availableActions(gameState, "cyrus")).not.toContain("grabLooseItem:livingRoomCouchLaundry");
    gameState = doInteraction(gameState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    expect(availableActions(gameState, "cyrus").some((action) => action.startsWith("grabLooseItem"))).toBe(false);
  });

  it("the parent can take it while he's still grabbing, and then it's in the parent's hands", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCrayon, cyrus: besideTheCrayon });
    gameState = doInteraction(gameState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    // Taking it off him is an emergency, so it's the first thing on the parent's button.
    expect(getAvailableInteractions(gameState, "parent")[0]?.action).toBe("takeLooseItemFromCyrus");
    gameState = doInteraction(gameState, "parent", "takeLooseItemFromCyrus", null);
    expect(gameState.cyrusStatus.itemInCyrusHands).toBeNull();
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBe("livingRoomCrayon");
    expect(whereIs(gameState, "livingRoomCrayon")).toBe("carriedByParent");
    expect(gameState.parentSanity).toBe(70 + gameTuning.parentSanityGainedForTakingItemFromCyrus);

    gameState = advanceGameClock(gameState, 10_000);
    expect(gameState.booBooCount).toBe(0);
  });

  it("the parent can still take it mid-chew", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCrayon });
    gameState = doInteraction(gameState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    gameState = advanceGameClock(gameState, gameTuning.cyrusGrabDurationInMilliseconds + 3_000);
    expect(gameState.cyrusStatus.itemInCyrusHands?.stage).toBe("chewing");
    gameState = walkTo(gameState, "parent", besideTheCrayon);
    gameState = doInteraction(gameState, "parent", "takeLooseItemFromCyrus", null);
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBe("livingRoomCrayon");
  });

  it("taking a second thing off him drops the first one where the parent stands", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheSock, cyrus: besideTheCrayon });
    gameState = doInteraction(gameState, "parent", "pickUpLooseItem", "hallwaySock");
    gameState = doInteraction(gameState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    gameState = walkTo(gameState, "parent", besideTheCrayon);
    gameState = doInteraction(gameState, "parent", "takeLooseItemFromCyrus", null);
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBe("livingRoomCrayon");
    expect(getLooseItemState(gameState, "hallwaySock")?.whereabouts).toMatchObject({ kind: "onFloor" });
  });
});

describe("the parent carrying things home", () => {
  it("picking up, walking to its home and putting it away earns a little sanity", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCrayon, cyrus: farAwayInTheBathroom });
    gameState = doInteraction(gameState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    expect(whereIs(gameState, "livingRoomCrayon")).toBe("carriedByParent");
    // Not at the toy box yet: the only option is dropping it.
    expect(availableActions(gameState, "parent")).not.toContain("putLooseItemAway:livingRoomCrayon");

    gameState = walkTo(gameState, "parent", besideTheToyBox);
    const putAwayInteraction = getAvailableInteractions(gameState, "parent").find(
      (availableInteraction) => availableInteraction.action === "putLooseItemAway",
    );
    expect(putAwayInteraction?.buttonLabel).toBe("Put in the toy box");
    const sanityBeforePuttingAway = gameState.parentSanity;
    gameState = doInteraction(gameState, "parent", "putLooseItemAway", "livingRoomCrayon");
    expect(whereIs(gameState, "livingRoomCrayon")).toBe("putAway");
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBeNull();
    expect(gameState.parentSanity).toBeCloseTo(sanityBeforePuttingAway + gameTuning.parentSanityGainedForPuttingItemAway);
  });

  it("hands full: one item at a time, no picking Cyrus up, no chores, and the Pick up button drops it", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCrayon, cyrus: besideTheCrayon });
    gameState = {
      ...gameState,
      looseItems: [
        ...gameState.looseItems,
        { looseItemIdentifier: "nurseryBlocks", whereabouts: { kind: "onFloor", position: { x: 3.5, z: 4.4 } } },
      ],
    };
    gameState = doInteraction(gameState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    const parentActions = availableActions(gameState, "parent");
    expect(parentActions).not.toContain("pickUpLooseItem:nurseryBlocks");
    expect(parentActions).not.toContain("pickUpCyrus:");
    const dropInteraction = getAvailableInteractions(gameState, "parent").find(
      (availableInteraction) => availableInteraction.action === "dropCarriedLooseItem",
    );
    expect(dropInteraction?.inputSlot).toBe("pickUpButton");

    gameState = doInteraction(gameState, "parent", "dropCarriedLooseItem", null);
    expect(getLooseItemState(gameState, "livingRoomCrayon")?.whereabouts).toMatchObject({ kind: "onFloor" });
    expect(availableActions(gameState, "parent")).toContain("pickUpCyrus:");
  });

  it("carrying something slows the parent down a little", () => {
    const gameState = createAwakeStateWithPlayersAt({ parent: besideTheCrayon, cyrus: farAwayInTheBathroom });
    const carryingState = doInteraction(gameState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    const emptyHandedSpeed = getMaximumMovementSpeedInMetresPerSecond("parent", gameState);
    expect(getMaximumMovementSpeedInMetresPerSecond("parent", carryingState)).toBeCloseTo(
      emptyHandedSpeed * gameTuning.parentCarryingItemSpeedMultiplier,
    );
  });

  it("rescuing Cyrus off wobbly furniture is allowed with full hands (the item hits the floor)", () => {
    const besideTheCouch = { x: 1.6, z: 1.5 };
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheCouch, cyrus: besideTheCouch });
    gameState = {
      ...gameState,
      looseItems: [
        { looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "carriedByParent" } },
        ...gameState.looseItems.slice(1),
      ],
      parentStatus: { ...gameState.parentStatus, carriedLooseItemIdentifier: "livingRoomCrayon" },
    };
    gameState = doInteraction(gameState, "cyrus", "climbOnto", "livingRoomCouch");
    gameState = doInteraction(gameState, "parent", "rescueCyrusOffFurniture", null);
    expect(gameState.cyrusStatus.isBeingCarried).toBe(true);
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBeNull();
    expect(getLooseItemState(gameState, "livingRoomCrayon")?.whereabouts).toMatchObject({ kind: "onFloor" });
  });

  it("items on the floor drain sanity; carried and put-away ones don't", () => {
    const allTidyState: GameState = {
      ...createAwakeStateWithPlayersAt({ parent: besideTheCrayon, cyrus: farAwayInTheBathroom }),
      looseItems: [{ looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: { x: 3.4, z: 4.3 } } }],
    };
    const afterWaitingWithMess = advanceGameClock(allTidyState, 10_000);
    expect(afterWaitingWithMess.parentSanity).toBeCloseTo(70 - 10 * gameTuning.parentSanityDrainPerMessItemPerSecond);

    const carryingState = doInteraction(allTidyState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    expect(advanceGameClock(carryingState, 10_000).parentSanity).toBeCloseTo(70);
  });

  it("the parent can tidy proactively during the tidy-up rush while Cyrus sleeps", () => {
    const tidyUpState: GameState = {
      ...startRound(createInitialGameState({ randomSeed: 11 })),
      looseItems: testLooseItems,
      playerPositions: { parent: besideTheCrayon, cyrus: { x: 2, z: 8 } },
    };
    expect(getAvailableInteractions(tidyUpState, "cyrus")).toEqual([]);
    const carryingState = doInteraction(tidyUpState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    const atTheToyBox = walkTo(carryingState, "parent", besideTheToyBox);
    expect(whereIs(doInteraction(atTheToyBox, "parent", "putLooseItemAway", "livingRoomCrayon"), "livingRoomCrayon")).toBe(
      "putAway",
    );
  });
});

describe("chores beat mess on the button", () => {
  it("standing at a station with a chore step ready, the button does the chore, not the sock by your feet", () => {
    const awakeState = createAwakeStateWithPlayersAt({ parent: { x: 8.6, z: 1.15 }, cyrus: farAwayInTheBathroom });
    const choreState: GameState = {
      ...awakeState,
      looseItems: [{ looseItemIdentifier: "hallwaySock", whereabouts: { kind: "onFloor", position: { x: 8.6, z: 1.3 } } }],
      taskTickets: [
        {
          ticketNumber: 1,
          taskType: "loadDishwasher",
          completedStepCount: 0,
          millisecondsRemaining: 20_000,
          rewardPowerUp: "pacifier",
        },
      ],
    };
    const contextButtonChoice = getAvailableInteractions(choreState, "parent").find(
      (availableInteraction) => availableInteraction.inputSlot === "contextButton",
    );
    expect(contextButtonChoice?.action).toBe("doTaskStep");
    // The sock can still be picked up, it just isn't the first choice here.
    expect(availableActions(choreState, "parent")).toContain("pickUpLooseItem:hallwaySock");
  });
});

describe("Cyrus making a mess", () => {
  it("takes one toy out of the toy box at a time, crawls off with it and drops it somewhere else", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheToyBox });
    gameState = {
      ...gameState,
      looseItems: [
        { looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "putAway" } },
        { looseItemIdentifier: "nurseryBlocks", whereabouts: { kind: "putAway" } },
        { looseItemIdentifier: "hallwaySock", whereabouts: { kind: "putAway" } },
      ],
    };
    // Emptying the toy box beats climbing it.
    expect(getAvailableInteractions(gameState, "cyrus")[0]).toMatchObject({
      action: "carryOffLooseItem",
      targetIdentifier: "livingRoomCrayon",
    });
    gameState = doInteraction(gameState, "cyrus", "carryOffLooseItem", "livingRoomCrayon");
    expect(gameState.cyrusStatus.itemInCyrusHands).toMatchObject({ looseItemIdentifier: "livingRoomCrayon", stage: "carrying" });
    expect(whereIs(gameState, "nurseryBlocks")).toBe("putAway");
    expect(gameState.recentHappenings.at(-1)?.description).toBe("Cyrus took the crayon out of the toy box!");

    // Hands full: one thing at a time, and carrying isn't dangerous (no timer, no boo-boo).
    expect(availableActions(gameState, "cyrus").some((action) => action.startsWith("carryOffLooseItem"))).toBe(false);
    gameState = advanceGameClock(gameState, 30_000);
    expect(gameState.booBooCount).toBe(0);

    gameState = walkTo(gameState, "cyrus", { x: 2, z: 3.5 });
    gameState = doInteraction(gameState, "cyrus", "dropLooseItemAsCyrus", null);
    expect(getLooseItemState(gameState, "livingRoomCrayon")?.whereabouts).toMatchObject({ kind: "onFloor" });
    expect(gameState.cyrusStatus.itemInCyrusHands).toBeNull();
  });

  it("next to laundry he slides in it, next to a crayon he grabs it: one meaning per mess", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheCrayon });
    gameState = {
      ...gameState,
      looseItems: [
        ...gameState.looseItems,
        { looseItemIdentifier: "livingRoomCouchLaundry", whereabouts: { kind: "onFloor", position: { x: 3.6, z: 4.6 } } },
      ],
    };
    expect(availableActions(gameState, "cyrus")).toContain("slideInMess:looseItem:livingRoomCouchLaundry");
    expect(availableActions(gameState, "cyrus")).toContain("grabLooseItem:livingRoomCrayon");
    expect(availableActions(gameState, "cyrus")).not.toContain("slideInMess:looseItem:livingRoomCrayon");
    expect(availableActions(gameState, "cyrus").some((action) => action.startsWith("carryOffLooseItem"))).toBe(false);
  });

  it("the parent can take a toy off him too, without it counting as an emergency", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: besideTheToyBox, cyrus: besideTheToyBox });
    gameState = { ...gameState, looseItems: [{ looseItemIdentifier: "nurseryBlocks", whereabouts: { kind: "putAway" } }] };
    gameState = doInteraction(gameState, "cyrus", "carryOffLooseItem", "nurseryBlocks");
    const takeInteraction = getAvailableInteractions(gameState, "parent").find(
      (availableInteraction) => availableInteraction.action === "takeLooseItemFromCyrus",
    );
    expect(takeInteraction?.priority).toBeGreaterThan(0);
    gameState = doInteraction(gameState, "parent", "takeLooseItemFromCyrus", null);
    expect(gameState.parentStatus.carriedLooseItemIdentifier).toBe("nurseryBlocks");
  });

  it("an empty home has nothing to take", () => {
    const gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheToyBox });
    expect(availableActions(gameState, "cyrus").some((action) => action.startsWith("carryOffLooseItem"))).toBe(false);
  });

  it("the sponge under the sink is safe until he opens the cabinet, and a cabinet lock keeps it that way", () => {
    let gameState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheSinkCabinet });
    expect(availableActions(gameState, "cyrus")).not.toContain("carryOffLooseItem:kitchenDishSponge");
    gameState = doInteraction(gameState, "cyrus", "openObject", "kitchenSinkCabinet");
    gameState = doInteraction(gameState, "cyrus", "carryOffLooseItem", "kitchenDishSponge");
    expect(whereIs(gameState, "kitchenDishSponge")).toBe("inCyrusHands");

    const lockedState = createAwakeStateWithPlayersAt({ parent: farAwayInTheBathroom, cyrus: besideTheSinkCabinet });
    const lockedCabinetState: GameState = {
      ...lockedState,
      objectStates: {
        ...lockedState.objectStates,
        kitchenSinkCabinet: { objectKind: "openable", isOpen: false, isLocked: true },
      },
    };
    expect(availableActions(lockedCabinetState, "cyrus")).not.toContain("openObject:kitchenSinkCabinet");
    expect(availableActions(lockedCabinetState, "cyrus")).not.toContain("carryOffLooseItem:kitchenDishSponge");
  });
});
