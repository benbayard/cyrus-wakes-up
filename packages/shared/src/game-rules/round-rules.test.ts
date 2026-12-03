import { describe, expect, it } from "vitest";
import {
  advanceGameClock,
  changeParentMorale,
  createInitialGameState,
  gameTuning,
  getParentMoraleSpeedBand,
  recordBooBoo,
  startRound,
} from "./index.ts";

/** A round that has just reached the "Cyrus wakes up" moment, the starting point for most rule tests. */
function createStateWithCyrusJustAwake() {
  return advanceGameClock(startRound(createInitialGameState({ randomSeed: 1 })), gameTuning.tidyUpRushDurationInMilliseconds);
}

describe("round phases", () => {
  it("waits for both players before the clock starts", () => {
    const waitingState = createInitialGameState({ randomSeed: 1 });
    expect(advanceGameClock(waitingState, 10_000)).toBe(waitingState);
  });

  it("gives the parent a 30-second tidy-up rush before Cyrus wakes", () => {
    const tidyUpState = startRound(createInitialGameState({ randomSeed: 1 }));
    expect(tidyUpState.phase).toBe("tidyUpRush");
    expect(advanceGameClock(tidyUpState, 29_999).phase).toBe("tidyUpRush");
    expect(advanceGameClock(tidyUpState, 30_000).phase).toBe("cyrusAwake");
  });

  it("carries leftover time from the tidy-up into the awake phase", () => {
    const tidyUpState = startRound(createInitialGameState({ randomSeed: 1 }));
    const afterLargeStep = advanceGameClock(tidyUpState, 30_000 + 1_234);
    expect(afterLargeStep.phase).toBe("cyrusAwake");
    expect(afterLargeStep.millisecondsElapsedInCurrentPhase).toBe(1_234);
  });

  it("ends with a parent win when Cyrus falls asleep after 5 real minutes", () => {
    const napTimeState = advanceGameClock(createStateWithCyrusJustAwake(), 5 * 60_000);
    expect(napTimeState.phase).toBe("finished");
    expect(napTimeState.winningRole).toBe("parent");
    expect(napTimeState.roundEndReason).toBe("cyrusFellAsleepSafely");
  });
});

describe("boo-boos", () => {
  it("costs the parent morale for each boo-boo", () => {
    const afterOneBooBoo = recordBooBoo(createStateWithCyrusJustAwake());
    expect(afterOneBooBoo.booBooCount).toBe(1);
    expect(afterOneBooBoo.parentMorale).toBe(gameTuning.startingParentMorale - gameTuning.parentMoraleLostPerBooBoo);
  });

  it("ends the round immediately with a Cyrus win at 3 boo-boos", () => {
    const afterThreeBooBoos = recordBooBoo(recordBooBoo(recordBooBoo(changeParentMorale(createStateWithCyrusJustAwake(), 100))));
    expect(afterThreeBooBoos.phase).toBe("finished");
    expect(afterThreeBooBoos.winningRole).toBe("cyrus");
    expect(afterThreeBooBoos.roundEndReason).toBe("tooManyBooBoos");
  });

  it("can't happen while Cyrus is still napping", () => {
    const tidyUpState = startRound(createInitialGameState({ randomSeed: 1 }));
    expect(recordBooBoo(tidyUpState).booBooCount).toBe(0);
  });
});

describe("parent morale", () => {
  it("is clamped between 0 and 100", () => {
    expect(changeParentMorale(createStateWithCyrusJustAwake(), 500).parentMorale).toBe(100);
  });

  it("ends the round with a Cyrus win when it hits zero", () => {
    const brokenParentState = changeParentMorale(createStateWithCyrusJustAwake(), -1_000);
    expect(brokenParentState.winningRole).toBe("cyrus");
    expect(brokenParentState.roundEndReason).toBe("parentMoraleRanOut");
  });

  it.each([
    [100, 1.25],
    [80, 1.25],
    [79, 1.0],
    [40, 1.0],
    [39, 0.85],
    [20, 0.85],
    [19, 0.7],
    [0, 0.7],
  ])("morale %i gives a %f× speed multiplier", (parentMorale, expectedSpeedMultiplier) => {
    expect(getParentMoraleSpeedBand(parentMorale).speedMultiplier).toBe(expectedSpeedMultiplier);
  });
});
