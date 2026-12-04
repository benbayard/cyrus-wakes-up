import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  type AvailableInteraction,
  activateCyrusAbility,
  advanceGameClock,
  createInitialGameState,
  type GameState,
  gameTuning,
  getAvailableInteractions,
  startRound,
} from "../game-rules/index.ts";
import { generateChaosBotEvents, runScriptedRound } from "../test-bots/index.ts";
import {
  describeActionButton,
  describeAlerts,
  describeCenterBanner,
  describeCyrusAbilityButtons,
  describeLatestHappening,
  describeNapClock,
  describeParentArcButtons,
  describeRoundResult,
  describeTickets,
  maximumShortReasonLength,
  shortenReason,
} from "./index.ts";

function createAwakeState(): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 7 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return { ...awakeState, millisecondsUntilNextTicket: 999_999 };
}

function withPowerUps(gameState: GameState, powerUpSlots: GameState["parentStatus"]["powerUpSlots"]): GameState {
  return { ...gameState, parentStatus: { ...gameState.parentStatus, powerUpSlots } };
}

describe("top bar and banners", () => {
  it("counts the tidy-up rush down for the parent and tells Cyrus he's napping", () => {
    const tidyUpState = advanceGameClock(startRound(createInitialGameState({ randomSeed: 7 })), 6_000);
    expect(describeCenterBanner(tidyUpState, "parent")).toEqual({
      headline: "Cyrus is napping",
      chipIcon: "broom",
      chipText: "Tidy up before he wakes",
      chipTimerText: "0:24",
    });
    expect(describeCenterBanner(tidyUpState, "cyrus")?.headline).toBe("You're napping");
  });

  it("shows a wake-up card, then nothing, then the one-hour card", () => {
    const awakeState = createAwakeState();
    expect(describeCenterBanner(awakeState, "parent")).toMatchObject({
      headline: "Cyrus is awake!",
      chipText: "2 hours until nap",
    });
    expect(describeCenterBanner(advanceGameClock(awakeState, 30_000), "parent")).toBeNull();
    const oneHourLeftState = {
      ...awakeState,
      millisecondsElapsedInCurrentPhase: gameTuning.awakeRoundDurationInRealMilliseconds / 2,
    };
    expect(describeCenterBanner(oneHourLeftState, "cyrus")).toMatchObject({ headline: "1 hour left" });
  });

  it("runs the nap clock from 2:00 to 0:00 while the gold line fills", () => {
    const awakeState = createAwakeState();
    expect(describeNapClock(awakeState)).toEqual({ timeText: "2:00", caption: "until nap", dayProgressFraction: 0 });
    const halfWayState = {
      ...awakeState,
      millisecondsElapsedInCurrentPhase: gameTuning.awakeRoundDurationInRealMilliseconds / 2,
    };
    expect(describeNapClock(halfWayState)).toMatchObject({ timeText: "1:00", dayProgressFraction: 0.5 });
  });
});

describe("alerts", () => {
  it("words the same situation differently for each phone", () => {
    const cryingState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    expect(describeAlerts(cryingState, "parent")).toEqual([
      expect.objectContaining({
        title: "Crying",
        detail: "Stand next to him and hold",
        tone: "urgent",
        testIdentifier: "crying-alert",
      }),
    ]);
    expect(describeAlerts(cryingState, "cyrus")).toEqual([expect.objectContaining({ title: "WAAAH!", tone: "cyrus" })]);
  });

  it("puts an uh-oh first and shows the dirty diaper's meter filling towards a boo-boo", () => {
    const awakeState = createAwakeState();
    const busyState: GameState = {
      ...awakeState,
      cyrusStatus: {
        ...awakeState.cyrusStatus,
        isCrying: true,
        hasDirtyDiaper: true,
        dirtyDiaperMillisecondsElapsed: gameTuning.dirtyDiaperMillisecondsBeforeBooBoo / 4,
        mouthedObjectIdentifier: "livingRoomCrayon",
        uhOhMillisecondsRemaining: 2_400,
      },
    };
    const alerts = describeAlerts(busyState, "parent");
    expect(alerts.map((alert) => alert.alertKey)).toEqual(["uh-oh", "crying", "diaper"]);
    expect(alerts[0]).toMatchObject({ countdownText: "2.4s", tone: "urgent" });
    expect(alerts[2]?.meterFraction).toBeCloseTo(0.25);
  });

  it("shows nothing before Cyrus is awake", () => {
    expect(describeAlerts(startRound(createInitialGameState({ randomSeed: 7 })), "parent")).toEqual([]);
  });
});

describe("chore tickets", () => {
  it("names the next station, counts steps, and turns coral when time is short", () => {
    const awakeState = createAwakeState();
    const ticketState: GameState = {
      ...awakeState,
      taskTickets: [
        {
          ticketNumber: 1,
          taskType: "makeBottle",
          completedStepCount: 1,
          millisecondsRemaining: 2_000,
          rewardPowerUp: "pacifier",
        },
      ],
    };
    expect(describeTickets(ticketState)).toEqual([
      {
        ticketNumber: 1,
        icon: "bottle",
        taskName: "Make a bottle",
        nextStationName: expect.stringMatching(/^[A-Z]/),
        stepProgressText: "1/2",
        timeFractionRemaining: expect.any(Number),
        rewardIcon: "pacifier",
        rewardName: "a pacifier",
        isRunningOut: true,
      },
    ]);
  });
});

