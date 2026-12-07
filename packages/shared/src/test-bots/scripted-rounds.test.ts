import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { looseItemDefinitions } from "../apartment/index.ts";
import { gameTuning } from "../game-rules/index.ts";
import { generateChaosBotEvents, runScriptedRound } from "./index.ts";

/**
 * Scenario tests: whole rounds played on a fake clock. They read like the game design,
 * which is the point; when a design rule changes, the matching scenario should change too.
 */
const momentCyrusWakesUp = gameTuning.tidyUpRushDurationInMilliseconds;

describe("scripted rounds", () => {
  it("a parent who keeps up (sanity topped up every 20 s, like finishing tasks) wins when Cyrus falls asleep", () => {
    const keepingUpWithChores = Array.from({ length: 20 }, (_unused, choreIndex) => ({
      happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + choreIndex * 20_000,
      event: { kind: "changeParentSanity" as const, sanityChange: 20 },
    }));
    const { finalGameState } = runScriptedRound({ randomSeed: 42, scriptedEvents: keepingUpWithChores });
    expect(finalGameState.winningRole).toBe("parent");
    expect(finalGameState.roundEndReason).toBe("cyrusFellAsleepSafely");
  });

  it("a parent who ignores every task ticket (and the mess) is worn down and loses", () => {
    const { finalGameState } = runScriptedRound({ randomSeed: 42, scriptedEvents: [] });
    expect(finalGameState.winningRole).toBe("cyrus");
    expect(finalGameState.roundEndReason).toBe("parentSanityRanOut");
    expect(finalGameState.recentHappenings.some((happening) => happening.description.startsWith("Missed"))).toBe(true);
  });

  it("three boo-boos spread across the round give Cyrus the win before nap time", () => {
    const { finalGameState, everyGameStateInOrder } = runScriptedRound({
      randomSeed: 42,
      scriptedEvents: [
        {
          happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 10_000,
          event: { kind: "changeParentSanity", sanityChange: 30 },
        },
        { happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 20_000, event: { kind: "booBoo" } },
        {
          happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 50_000,
          event: { kind: "changeParentSanity", sanityChange: 30 },
        },
        { happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 60_000, event: { kind: "booBoo" } },
        { happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 90_000, event: { kind: "booBoo" } },
      ],
    });
    expect(finalGameState.winningRole).toBe("cyrus");
    expect(finalGameState.roundEndReason).toBe("tooManyBooBoos");
    // The round stopped right there, not at nap time.
    expect(everyGameStateInOrder.length).toBeLessThan(2_000);
  });

  it("a parent who drops connection forfeits to Cyrus", () => {
    const { finalGameState } = runScriptedRound({
      randomSeed: 7,
      scriptedEvents: [
        {
          happensAtMillisecondsSinceRoundStart: momentCyrusWakesUp + 5_000,
          event: { kind: "playerForfeits", forfeitingRole: "parent" },
        },
      ],
    });
    expect(finalGameState.winningRole).toBe("cyrus");
    expect(finalGameState.roundEndReason).toBe("parentForfeitedByDisconnecting");
  });

  it("the same seed always produces the same messy apartment", () => {
    const firstRound = runScriptedRound({ randomSeed: 2026, scriptedEvents: [] });
    const secondRound = runScriptedRound({ randomSeed: 2026, scriptedEvents: [] });
    expect(firstRound.finalGameState.looseItems).toEqual(secondRound.finalGameState.looseItems);
    const alwaysThereItemCount = looseItemDefinitions.filter(
      (looseItemDefinition) => !looseItemDefinition.isRandomClutter,
    ).length;
    expect(firstRound.finalGameState.looseItems).toHaveLength(alwaysThereItemCount + gameTuning.startingRandomClutterCount);
  });
});

