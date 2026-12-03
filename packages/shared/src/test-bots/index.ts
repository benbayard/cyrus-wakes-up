import {
  advanceGameClock,
  applyInteraction,
  applyReportedPosition,
  changeParentMorale,
  createInitialGameState,
  forfeitRound,
  type GameState,
  getAvailableInteractions,
  type PlayerRole,
  putClutterItemAway,
  recordBooBoo,
  startRound,
} from "../game-rules/index.ts";
import { createSeededRandomNumberGenerator } from "../random/index.ts";

/**
 * Bots and a fake-clock round runner for tests.
 *
 * A scripted round is a list of things that happen at given moments of real time,
 * measured from the moment both players joined (so the 30-second tidy-up is included).
 * Running it applies the same pure rules the game room server uses, ticking the clock
 * in server-sized steps, and returns every state along the way so tests can assert on
 * the final result or on anything in between.
 */

export type ScriptedRoundEvent =
  | { readonly kind: "booBoo" }
  | { readonly kind: "changeParentMorale"; readonly moraleChange: number }
  | { readonly kind: "putClutterItemAway"; readonly clutterItemIdentifier: string }
  | { readonly kind: "playerForfeits"; readonly forfeitingRole: PlayerRole }
  /** Takes a step in some direction (as a phone would report it), for chaos testing. */
  | { readonly kind: "playerSteps"; readonly role: PlayerRole; readonly stepAlongX: number; readonly stepAlongZ: number }
  /** Presses the context button for one of whatever's available right now (picked by `choiceFraction`). */
  | { readonly kind: "playerPressesContextButton"; readonly role: PlayerRole; readonly choiceFraction: number };

export interface TimedScriptedRoundEvent {
  readonly happensAtMillisecondsSinceRoundStart: number;
  readonly event: ScriptedRoundEvent;
}

export function applyScriptedRoundEvent(gameState: GameState, scriptedEvent: ScriptedRoundEvent): GameState {
  switch (scriptedEvent.kind) {
    case "booBoo":
      return recordBooBoo(gameState);
    case "changeParentMorale":
      return changeParentMorale(gameState, scriptedEvent.moraleChange);
    case "putClutterItemAway":
      return putClutterItemAway(gameState, scriptedEvent.clutterItemIdentifier);
    case "playerForfeits":
      return forfeitRound(gameState, scriptedEvent.forfeitingRole);
    case "playerSteps": {
      const currentPosition = gameState.playerPositions[scriptedEvent.role];
      return applyReportedPosition(gameState, {
        role: scriptedEvent.role,
        reportedPosition: { x: currentPosition.x + scriptedEvent.stepAlongX, z: currentPosition.z + scriptedEvent.stepAlongZ },
        millisecondsSincePreviousReport: 500,
      }).gameState;
    }
    case "playerPressesContextButton": {
      const availableInteractions = getAvailableInteractions(gameState, scriptedEvent.role);
      const chosenInteraction = availableInteractions[Math.floor(scriptedEvent.choiceFraction * availableInteractions.length)];
      return chosenInteraction ? applyInteraction(gameState, scriptedEvent.role, chosenInteraction).gameState : gameState;
    }
  }
}

export interface ScriptedRoundResult {
  readonly finalGameState: GameState;
  readonly everyGameStateInOrder: readonly GameState[];
}

export function runScriptedRound(options: {
  readonly randomSeed: number;
  readonly scriptedEvents: readonly TimedScriptedRoundEvent[];
  /** How far to run the clock; defaults to long enough for any round to finish. */
  readonly totalMillisecondsToSimulate?: number;
  readonly clockTickInMilliseconds?: number;
}): ScriptedRoundResult {
  const clockTickInMilliseconds = options.clockTickInMilliseconds ?? 100;
  const totalMillisecondsToSimulate = options.totalMillisecondsToSimulate ?? 6 * 60_000;
  const eventsSortedByTime = [...options.scriptedEvents].sort(
    (firstEvent, secondEvent) =>
      firstEvent.happensAtMillisecondsSinceRoundStart - secondEvent.happensAtMillisecondsSinceRoundStart,
  );

  let currentGameState = startRound(createInitialGameState({ randomSeed: options.randomSeed }));
  const everyGameStateInOrder: GameState[] = [currentGameState];
  let nextEventIndex = 0;

  for (
    let millisecondsSinceRoundStart = 0;
    millisecondsSinceRoundStart <= totalMillisecondsToSimulate && currentGameState.phase !== "finished";
    millisecondsSinceRoundStart += clockTickInMilliseconds
  ) {
    // Apply every event due at or before this moment, then advance one tick.
    while (
      nextEventIndex < eventsSortedByTime.length &&
      (eventsSortedByTime[nextEventIndex]?.happensAtMillisecondsSinceRoundStart ?? Number.POSITIVE_INFINITY) <=
        millisecondsSinceRoundStart
    ) {
      const dueEvent = eventsSortedByTime[nextEventIndex];
      if (dueEvent) {
        currentGameState = applyScriptedRoundEvent(currentGameState, dueEvent.event);
        everyGameStateInOrder.push(currentGameState);
      }
      nextEventIndex += 1;
    }
    currentGameState = advanceGameClock(currentGameState, clockTickInMilliseconds);
    everyGameStateInOrder.push(currentGameState);
  }

  return { finalGameState: currentGameState, everyGameStateInOrder };
}

/**
 * A "chaos" bot: a seeded stream of random but legal events, used by property tests to
 * hammer the rules with rounds no human would script.
 */
export function generateChaosBotEvents(options: {
  readonly randomSeed: number;
  readonly numberOfEvents: number;
  readonly latestEventTimeInMilliseconds: number;
}): TimedScriptedRoundEvent[] {
  const nextRandomNumber = createSeededRandomNumberGenerator(options.randomSeed);
  return Array.from({ length: options.numberOfEvents }, (): TimedScriptedRoundEvent => {
    const happensAtMillisecondsSinceRoundStart = Math.floor(nextRandomNumber() * options.latestEventTimeInMilliseconds);
    const eventKindRoll = nextRandomNumber();
    const randomRole: PlayerRole = nextRandomNumber() < 0.5 ? "parent" : "cyrus";
    if (eventKindRoll < 0.05) {
      return { happensAtMillisecondsSinceRoundStart, event: { kind: "booBoo" } };
    }
    if (eventKindRoll < 0.15) {
      // Morale swings between -30 and +30, like a mix of cries, finished tasks and coffee.
      return {
        happensAtMillisecondsSinceRoundStart,
        event: { kind: "changeParentMorale", moraleChange: Math.round((nextRandomNumber() - 0.5) * 60) },
      };
    }
    if (eventKindRoll < 0.6) {
      return {
        happensAtMillisecondsSinceRoundStart,
        event: {
          kind: "playerSteps",
          role: randomRole,
          stepAlongX: (nextRandomNumber() - 0.5) * 2,
          stepAlongZ: (nextRandomNumber() - 0.5) * 2,
        },
      };
    }
    if (eventKindRoll < 0.99) {
      return {
        happensAtMillisecondsSinceRoundStart,
        event: { kind: "playerPressesContextButton", role: randomRole, choiceFraction: nextRandomNumber() },
      };
    }
    return { happensAtMillisecondsSinceRoundStart, event: { kind: "playerForfeits", forfeitingRole: randomRole } };
  });
}