describe("the action arc", () => {
  it("fades the big button when nothing is in reach, and turns it coral for an emergency", () => {
    const awakeState = createAwakeState();
    expect(describeActionButton(null, awakeState)).toEqual({
      icon: "hands",
      label: "Nothing in reach",
      state: "idle",
      isHoldAction: false,
    });
    const fishOut: AvailableInteraction = {
      action: "fishObjectOutOfMouth",
      targetIdentifier: "livingRoomCrayon",
      buttonLabel: "Fish out the crayon!",
      priority: 0,
      holdDurationInMilliseconds: null,
      inputSlot: "contextButton",
      distanceInMetres: 0.5,
    };
    expect(describeActionButton(fishOut, awakeState)).toMatchObject({ label: "Fish it out!", state: "emergency" });
  });

  it("labels soothing as a short hold action", () => {
    const cryingState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    const besideCyrusState: GameState = {
      ...cryingState,
      playerPositions: { ...cryingState.playerPositions, parent: cryingState.playerPositions.cyrus },
    };
    const soothe = getAvailableInteractions(besideCyrusState, "parent").find(
      (interaction) => interaction.action === "sootheCyrus",
    );
    expect(describeActionButton(soothe ?? null, besideCyrusState)).toEqual({
      icon: "heart",
      label: "Soothe",
      state: "ready",
      isHoldAction: true,
    });
  });

  it("shows Cyrus's cooldowns with seconds left, and why Wriggle can't be used", () => {
    const afterCryState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    const calmAgainState: GameState = { ...afterCryState, cyrusStatus: { ...afterCryState.cyrusStatus, isCrying: false } };
    const [cryButton, , , wriggleButton] = describeCyrusAbilityButtons(calmAgainState);
    expect(cryButton).toMatchObject({
      state: "cooldown",
      cooldownSecondsText: String(gameTuning.cryCooldownInMilliseconds / 1000),
    });
    expect(cryButton?.cooldownFractionRemaining).toBeCloseTo(1);
    expect(wriggleButton).toMatchObject({ state: "disabled", label: "Not stuck" });
  });

  it("shows empty slots, a short reason with the count, and highlights the pacifier while he cries", () => {
    const cryingState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    const stockedState = withPowerUps(cryingState, [
      { powerUpType: "cabinetLock", quantity: 2 },
      { powerUpType: "pacifier", quantity: 1 },
      null,
    ]);
    const besideCyrusState: GameState = {
      ...stockedState,
      playerPositions: { ...stockedState.playerPositions, parent: stockedState.playerPositions.cyrus },
    };
    const [, lockSlot, pacifierSlot, emptySlot] = describeParentArcButtons(besideCyrusState, null);
    expect(lockSlot).toMatchObject({ state: "disabled", label: "Need cabinet", quantity: 2, testIdentifier: "power-up-slot-1" });
    expect(pacifierSlot).toMatchObject({ state: "highlight", label: "Pacifier", quantity: 1 });
    expect(emptySlot).toMatchObject({ state: "empty", label: null });
  });

  it("never gives a button a label too long for it, in any moment of hundreds of random rounds", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), (randomSeed) => {
        const { everyGameStateInOrder } = runScriptedRound({
          randomSeed,
          scriptedEvents: generateChaosBotEvents({
            randomSeed,
            numberOfEvents: 120,
            latestEventTimeInMilliseconds:
              gameTuning.tidyUpRushDurationInMilliseconds + gameTuning.awakeRoundDurationInRealMilliseconds,
          }),
          clockTickInMilliseconds: 1_000,
        });
        for (const gameState of everyGameStateInOrder) {
          const buttons = [...describeCyrusAbilityButtons(gameState), ...describeParentArcButtons(gameState, null)];
          for (const button of buttons) {
            expect(button.label?.length ?? 0).toBeLessThanOrEqual(maximumShortReasonLength);
          }
          const alertKeys = [...describeAlerts(gameState, "parent"), ...describeAlerts(gameState, "cyrus")].map(
            (alert) => alert.testIdentifier,
          );
          expect(new Set(alertKeys).size * 2).toBe(alertKeys.length);
        }
      }),
      { numRuns: 25 },
    );
  });

  it("shortens long reasons and leaves short ones alone", () => {
    expect(shortenReason("Pick Cyrus up first")).toBe("Hold him");
    expect(shortenReason("Morale boost")).toBe("Morale boost");
    expect(shortenReason("A very long reason nobody wrote a short form for").length).toBe(maximumShortReasonLength);
  });
});

describe("toasts", () => {
  it("picks an icon from what happened, and flags boo-boos as urgent", () => {
    expect(describeLatestHappening([])).toBeNull();
    expect(describeLatestHappening([{ happeningNumber: 3, description: "Boo-boo! The vase fell over." }])).toEqual({
      toastKey: 3,
      icon: "bandage",
      text: "Boo-boo! The vase fell over.",
      tone: "urgent",
    });
  });
});

describe("the result card", () => {
  it("tells each phone the same ending from its own side, with the three stats", () => {
    const finishedState: GameState = {
      ...createAwakeState(),
      phase: "finished",
      winningRole: "parent",
      roundEndReason: "cyrusFellAsleepSafely",
      booBooCount: 2,
      completedTicketCount: 4,
      parentMorale: 38.4,
    };
    expect(describeRoundResult(finishedState, "parent")).toEqual({
      hasWon: true,
      title: "You win!",
      reason: "Cyrus fell asleep safe and sound.",
      stats: [
        { statKey: "boo-boos", value: "2/3", caption: "Boo-boos" },
        { statKey: "chores", value: "4", caption: "Chores done" },
        { statKey: "morale", value: "38%", caption: "Morale left" },
      ],
    });
    expect(describeRoundResult(finishedState, "cyrus")).toMatchObject({
      hasWon: false,
      title: "So close",
      reason: "Nap time. The parent kept you safe.",
    });
    expect(describeRoundResult(createAwakeState(), "parent")).toBeNull();
  });
});
