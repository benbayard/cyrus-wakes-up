import { describe, expect, it } from "vitest";
import type { FloorPosition } from "../apartment/index.ts";
import {
  activateCyrusAbility,
  activatePowerUpFromSlot,
  addPowerUpToSlots,
  advanceGameClock,
  applyInteraction,
  applyReportedPosition,
  createInitialGameState,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  getPowerUpSlotStatuses,
  type PowerUpType,
  startHoldingInteraction,
  startRound,
  type TaskTicket,
} from "./index.ts";

/**
 * Task tickets (Overcooked-style chores), their rewards, and what each power-up does.
 */

function createAwakeState(options: { parent?: FloorPosition; cyrus?: FloorPosition; seed?: number } = {}): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: options.seed ?? 21 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    looseItems: [],
    parentSanity: 70,
    playerPositions: { parent: options.parent ?? { x: 3, z: 4 }, cyrus: options.cyrus ?? { x: 10, z: 8 } },
  };
}

function withTicket(gameState: GameState, ticket: Partial<TaskTicket> & Pick<TaskTicket, "taskType">): GameState {
  return {
    ...gameState,
    // Push the next automatic ticket far away so it doesn't interfere.
    millisecondsUntilNextTicket: 999_999,
    taskTickets: [
      { ticketNumber: 1, completedStepCount: 0, millisecondsRemaining: 30_000, rewardPowerUp: "fancyCoffee", ...ticket },
    ],
  };
}

function withPowerUp(gameState: GameState, powerUpType: PowerUpType, quantity = 1): GameState {
  return {
    ...gameState,
    parentStatus: { ...gameState.parentStatus, powerUpSlots: [{ powerUpType, quantity }, null, null] },
  };
}

function moveParentTo(gameState: GameState, position: FloorPosition): GameState {
  return { ...gameState, playerPositions: { ...gameState.playerPositions, parent: position } };
}

const besideTheSink = { x: 8.6, z: 1.1 };
const besideTheStove = { x: 11.5, z: 1.1 };
const besideTheFridge = { x: 6.4, z: 1.15 };

describe("task tickets", () => {
  it("the first ticket arrives 5 seconds after Cyrus wakes, and the rail never holds more than 3", () => {
    let gameState = createAwakeState();
    expect(gameState.taskTickets).toHaveLength(0);
    gameState = advanceGameClock(gameState, gameTuning.firstTaskTicketDelayInMilliseconds);
    expect(gameState.taskTickets).toHaveLength(1);
    for (let second = 0; second < 120; second += 1) {
      gameState = { ...advanceGameClock(gameState, 1_000), parentSanity: 70 };
      expect(gameState.taskTickets.length).toBeLessThanOrEqual(gameTuning.maximumOpenTaskTickets);
    }
  });

  it("the same seed always deals the same tickets", () => {
    const firstRound = advanceGameClock(createAwakeState({ seed: 99 }), 30_000);
    const secondRound = advanceGameClock(createAwakeState({ seed: 99 }), 30_000);
    expect(firstRound.taskTickets).toEqual(secondRound.taskTickets);
  });

  it("a ticket left to run out costs sanity", () => {
    let gameState = withTicket(createAwakeState(), { taskType: "makeBottle", millisecondsRemaining: 1_000 });
    gameState = advanceGameClock(gameState, 1_100);
    expect(gameState.taskTickets).toHaveLength(0);
    expect(gameState.parentSanity).toBeCloseTo(70 - gameTuning.parentSanityLostForMissedTicket);
    expect(gameState.recentHappenings.at(-1)?.description).toContain("Missed");
  });

  it("making a bottle: hold at the sink, then hold at the stove, and the reward lands in a slot", () => {
    let gameState = moveParentTo(
      withTicket(createAwakeState(), { taskType: "makeBottle", rewardPowerUp: "pacifier" }),
      besideTheSink,
    );
    const fillStep = getAvailableInteractions(gameState, "parent").find((interaction) => interaction.action === "doTaskStep");
    expect(fillStep).toMatchObject({ buttonLabel: "Fill bottle", holdDurationInMilliseconds: 1_500 });

    gameState = startHoldingInteraction(gameState, "parent", { action: "doTaskStep", targetIdentifier: "1" }).gameState;
    gameState = advanceGameClock(gameState, 1_600);
    expect(gameState.taskTickets[0]?.completedStepCount).toBe(1);

    gameState = moveParentTo(gameState, besideTheStove);
    gameState = startHoldingInteraction(gameState, "parent", { action: "doTaskStep", targetIdentifier: "1" }).gameState;
    gameState = advanceGameClock(gameState, 2_100);
    expect(gameState.taskTickets).toHaveLength(0);
    expect(gameState.parentStatus.powerUpSlots[0]).toEqual({ powerUpType: "pacifier", quantity: 1 });
  });

  it("steps must be done in order: the stove does nothing for a bottle that hasn't been filled", () => {
    const gameState = moveParentTo(withTicket(createAwakeState(), { taskType: "makeBottle" }), besideTheStove);
    expect(getAvailableInteractions(gameState, "parent").some((interaction) => interaction.action === "doTaskStep")).toBe(false);
  });

  it("some steps are a single tap (grabbing veggies from the fridge)", () => {
    let gameState = moveParentTo(withTicket(createAwakeState(), { taskType: "chopVegetables" }), besideTheFridge);
    gameState = applyInteraction(gameState, "parent", { action: "doTaskStep", targetIdentifier: "1" }).gameState;
    expect(gameState.taskTickets[0]?.completedStepCount).toBe(1);
  });

  it("high sanity makes holds faster, low sanity slower", () => {
    const ticketState = moveParentTo(withTicket(createAwakeState(), { taskType: "makeBottle" }), besideTheSink);
    const holdAt = (parentSanity: number) =>
      getAvailableInteractions({ ...ticketState, parentSanity }, "parent").find(
        (interaction) => interaction.action === "doTaskStep",
      )?.holdDurationInMilliseconds;
    expect(holdAt(90)).toBe(1_200);
    expect(holdAt(50)).toBe(1_500);
    expect(holdAt(10)).toBe(Math.round(1_500 / 0.7));
  });

  it("a crying Cyrus interrupts a task in progress", () => {
    let gameState = moveParentTo(withTicket(createAwakeState(), { taskType: "makeBottle" }), besideTheSink);
    gameState = startHoldingInteraction(gameState, "parent", { action: "doTaskStep", targetIdentifier: "1" }).gameState;
    gameState = activateCyrusAbility(gameState, "cry").gameState;
    expect(gameState.parentStatus.heldInteraction).toBeNull();
  });
});

