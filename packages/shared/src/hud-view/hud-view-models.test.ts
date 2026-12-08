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
  startHoldingInteraction,
  startRound,
} from "../game-rules/index.ts";
import { generateChaosBotEvents, runScriptedRound } from "../test-bots/index.ts";
import {
  describeActionButton,
  describeAlerts,
  describeCenterBanner,
  describeCyrusAbilityButtons,
  describeInteractionHighlights,
  describeLatestHappening,
  describeNapClock,
  describeParentArcButtons,
  describeProgressOverCharacter,
  describeRoundResult,
  describeSanityChange,
  describeTickets,
  describeWayfindingTargets,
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
        title: "Cyrus is crying!",
        detail: "Go to him and soothe him",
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
        itemInCyrusHands: { looseItemIdentifier: "livingRoomCrayon", stage: "chewing", millisecondsLeftInStage: 2_400 },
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
        isPaused: false,
        sanityGainText: "+10",
        sanityLossText: "\u221210",
      },
    ]);
  });
});

describe("the action arc", () => {
  it("fades the big button when nothing is in reach, and turns it coral for an emergency", () => {
    const awakeState = createAwakeState();
    expect(describeActionButton(null, awakeState, "parent")).toEqual({
      icon: "hands",
      label: "Nothing in reach",
      state: "idle",
    });
    const takeItFromCyrus: AvailableInteraction = {
      action: "takeLooseItemFromCyrus",
      targetIdentifier: null,
      buttonLabel: "Take the crayon!",
      priority: 0,
      holdDurationInMilliseconds: null,
      inputSlot: "contextButton",
      distanceInMetres: 0.5,
    };
    const chewingState: GameState = {
      ...awakeState,
      cyrusStatus: {
        ...awakeState.cyrusStatus,
        itemInCyrusHands: { looseItemIdentifier: "livingRoomCrayon", stage: "chewing", millisecondsLeftInStage: 3_000 },
      },
    };
    expect(describeActionButton(takeItFromCyrus, chewingState, "parent")).toMatchObject({
      label: "Take it!",
      state: "emergency",
    });
    // A toy he's only carrying off is worth taking, but not an emergency.
    const carryingState: GameState = {
      ...awakeState,
      cyrusStatus: {
        ...awakeState.cyrusStatus,
        itemInCyrusHands: { looseItemIdentifier: "nurseryBlocks", stage: "carrying", millisecondsLeftInStage: 0 },
      },
    };
    expect(describeActionButton(takeItFromCyrus, carryingState, "parent")).toMatchObject({ label: "Take it", state: "ready" });
  });

  it("starts soothing with one tap, then the button reads Stop until it's done", () => {
    const cryingState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    const besideCyrusState: GameState = {
      ...cryingState,
      playerPositions: { ...cryingState.playerPositions, parent: cryingState.playerPositions.cyrus },
    };
    const soothe = getAvailableInteractions(besideCyrusState, "parent").find(
      (interaction) => interaction.action === "sootheCyrus",
    );
    expect(describeActionButton(soothe ?? null, besideCyrusState, "parent")).toEqual({
      icon: "heart",
      label: "Soothe",
      state: "ready",
    });
    const soothingState = startHoldingInteraction(besideCyrusState, "parent", {
      action: "sootheCyrus",
      targetIdentifier: null,
    }).gameState;
    expect(describeActionButton(soothe ?? null, soothingState, "parent")).toEqual({
      icon: "heart",
      label: "Stop",
      state: "ready",
    });
  });

  it("shows Cyrus's cooldowns with seconds left, and greys out Wriggle under its own name when it can't be used", () => {
    const afterCryState = activateCyrusAbility(createAwakeState(), "cry").gameState;
    const calmAgainState: GameState = { ...afterCryState, cyrusStatus: { ...afterCryState.cyrusStatus, isCrying: false } };
    const [cryButton, , , wriggleButton] = describeCyrusAbilityButtons(calmAgainState);
    expect(cryButton).toMatchObject({
      state: "cooldown",
      cooldownSecondsText: String(gameTuning.cryCooldownInMilliseconds / 1000),
    });
    expect(cryButton?.cooldownFractionRemaining).toBeCloseTo(1);
    // Buttons never describe the game state ("Not stuck"): it's just greyed out.
    expect(wriggleButton).toMatchObject({ state: "disabled", label: "Wriggle" });
  });

  it("shows empty slots, greys out what can't be used here (under its own name, with the count), and highlights the pacifier while he cries", () => {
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
    expect(lockSlot).toMatchObject({ state: "disabled", label: "Lock", quantity: 2, testIdentifier: "power-up-slot-1" });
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
    expect(shortenReason("Sanity boost")).toBe("Sanity boost");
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
      parentSanity: 38.4,
    };
    expect(describeRoundResult(finishedState, "parent")).toEqual({
      hasWon: true,
      title: "You win!",
      reason: "Cyrus fell asleep safe and sound.",
      stats: [
        { statKey: "boo-boos", value: "2/3", caption: "Boo-boos" },
        { statKey: "chores", value: "4", caption: "Chores done" },
        { statKey: "sanity", value: "38%", caption: "Sanity left" },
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

describe("progress over a character's head", () => {
  it("labels the parent's hold by what they're doing, and Cyrus's escape by presses", () => {
    const awakeState = createAwakeState();
    const choppingState: GameState = {
      ...awakeState,
      taskTickets: [
        {
          ticketNumber: 1,
          taskType: "chopVegetables",
          completedStepCount: 1,
          millisecondsRemaining: 20_000,
          rewardPowerUp: "cabinetLock",
        },
      ],
      parentStatus: {
        ...awakeState.parentStatus,
        heldInteraction: {
          action: "doTaskStep",
          // Task steps are held by ticket number (that's what the rules send), not by station.
          targetIdentifier: "1",
          millisecondsHeld: 500,
          millisecondsRequired: 2_000,
        },
      },
    };
    expect(describeProgressOverCharacter(choppingState, "parent")).toEqual({
      label: "Chopping",
      fractionAtSnapshot: 0.25,
      fillsOverTime: true,
      millisecondsRequired: 2_000,
      isDanger: false,
    });
    expect(describeProgressOverCharacter(choppingState, "cyrus")).toBeNull();

    const escapingState: GameState = {
      ...awakeState,
      cyrusStatus: {
        ...awakeState.cyrusStatus,
        containment: {
          containmentKind: "highChair",
          escapePressesRemaining: gameTuning.highChairEscapePresses / 2,
          millisecondsRemaining: 5_000,
          position: { x: 4, z: 3 },
        },
      },
    };
    expect(describeProgressOverCharacter(escapingState, "cyrus")).toMatchObject({
      label: "Escaping",
      fractionAtSnapshot: 0.5,
      fillsOverTime: false,
    });
  });

  it("shows danger over Cyrus: grabbing, then chewing, and wobbling on furniture", () => {
    const awakeState = createAwakeState();
    const withCyrus = (cyrusChanges: Partial<GameState["cyrusStatus"]>): GameState => ({
      ...awakeState,
      cyrusStatus: { ...awakeState.cyrusStatus, ...cyrusChanges },
    });
    expect(
      describeProgressOverCharacter(
        withCyrus({
          itemInCyrusHands: {
            looseItemIdentifier: "hallwaySock",
            stage: "grabbing",
            millisecondsLeftInStage: gameTuning.cyrusGrabDurationInMilliseconds * 0.75,
          },
        }),
        "cyrus",
      ),
    ).toMatchObject({ label: "Grabbing…", fractionAtSnapshot: 0.25, isDanger: true });
    expect(
      describeProgressOverCharacter(
        withCyrus({
          itemInCyrusHands: {
            looseItemIdentifier: "hallwaySock",
            stage: "chewing",
            millisecondsLeftInStage: gameTuning.uhOhTimerDurationInMilliseconds * 0.2,
          },
        }),
        "cyrus",
      ),
    ).toMatchObject({ label: "Chewing!", fractionAtSnapshot: 0.8, isDanger: true });
    expect(
      describeProgressOverCharacter(
        withCyrus({ climbingObjectIdentifier: "livingRoomCouch", wobbleMeterFraction: 0.6 }),
        "cyrus",
      ),
    ).toMatchObject({ label: "Wobbling!", fractionAtSnapshot: 0.6, isDanger: true, fillsOverTime: true });
  });
});

describe("sanity pop-ups", () => {
  it("names chores as the reason sanity jumps, and ignores the slow drains", () => {
    const awakeState = createAwakeState();
    const choreDoneState: GameState = {
      ...awakeState,
      parentSanity: awakeState.parentSanity + gameTuning.parentSanityGainedForFinishingTicket,
      completedTicketCount: awakeState.completedTicketCount + 1,
    };
    expect(describeSanityChange(awakeState, choreDoneState)).toEqual({
      amountText: "+10",
      reasonText: "Chore done",
      isGain: true,
    });

    const choreMissedState: GameState = {
      ...awakeState,
      parentSanity: awakeState.parentSanity - gameTuning.parentSanityLostForMissedTicket,
      recentHappenings: [
        ...awakeState.recentHappenings,
        { happeningNumber: (awakeState.recentHappenings.at(-1)?.happeningNumber ?? 0) + 1, description: "Missed: Make a bottle" },
      ],
    };
    expect(describeSanityChange(awakeState, choreMissedState)).toEqual({
      amountText: "\u221210",
      reasonText: "Chore missed",
      isGain: false,
    });

    expect(describeSanityChange(awakeState, { ...awakeState, parentSanity: awakeState.parentSanity - 0.2 })).toBeNull();
  });
});

describe("wayfinding", () => {
  it("points the parent at the oldest chore's next station, then at the home of what they're carrying", () => {
    const awakeState: GameState = {
      ...createAwakeState(),
      taskTickets: [
        {
          ticketNumber: 4,
          taskType: "loadDishwasher",
          completedStepCount: 0,
          millisecondsRemaining: 20_000,
          rewardPowerUp: "pacifier",
        },
      ],
    };
    expect(describeWayfindingTargets(awakeState, "parent")).toEqual([
      expect.objectContaining({ targetKey: "chore:4:0", label: "Rinse dishes", tone: "chore" }),
    ]);
    expect(describeWayfindingTargets(awakeState, "cyrus")).toEqual([]);

    const carryingState: GameState = {
      ...awakeState,
      looseItems: [{ looseItemIdentifier: "hallwaySock", whereabouts: { kind: "carriedByParent" } }],
      parentStatus: { ...awakeState.parentStatus, carriedLooseItemIdentifier: "hallwaySock" },
    };
    expect(describeWayfindingTargets(carryingState, "parent")).toEqual([
      expect.objectContaining({ targetKey: "home:nurseryLaundryHamper", label: "Hamper", tone: "home" }),
    ]);
  });

  it("puts Cyrus first when he's grabbing something", () => {
    const awakeState = createAwakeState();
    const grabbingState: GameState = {
      ...awakeState,
      cyrusStatus: {
        ...awakeState.cyrusStatus,
        itemInCyrusHands: { looseItemIdentifier: "livingRoomCrayon", stage: "grabbing", millisecondsLeftInStage: 1_000 },
      },
    };
    expect(describeWayfindingTargets(grabbingState, "parent")[0]).toEqual({
      targetKey: "cyrus",
      target: { kind: "character", role: "cyrus" },
      label: "Take it!",
      tone: "danger",
    });
  });
});

describe("highlight outlines", () => {
  it("outlines what the buttons would act on: the item to pick up, its home once carried, and Cyrus", () => {
    const awakeState: GameState = {
      ...createAwakeState(),
      looseItems: [{ looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: { x: 3.4, z: 4.3 } } }],
      playerPositions: { parent: { x: 3.4, z: 4.5 }, cyrus: { x: 3.6, z: 4.6 } },
    };
    expect(describeInteractionHighlights(awakeState, getAvailableInteractions(awakeState, "parent")).sort()).toEqual([
      "character:cyrus",
      "looseItem:livingRoomCrayon",
    ]);

    const carryingAtTheToyBox: GameState = {
      ...awakeState,
      looseItems: [{ looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "carriedByParent" } }],
      parentStatus: { ...awakeState.parentStatus, carriedLooseItemIdentifier: "livingRoomCrayon" },
      playerPositions: { parent: { x: 5.2, z: 7.8 }, cyrus: { x: 1, z: 1 } },
    };
    expect(describeInteractionHighlights(carryingAtTheToyBox, getAvailableInteractions(carryingAtTheToyBox, "parent"))).toEqual([
      "object:nurseryToyBox",
    ]);
  });

  it("outlines nothing when nothing is in reach", () => {
    const awakeState: GameState = {
      ...createAwakeState(),
      looseItems: [],
      playerPositions: { parent: { x: 3.4, z: 3.4 }, cyrus: { x: 10, z: 8 } },
    };
    expect(describeInteractionHighlights(awakeState, getAvailableInteractions(awakeState, "parent"))).toEqual([]);
  });
});
