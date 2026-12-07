import { addRecentHappening, type CyrusAbility, type CyrusStatus, type GameState } from "./game-state.ts";
import { pressEscapeFromContainment } from "./power-ups.ts";
import { changeParentSanity, recordBooBoo } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * Cyrus's four abilities (Space, 1, 2, 3 on a keyboard): Cry, Soil diaper, Gremlin mode
 * and Wriggle. Like everything in game-rules these are pure functions: the client uses
 * `getCyrusAbilityStatuses` to draw the buttons and cooldown rings, and the server uses
 * `activateCyrusAbility` to decide what actually happens.
 */

export interface CyrusAbilityStatus {
  readonly ability: CyrusAbility;
  readonly buttonLabel: string;
  readonly isUsableNow: boolean;
  /** 0 when ready; otherwise how long until it is (drives the cooldown ring). */
  readonly cooldownMillisecondsRemaining: number;
  readonly cooldownTotalMilliseconds: number;
  /** Short explanation for a greyed-out button, e.g. "Already crying". */
  readonly reasonUnavailable: string | null;
}

const cooldownTotalsByAbility: Readonly<Record<Exclude<CyrusAbility, "wriggle">, number>> = {
  cry: gameTuning.cryCooldownInMilliseconds,
  soilDiaper: gameTuning.soilDiaperCooldownInMilliseconds,
  gremlinMode: gameTuning.gremlinModeCooldownInMilliseconds,
};

/** Order matters: it's the order of the buttons and keys (Space, 1, 2, 3). */
export const cyrusAbilitiesInButtonOrder: readonly CyrusAbility[] = ["cry", "soilDiaper", "gremlinMode", "wriggle"];

function describeWhyAbilityIsUnavailable(gameState: GameState, ability: CyrusAbility): string | null {
  const { cyrusStatus } = gameState;
  if (gameState.phase !== "cyrusAwake") {
    return gameState.phase === "tidyUpRush" ? "Still napping" : "Round over";
  }
  switch (ability) {
    case "cry":
      if (cyrusStatus.isCrying) {
        return "Already crying";
      }
      break;
    case "soilDiaper":
      if (cyrusStatus.hasDirtyDiaper) {
        return "Already stinky";
      }
      if (cyrusStatus.soiledDiaperCount >= gameTuning.maximumSoiledDiapersPerRound) {
        return "All out";
      }
      break;
    case "gremlinMode":
      if (cyrusStatus.isBeingCarried) {
        return "Being held";
      }
      if (cyrusStatus.containment) {
        return "Stuck";
      }
      if (cyrusStatus.gremlinRoarMillisecondsRemaining > 0 || cyrusStatus.gremlinSpeedBurstMillisecondsRemaining > 0) {
        return "Already a gremlin";
      }
      break;
    case "wriggle":
      // Wriggling is how he mashes his way out of the playpen.
      return cyrusStatus.containment?.containmentKind === "playpen" ? null : "Nothing to escape";
  }
  if (cyrusStatus.abilityCooldownMillisecondsRemaining[ability] > 0) {
    return "Recharging";
  }
  return null;
}

const buttonLabelsByAbility: Readonly<Record<CyrusAbility, string>> = {
  cry: "Cry",
  soilDiaper: "Diaper",
  gremlinMode: "Gremlin",
  wriggle: "Wriggle",
};

export function getCyrusAbilityStatuses(gameState: GameState): CyrusAbilityStatus[] {
  return cyrusAbilitiesInButtonOrder.map((ability) => {
    const reasonUnavailable = describeWhyAbilityIsUnavailable(gameState, ability);
    return {
      ability,
      buttonLabel: buttonLabelsByAbility[ability],
      isUsableNow: reasonUnavailable === null,
      cooldownMillisecondsRemaining:
        ability === "wriggle" ? 0 : gameState.cyrusStatus.abilityCooldownMillisecondsRemaining[ability],
      cooldownTotalMilliseconds: ability === "wriggle" ? 0 : cooldownTotalsByAbility[ability],
      reasonUnavailable,
    };
  });
}

function startCooldown(cyrusStatus: CyrusStatus, ability: Exclude<CyrusAbility, "wriggle">): CyrusStatus {
  return {
    ...cyrusStatus,
    abilityCooldownMillisecondsRemaining: {
      ...cyrusStatus.abilityCooldownMillisecondsRemaining,
      [ability]: cooldownTotalsByAbility[ability],
    },
  };
}

/**
 * Cyrus needs the parent right now (crying, a dirty diaper): their chore timers stop for a
 * moment so going to him first is the obvious thing to do. Tops the pause up, never stacks it.
 */
function pauseTicketTimersForCyrus(parentStatus: GameState["parentStatus"]): GameState["parentStatus"] {
  return {
    ...parentStatus,
    ticketTimersPausedMillisecondsRemaining: Math.max(
      parentStatus.ticketTimersPausedMillisecondsRemaining,
      gameTuning.ticketTimersPauseWhenCyrusNeedsTheParentInMilliseconds,
    ),
  };
}