describe("power-up slots", () => {
  it("the same item stacks in one slot; a new kind takes the next empty slot; when full there's no room", () => {
    let slots = addPowerUpToSlots([null, null, null], "pacifier").powerUpSlots;
    slots = addPowerUpToSlots(slots, "pacifier").powerUpSlots;
    expect(slots[0]).toEqual({ powerUpType: "pacifier", quantity: 2 });
    slots = addPowerUpToSlots(slots, "cabinetLock").powerUpSlots;
    slots = addPowerUpToSlots(slots, "fancyCoffee").powerUpSlots;
    expect(slots.map((slot) => slot?.powerUpType)).toEqual(["pacifier", "cabinetLock", "fancyCoffee"]);
    expect(addPowerUpToSlots(slots, "playpen").wasAdded).toBe(false);
  });

  it("using one spends one, and an emptied slot frees up", () => {
    let gameState = withPowerUp(createAwakeState(), "fancyCoffee", 2);
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    expect(gameState.parentStatus.powerUpSlots[0]?.quantity).toBe(1);
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    expect(gameState.parentStatus.powerUpSlots[0]).toBeNull();
  });
});

describe("what each power-up does", () => {
  it("fancy coffee: a big sanity boost, anywhere", () => {
    const gameState = activatePowerUpFromSlot(withPowerUp(createAwakeState(), "fancyCoffee"), 0).gameState;
    expect(gameState.parentSanity).toBe(70 + gameTuning.fancyCoffeeSanityBoost);
  });

  it("cabinet lock: Cyrus can no longer open the cabinet it's put on", () => {
    const besideTheSinkCabinet = { x: 9.4, z: 1.4 };
    let gameState = withPowerUp(createAwakeState({ parent: besideTheSinkCabinet, cyrus: besideTheSinkCabinet }), "cabinetLock");
    expect(getPowerUpSlotStatuses(gameState)[0]?.hint).toBe("Lock the cabinet under the sink");
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    expect(
      applyInteraction(gameState, "cyrus", { action: "openObject", targetIdentifier: "kitchenSinkCabinet" }).wasApplied,
    ).toBe(false);
  });

  it("pacifier: stops the crying and keeps him quiet for a while", () => {
    let gameState = createAwakeState({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } });
    gameState = activateCyrusAbility(gameState, "cry").gameState;
    gameState = activatePowerUpFromSlot(withPowerUp(gameState, "pacifier"), 0).gameState;
    expect(gameState.cyrusStatus.isCrying).toBe(false);
    expect(gameState.cyrusStatus.abilityCooldownMillisecondsRemaining.cry).toBeGreaterThanOrEqual(
      gameTuning.pacifierCryCooldownInMilliseconds,
    );
  });

  it("squeaky toy: Cyrus is stuck squeaking until he presses enough times (or it times out)", () => {
    let gameState = withPowerUp(createAwakeState({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } }), "squeakyToy");
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    expect(gameState.cyrusStatus.containment?.containmentKind).toBe("squeakyToy");
    // He can't crawl away while squeaking.
    expect(
      applyReportedPosition(gameState, {
        role: "cyrus",
        reportedPosition: { x: 3.8, z: 4 },
        millisecondsSincePreviousReport: 500,
      }).wasAcceptedAsReported,
    ).toBe(false);
    for (let press = 0; press < gameTuning.squeakyToyEscapePresses; press += 1) {
      gameState = applyInteraction(gameState, "cyrus", { action: "escapeContainment", targetIdentifier: null }).gameState;
    }
    expect(gameState.cyrusStatus.containment).toBeNull();
  });

  it("high chair: only when carrying Cyrus; he's set down in it and must throw peas to escape", () => {
    let gameState = withPowerUp(createAwakeState({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } }), "highChair");
    expect(getPowerUpSlotStatuses(gameState)[0]).toMatchObject({ isUsableNow: false, hint: "Pick Cyrus up first" });
    gameState = applyInteraction(gameState, "parent", { action: "pickUpCyrus", targetIdentifier: null }).gameState;
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    expect(gameState.cyrusStatus).toMatchObject({ isBeingCarried: false, containment: { containmentKind: "highChair" } });
    expect(getAvailableInteractions(gameState, "cyrus")[0]?.buttonLabel).toContain("Throw a pea!");
    // It times out eventually so nobody's stuck forever.
    gameState = advanceGameClock(gameState, gameTuning.highChairMaximumDurationInMilliseconds + 100);
    expect(gameState.cyrusStatus.containment).toBeNull();
  });

  it("playpen: Cyrus escapes by mashing Wriggle", () => {
    let gameState = withPowerUp(createAwakeState({ parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } }), "playpen");
    gameState = applyInteraction(gameState, "parent", { action: "pickUpCyrus", targetIdentifier: null }).gameState;
    gameState = activatePowerUpFromSlot(gameState, 0).gameState;
    for (let press = 0; press < gameTuning.playpenEscapePresses; press += 1) {
      const wriggleResult = activateCyrusAbility(gameState, "wriggle");
      expect(wriggleResult.wasUsed).toBe(true);
      gameState = wriggleResult.gameState;
    }
    expect(gameState.cyrusStatus.containment).toBeNull();
    expect(activateCyrusAbility(gameState, "wriggle").wasUsed).toBe(false);
  });
});

