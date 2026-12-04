import { describe, expect, it } from "vitest";
import {
  activateCyrusAbility,
  activatePowerUpFromSlot,
  advanceGameClock,
  completeTaskStep,
  createInitialGameState,
  detectSoundCues,
  type GameState,
  gameTuning,
  startRound,
  type TaskTicket,
} from "./index.ts";

/**
 * Sound cues are derived purely from consecutive snapshots, so each test makes one real rule
 * change and checks the sound that comes out of it (and that nothing else fires).
 */

function createAwakeState(): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 5 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    clutterItems: [],
    millisecondsUntilNextTicket: 999_999,
    playerPositions: { parent: { x: 3, z: 4 }, cyrus: { x: 10, z: 8 } },
  };
}

function withTicket(gameState: GameState, ticket: Partial<TaskTicket>): GameState {
  return {
    ...gameState,
    taskTickets: [
      {
        ticketNumber: 1,
        taskType: "loadDishwasher",
        completedStepCount: 0,
        millisecondsRemaining: 30_000,
        rewardPowerUp: "fancyCoffee",
        ...ticket,
      },
    ],
  };
}

describe("detectSoundCues", () => {
  it("chimes at nap time, again when Cyrus wakes, and plays each phone its own result at the end", () => {
    const waitingState = createInitialGameState({ randomSeed: 5 });
    const tidyUpState = startRound(waitingState);
    expect(detectSoundCues(waitingState, tidyUpState, "parent")).toEqual(["napTimeChime"]);

    const awakeState = advanceGameClock(tidyUpState, gameTuning.tidyUpRushDurationInMilliseconds);
    expect(detectSoundCues(tidyUpState, awakeState, "cyrus")).toContain("cyrusWakesUp");

    const finishedState: GameState = { ...awakeState, phase: "finished", winningRole: "cyrus" };
    expect(detectSoundCues(awakeState, finishedState, "cyrus")).toEqual(["roundWon"]);
    expect(detectSoundCues(awakeState, finishedState, "parent")).toEqual(["roundLost"]);
  });

  it("plays Cyrus's abilities: a cry, a roar and a soiled diaper", () => {
    const awakeState = createAwakeState();
    const cryingState = activateCyrusAbility(awakeState, "cry").gameState;
    expect(detectSoundCues(awakeState, cryingState, "parent")).toEqual(["cryStarted"]);

    const roaringState = activateCyrusAbility(awakeState, "gremlinMode").gameState;
    expect(detectSoundCues(awakeState, roaringState, "parent")).toEqual(["gremlinRoar"]);

    const soiledState = activateCyrusAbility(awakeState, "soilDiaper").gameState;
    expect(detectSoundCues(awakeState, soiledState, "parent")).toEqual(["diaperSoiled"]);
  });

  it("dings for a task step, and plays the reward sound (not a step ding) when the ticket is finished", () => {
    const ticketState = withTicket(createAwakeState(), { taskType: "loadDishwasher" });
    const afterFirstStep = completeTaskStep(ticketState, 1);
    expect(detectSoundCues(ticketState, afterFirstStep, "parent")).toEqual(["taskStepDone"]);

    const afterLastStep = completeTaskStep(afterFirstStep, 1);
    expect(afterLastStep.taskTickets).toHaveLength(0);
    expect(detectSoundCues(afterFirstStep, afterLastStep, "parent")).toEqual(["rewardEarned"]);
  });

  it("buzzes when a ticket runs out, and whooshes when a power-up is used", () => {
    const nearlyExpiredState = withTicket(createAwakeState(), { millisecondsRemaining: 50 });
    const expiredState = advanceGameClock(nearlyExpiredState, 100);
    expect(detectSoundCues(nearlyExpiredState, expiredState, "parent")).toContain("ticketMissed");

    const stateWithCoffee: GameState = {
      ...createAwakeState(),
      parentStatus: {
        ...createAwakeState().parentStatus,
        powerUpSlots: [{ powerUpType: "fancyCoffee", quantity: 1 }, null, null],
      },
    };
    const afterCoffee = activatePowerUpFromSlot(stateWithCoffee, 0).gameState;
    expect(detectSoundCues(stateWithCoffee, afterCoffee, "parent")).toEqual(["powerUpUsed"]);
  });

  it("plays nothing when nothing changed, and nothing for a rematch reset", () => {
    const awakeState = createAwakeState();
    expect(detectSoundCues(awakeState, awakeState, "parent")).toEqual([]);
    const busyState = activateCyrusAbility(awakeState, "cry").gameState;
    expect(detectSoundCues(busyState, createInitialGameState({ randomSeed: 6 }), "parent")).toEqual([]);
  });
});
