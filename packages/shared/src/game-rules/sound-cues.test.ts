import { describe, expect, it } from "vitest";
import {
  activateCyrusAbility,
  activatePowerUpFromSlot,
  advanceGameClock,
  applyInteraction,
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
    looseItems: [],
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

  it("warns on the first reach, stays quiet through chewing, then gives one last warning on both phones", () => {
    const spot = { x: 3.4, z: 4.3 };
    const ready: GameState = {
      ...createAwakeState(),
      playerPositions: { parent: spot, cyrus: spot },
      looseItems: [{ looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: spot } }],
    };
    const grabbing = applyInteraction(ready, "cyrus", {
      action: "grabLooseItem",
      targetIdentifier: "livingRoomCrayon",
    }).gameState;
    const chewing = advanceGameClock(grabbing, gameTuning.cyrusGrabDurationInMilliseconds);
    const urgent = advanceGameClock(chewing, gameTuning.uhOhTimerDurationInMilliseconds * 0.7);
    const rescued = applyInteraction(urgent, "parent", { action: "takeLooseItemFromCyrus", targetIdentifier: null }).gameState;
    const swallowed = advanceGameClock(urgent, gameTuning.uhOhTimerDurationInMilliseconds / 3);

    for (const role of ["parent", "cyrus"] as const) {
      expect(detectSoundCues(ready, grabbing, role)).toEqual(["uhOh"]);
      expect(detectSoundCues(grabbing, chewing, role)).toEqual([]);
      expect(detectSoundCues(chewing, urgent, role)).toEqual(["troubleUrgent"]);
      expect(detectSoundCues(urgent, advanceGameClock(urgent, 100), role)).toEqual([]);
      expect(detectSoundCues(urgent, rescued, role)).toEqual(["mouthedObjectFishedOut"]);
      expect(detectSoundCues(urgent, swallowed, role)).toEqual(["booBoo"]);
      // A delayed snapshot that skipped the grab still plays just one phrase.
      expect(detectSoundCues(ready, urgent, role)).toEqual(["troubleUrgent"]);
    }
  });

  it("distinguishes a rescue from an ordinary pickup and a fall", () => {
    const spot = { x: 1.6, z: 1.5 };
    const ready = { ...createAwakeState(), playerPositions: { parent: spot, cyrus: spot } };
    const pickup = applyInteraction(ready, "parent", { action: "pickUpCyrus", targetIdentifier: null }).gameState;
    const climb = applyInteraction(ready, "cyrus", { action: "climbOnto", targetIdentifier: "livingRoomCouch" }).gameState;
    const early = advanceGameClock(climb, gameTuning.wobbleMeterFillDurationInMilliseconds * 0.6);
    const urgent = advanceGameClock(early, gameTuning.wobbleMeterFillDurationInMilliseconds * 0.1);
    const rescue = applyInteraction(urgent, "parent", { action: "rescueCyrusOffFurniture", targetIdentifier: null }).gameState;
    const fall = advanceGameClock(urgent, gameTuning.wobbleMeterFillDurationInMilliseconds / 3);

    expect(detectSoundCues(ready, pickup, "parent")).toEqual(["cyrusPickedUp"]);
    expect(detectSoundCues(ready, climb, "parent")).toEqual(["wobbleStarted"]);
    expect(detectSoundCues(climb, early, "parent")).toEqual([]);
    expect(detectSoundCues(early, urgent, "parent")).toEqual(["troubleUrgent"]);
    expect(detectSoundCues(urgent, rescue, "parent")).toEqual(["troubleResolved"]);
    expect(detectSoundCues(urgent, fall, "parent")).toEqual(["booBoo"]);
    expect(detectSoundCues(urgent, { ...rescue, phase: "finished", winningRole: "parent" }, "parent")).toEqual(["roundWon"]);
    expect(detectSoundCues(urgent, createInitialGameState({ randomSeed: 6 }), "parent")).toEqual([]);
  });

  it("warns on the shorter slip meter and plays just the rescue when the parent clears the glass", () => {
    const spot = { x: 5.5, z: 1 };
    const ready = { ...createAwakeState(), playerPositions: { parent: spot, cyrus: spot } };
    const broken = applyInteraction(ready, "cyrus", { action: "pullObjectDown", targetIdentifier: "livingRoomVase" }).gameState;
    const sliding = applyInteraction(broken, "cyrus", {
      action: "slideInMess",
      targetIdentifier: "object:livingRoomVase",
    }).gameState;
    const urgent = advanceGameClock(sliding, gameTuning.brokenMessSlipMeterFillDurationInMilliseconds * 0.7);
    const cleared = applyInteraction(urgent, "parent", { action: "cleanUpObject", targetIdentifier: "livingRoomVase" }).gameState;
    const safe = advanceGameClock(cleared, 100);
    expect(detectSoundCues(broken, sliding, "parent")).toEqual(["wobbleStarted"]);
    expect(detectSoundCues(sliding, urgent, "parent")).toEqual(["troubleUrgent"]);
    expect(detectSoundCues(urgent, cleared, "parent")).toEqual([]);
    expect(detectSoundCues(cleared, safe, "parent")).toEqual(["troubleResolved"]);
    expect(detectSoundCues(urgent, safe, "parent")).toEqual(["troubleResolved"]);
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