describe("the parent's chores wait while Cyrus needs them", () => {
  it("crying or a dirty diaper stops every open chore's timer for a moment", () => {
    let gameState = advanceGameClock(
      startRound(createInitialGameState({ randomSeed: 3 })),
      gameTuning.tidyUpRushDurationInMilliseconds + 6_000,
    );
    const openTicket = gameState.taskTickets[0];
    expect(openTicket).toBeDefined();
    const timeLeftBeforeTheCry = openTicket!.millisecondsRemaining;
    gameState = activateCyrusAbility(gameState, "cry").gameState;
    expect(gameState.parentStatus.ticketTimersPausedMillisecondsRemaining).toBe(
      gameTuning.ticketTimersPauseWhenCyrusNeedsTheParentInMilliseconds,
    );
    gameState = advanceGameClock(gameState, gameTuning.ticketTimersPauseWhenCyrusNeedsTheParentInMilliseconds - 100);
    expect(gameState.taskTickets[0]?.millisecondsRemaining).toBe(timeLeftBeforeTheCry);
    gameState = advanceGameClock(gameState, 200);
    gameState = advanceGameClock(gameState, 1_000);
    expect(gameState.taskTickets[0]?.millisecondsRemaining).toBeLessThan(timeLeftBeforeTheCry);
  });
});