/** Cyrus pressed an ability button. Returns the state unchanged (wasUsed: false) if it isn't usable right now. */
export function activateCyrusAbility(
  gameState: GameState,
  ability: CyrusAbility,
): { readonly gameState: GameState; readonly wasUsed: boolean } {
  if (describeWhyAbilityIsUnavailable(gameState, ability) !== null) {
    return { gameState, wasUsed: false };
  }
  const { cyrusStatus, parentStatus } = gameState;

  switch (ability) {
    case "cry": {
      // "The parent has to drop everything": a task in progress is interrupted (soothing him isn't).
      const heldInteractionSurvivesTheCry = parentStatus.heldInteraction?.action === "sootheCyrus";
      return {
        gameState: addRecentHappening(
          {
            ...gameState,
            cyrusStatus: { ...startCooldown(cyrusStatus, "cry"), isCrying: true },
            parentStatus: pauseTicketTimersForCyrus(
              heldInteractionSurvivesTheCry ? parentStatus : { ...parentStatus, heldInteraction: null },
            ),
          },
          "WAAAH! Cyrus is crying!",
        ),
        wasUsed: true,
      };
    }
    case "soilDiaper":
      return {
        gameState: addRecentHappening(
          {
            ...gameState,
            cyrusStatus: {
              ...startCooldown(cyrusStatus, "soilDiaper"),
              hasDirtyDiaper: true,
              dirtyDiaperMillisecondsElapsed: 0,
              hasDirtyDiaperAlreadyCausedBooBoo: false,
              soiledDiaperCount: cyrusStatus.soiledDiaperCount + 1,
            },
            parentStatus: pauseTicketTimersForCyrus(parentStatus),
          },
          "Something smells… Cyrus needs a change!",
        ),
        wasUsed: true,
      };
    case "gremlinMode":
      return {
        gameState: addRecentHappening(
          {
            ...gameState,
            cyrusStatus: {
              ...startCooldown(cyrusStatus, "gremlinMode"),
              gremlinRoarMillisecondsRemaining: gameTuning.gremlinRoarDurationInMilliseconds,
              gremlinSpeedBurstMillisecondsRemaining: 0,
            },
          },
          "ROOOAAAR! Gremlin mode!",
        ),
        wasUsed: true,
      };
    case "wriggle":
      return { gameState: pressEscapeFromContainment(gameState), wasUsed: true };
  }
}

/** Runs every tick while Cyrus is awake: cooldowns, crying and diaper drains, the gremlin roar and speed burst. */
export function advanceCyrusAbilityTimers(gameState: GameState, elapsedMilliseconds: number): GameState {
  const { cyrusStatus } = gameState;
  const cooldowns = cyrusStatus.abilityCooldownMillisecondsRemaining;

  // The roar comes first; when it ends, the speed burst starts.
  const roarMillisecondsRemaining = Math.max(0, cyrusStatus.gremlinRoarMillisecondsRemaining - elapsedMilliseconds);
  const roarJustEnded = cyrusStatus.gremlinRoarMillisecondsRemaining > 0 && roarMillisecondsRemaining === 0;
  const speedBurstMillisecondsRemaining = roarJustEnded
    ? gameTuning.gremlinSpeedBurstDurationInMilliseconds
    : Math.max(0, cyrusStatus.gremlinSpeedBurstMillisecondsRemaining - elapsedMilliseconds);

  let updatedState: GameState = {
    ...gameState,
    cyrusStatus: {
      ...cyrusStatus,
      abilityCooldownMillisecondsRemaining: {
        cry: Math.max(0, cooldowns.cry - elapsedMilliseconds),
        soilDiaper: Math.max(0, cooldowns.soilDiaper - elapsedMilliseconds),
        gremlinMode: Math.max(0, cooldowns.gremlinMode - elapsedMilliseconds),
      },
      gremlinRoarMillisecondsRemaining: roarMillisecondsRemaining,
      gremlinSpeedBurstMillisecondsRemaining: speedBurstMillisecondsRemaining,
      dirtyDiaperMillisecondsElapsed: cyrusStatus.hasDirtyDiaper
        ? cyrusStatus.dirtyDiaperMillisecondsElapsed + elapsedMilliseconds
        : 0,
    },
  };

  // Crying and a dirty diaper both wear the parent down every second they go on.
  const secondsElapsed = elapsedMilliseconds / 1000;
  const sanityDrainPerSecond =
    (cyrusStatus.isCrying ? gameTuning.parentSanityDrainPerSecondWhileCyrusCries : 0) +
    (cyrusStatus.hasDirtyDiaper ? gameTuning.parentSanityDrainPerSecondWhileDiaperIsDirty : 0);
  if (sanityDrainPerSecond > 0) {
    updatedState = changeParentSanity(updatedState, -sanityDrainPerSecond * secondsElapsed);
    if (updatedState.phase === "finished") {
      return updatedState;
    }
  }

  // A diaper left too long is a boo-boo (diaper rash), but only once per diaper.
  if (
    updatedState.cyrusStatus.hasDirtyDiaper &&
    !updatedState.cyrusStatus.hasDirtyDiaperAlreadyCausedBooBoo &&
    updatedState.cyrusStatus.dirtyDiaperMillisecondsElapsed >= gameTuning.dirtyDiaperMillisecondsBeforeBooBoo
  ) {
    updatedState = addRecentHappening(
      { ...updatedState, cyrusStatus: { ...updatedState.cyrusStatus, hasDirtyDiaperAlreadyCausedBooBoo: true } },
      "Diaper rash! Boo-boo!",
    );
    updatedState = recordBooBoo(updatedState);
  }
  return updatedState;
}

/** Gremlin mode's speed burst doubles Cyrus's crawling speed; during the roar he stands still. */
export function getCyrusSpeedMultiplierFromAbilities(cyrusStatus: CyrusStatus): number {
  return cyrusStatus.gremlinSpeedBurstMillisecondsRemaining > 0 ? gameTuning.gremlinSpeedMultiplier : 1;
}

export function isCyrusRoaring(cyrusStatus: CyrusStatus): boolean {
  return cyrusStatus.gremlinRoarMillisecondsRemaining > 0;
}
