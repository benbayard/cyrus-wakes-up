import { describe, expect, it } from "vitest";
import { roleStartingPositions } from "../apartment/index.ts";
import { advanceGameClock, createInitialGameState, decideAcceptedPositionFromReport, gameTuning, startRound } from "./index.ts";

const tidyUpState = startRound(createInitialGameState({ randomSeed: 3 }));
const awakeState = advanceGameClock(tidyUpState, gameTuning.tidyUpRushDurationInMilliseconds);

describe("position reports", () => {
  it("accepts a normal step", () => {
    const decision = decideAcceptedPositionFromReport({
      role: "parent",
      gameState: awakeState,
      previouslyAcceptedPosition: { x: 3, z: 2.5 },
      reportedPosition: { x: 3.15, z: 2.5 },
      millisecondsSincePreviousReport: 66,
    });
    expect(decision.wasAcceptedAsReported).toBe(true);
    expect(decision.acceptedPosition).toEqual({ x: 3.15, z: 2.5 });
  });

  it("does not let Cyrus crawl while he is still napping", () => {
    const decision = decideAcceptedPositionFromReport({
      role: "cyrus",
      gameState: tidyUpState,
      previouslyAcceptedPosition: roleStartingPositions.cyrus,
      reportedPosition: { x: 2.5, z: 8 },
      millisecondsSincePreviousReport: 500,
    });
    expect(decision.wasAcceptedAsReported).toBe(false);
    expect(decision.acceptedPosition).toEqual(roleStartingPositions.cyrus);
  });

  it("shortens a teleport across the apartment to a plausible step", () => {
    const decision = decideAcceptedPositionFromReport({
      role: "cyrus",
      gameState: awakeState,
      previouslyAcceptedPosition: { x: 1, z: 1 },
      reportedPosition: { x: 11, z: 1 },
      millisecondsSincePreviousReport: 100,
    });
    expect(decision.wasAcceptedAsReported).toBe(false);
    expect(decision.acceptedPosition.x).toBeLessThan(2);
  });

  it("keeps players inside the walls", () => {
    const decision = decideAcceptedPositionFromReport({
      role: "parent",
      gameState: awakeState,
      previouslyAcceptedPosition: { x: 0.3, z: 0.3 },
      reportedPosition: { x: -0.1, z: 0.3 },
      millisecondsSincePreviousReport: 100,
    });
    expect(decision.acceptedPosition.x).toBeGreaterThan(0);
  });
});