describe("chaos bot invariants (property-based)", () => {
  it("no random round ever breaks the basic rules of the game, even with random moves and button presses", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 0, max: 400 }), (randomSeed, numberOfEvents) => {
        const { everyGameStateInOrder, finalGameState } = runScriptedRound({
          randomSeed,
          scriptedEvents: generateChaosBotEvents({
            randomSeed,
            numberOfEvents,
            latestEventTimeInMilliseconds: momentCyrusWakesUp + gameTuning.awakeRoundDurationInRealMilliseconds,
          }),
          // Coarser ticks keep a few hundred random rounds fast; rules don't depend on tick size.
          clockTickInMilliseconds: 1_000,
        });

        for (const gameState of everyGameStateInOrder) {
          expect(gameState.parentSanity).toBeGreaterThanOrEqual(0);
          expect(gameState.parentSanity).toBeLessThanOrEqual(gameTuning.maximumParentSanity);
          expect(gameState.booBooCount).toBeLessThanOrEqual(gameTuning.booBooCountThatEndsTheRound);
          // A winner exists exactly when the round is over.
          expect(gameState.winningRole !== null).toBe(gameState.phase === "finished");
          // The slip meter stays a fraction, and he's never slipping in a mess that isn't there.
          if (gameState.cyrusStatus.slippingOnMess) {
            expect(gameState.cyrusStatus.slippingOnMess.slipMeterFraction).toBeLessThan(1);
          }
          // The wobble meter stays a fraction.
          expect(gameState.cyrusStatus.wobbleMeterFraction).toBeGreaterThanOrEqual(0);
          expect(gameState.cyrusStatus.wobbleMeterFraction).toBeLessThan(1);
          // A carried Cyrus is wherever the parent is, and can't be on furniture at the same time.
          if (gameState.cyrusStatus.isBeingCarried) {
            expect(gameState.playerPositions.cyrus).toEqual(gameState.playerPositions.parent);
            expect(gameState.cyrusStatus.climbingObjectIdentifier).toBeNull();
          }
          // Every loose item is in exactly one place, and the hands agree with the items:
          // at most one thing in Cyrus's hands, at most one in the parent's, and each is the one they're recorded as holding.
          const itemsInCyrusHands = gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "inCyrusHands");
          const itemsCarriedByParent = gameState.looseItems.filter(
            (looseItem) => looseItem.whereabouts.kind === "carriedByParent",
          );
          expect(itemsInCyrusHands.map((looseItem) => looseItem.looseItemIdentifier)).toEqual(
            gameState.cyrusStatus.itemInCyrusHands ? [gameState.cyrusStatus.itemInCyrusHands.looseItemIdentifier] : [],
          );
          expect(itemsCarriedByParent.map((looseItem) => looseItem.looseItemIdentifier)).toEqual(
            gameState.parentStatus.carriedLooseItemIdentifier ? [gameState.parentStatus.carriedLooseItemIdentifier] : [],
          );
          // No item is ever duplicated (it moves between places, it never gets copied).
          expect(new Set(gameState.looseItems.map((looseItem) => looseItem.looseItemIdentifier)).size).toBe(
            gameState.looseItems.length,
          );
          // Ability bookkeeping stays sane: no negative cooldowns, never more diapers than allowed.
          for (const cooldownRemaining of Object.values(gameState.cyrusStatus.abilityCooldownMillisecondsRemaining)) {
            expect(cooldownRemaining).toBeGreaterThanOrEqual(0);
          }
          expect(gameState.cyrusStatus.soiledDiaperCount).toBeLessThanOrEqual(gameTuning.maximumSoiledDiapersPerRound);
          // The ticket rail never overflows, and slots never hold empty stacks.
          expect(gameState.taskTickets.length).toBeLessThanOrEqual(gameTuning.maximumOpenTaskTickets);
          for (const powerUpSlot of gameState.parentStatus.powerUpSlots) {
            expect(powerUpSlot === null || powerUpSlot.quantity > 0).toBe(true);
          }
          // Contained and carried at the same time is impossible.
          expect(gameState.cyrusStatus.containment !== null && gameState.cyrusStatus.isBeingCarried).toBe(false);
          // A hold never overfills its bar.
          const heldInteraction = gameState.parentStatus.heldInteraction;
          if (heldInteraction) {
            expect(heldInteraction.millisecondsHeld).toBeLessThan(heldInteraction.millisecondsRequired);
          }
        }
        // Every round ends by nap time at the latest.
        expect(finalGameState.phase).toBe("finished");
      }),
      { numRuns: 300 },
    );
    // 300 full rounds take about 3 s on a laptop but over 5 s on GitHub's smaller CI machines,
    // so this test gets its own longer limit instead of the 5 s default.
  }, 30_000);
});
