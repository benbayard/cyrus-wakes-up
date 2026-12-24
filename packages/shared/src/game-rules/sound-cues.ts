import { type CyrusStatus, countMessItemsOnTheFloor, type GameState, type PlayerRole } from "./game-state.ts";
import { findMessOnTheFloor } from "./mess-hazards.ts";
import { gameTuning } from "./tuning.ts";

/**
 * Every sound effect the game can play. The client turns each cue into a short synthesized
 * sound (see apps/game/src/client/audio); this file only decides *when* each one should play.
 */
export type SoundCue =
  | "napTimeChime"
  | "cyrusWakesUp"
  | "cryStarted"
  | "crySoothed"
  | "diaperSoiled"
  | "diaperChanged"
  | "gremlinRoar"
  | "booBoo"
  | "uhOh"
  | "mouthedObjectFishedOut"
  | "wobbleStarted"
  | "troubleUrgent"
  | "troubleResolved"
  | "cyrusPickedUp"
  | "clutterPutAway"
  | "goblinAppeared"
  | "goblinDroppedSomething"
  | "goblinShooed"
  | "newTicket"
  | "taskStepDone"
  | "ticketMissed"
  | "rewardEarned"
  | "powerUpUsed"
  | "escapePress"
  | "escapedContainment"
  | "roundWon"
  | "roundLost";

/**
 * The same warning spans the grab and the chew. One faster reprise in the final
 * third leaves a little rescue time even for a broken mess, the shortest meter.
 */
function troubleCue(cyrus: CyrusStatus): "uhOh" | "wobbleStarted" | "troubleUrgent" | null {
  const item = cyrus.itemInCyrusHands;
  if (item) {
    return item.stage === "chewing" && item.millisecondsLeftInStage <= gameTuning.uhOhTimerDurationInMilliseconds / 3
      ? "troubleUrgent"
      : "uhOh";
  }
  const meter =
    cyrus.slippingOnMess?.slipMeterFraction ?? (cyrus.climbingObjectIdentifier !== null ? cyrus.wobbleMeterFraction : null);
  if (meter === null) return null;
  return meter >= 2 / 3 ? "troubleUrgent" : "wobbleStarted";
}

function countPowerUpsHeld(gameState: GameState): number {
  return gameState.parentStatus.powerUpSlots.reduce((runningTotal, slot) => runningTotal + (slot?.quantity ?? 0), 0);
}

function countCompletedTaskSteps(gameState: GameState): number {
  return gameState.taskTickets.reduce((runningTotal, ticket) => runningTotal + ticket.completedStepCount, 0);
}

/**
 * Compares two consecutive snapshots and lists the sounds to play for whatever changed between
 * them. Pure and deterministic, so it's unit-tested like the rules; the client calls it once per
 * snapshot. `listeningRole` decides the end-of-round jingle (each phone hears its own result).
 */
export function detectSoundCues(previousGameState: GameState, nextGameState: GameState, listeningRole: PlayerRole): SoundCue[] {
  const soundCues: SoundCue[] = [];
  const previousCyrus = previousGameState.cyrusStatus;
  const nextCyrus = nextGameState.cyrusStatus;

  // Phase changes: the start of the round and the end of it.
  if (previousGameState.phase !== nextGameState.phase) {
    if (nextGameState.phase === "tidyUpRush") {
      soundCues.push("napTimeChime");
    } else if (nextGameState.phase === "cyrusAwake") {
      soundCues.push("cyrusWakesUp");
    } else if (nextGameState.phase === "finished") {
      soundCues.push(nextGameState.winningRole === listeningRole ? "roundWon" : "roundLost");
    }
  }
  // A rematch resets everything; don't play a burst of "changes" for that.
  if (nextGameState.phase === "waitingForPlayers" || nextGameState.phase === "finished") {
    return soundCues;
  }

  // Cyrus's abilities and moods.
  if (!previousCyrus.isCrying && nextCyrus.isCrying) {
    soundCues.push("cryStarted");
  } else if (previousCyrus.isCrying && !nextCyrus.isCrying) {
    soundCues.push("crySoothed");
  }
  if (nextCyrus.soiledDiaperCount > previousCyrus.soiledDiaperCount) {
    soundCues.push("diaperSoiled");
  } else if (previousCyrus.hasDirtyDiaper && !nextCyrus.hasDirtyDiaper) {
    soundCues.push("diaperChanged");
  }
  if (previousCyrus.gremlinRoarMillisecondsRemaining <= 0 && nextCyrus.gremlinRoarMillisecondsRemaining > 0) {
    soundCues.push("gremlinRoar");
  }

  // One cue per transition, including when a delayed snapshot skips straight
  // to urgent. A safe rescue replaces the normal pickup sound.
  const previousTrouble = troubleCue(previousCyrus);
  const nextTrouble = troubleCue(nextCyrus);
  const justUrgent = nextTrouble === "troubleUrgent" && previousTrouble !== nextTrouble;
  if (nextGameState.booBooCount > previousGameState.booBooCount) {
    soundCues.push("booBoo");
  } else if (nextTrouble && (!previousTrouble || justUrgent)) {
    soundCues.push(nextTrouble);
  } else if (previousTrouble && !nextTrouble && nextGameState.phase === "cyrusAwake") {
    soundCues.push(previousCyrus.itemInCyrusHands ? "mouthedObjectFishedOut" : "troubleResolved");
  } else if (!previousCyrus.isBeingCarried && nextCyrus.isBeingCarried) {
    soundCues.push("cyrusPickedUp");
  }
  // Tidying sounds: a loose item put away at home, or a knocked-down thing cleaned up.
  // (Just picking an item up doesn't count, even though it's no longer on the floor.)
  const countLooseItemsPutAway = (gameState: GameState) =>
    gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "putAway").length;
  const countLooseItemsOnTheFloor = (gameState: GameState) =>
    gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "onFloor").length;
  const countKnockedDownObjects = (gameState: GameState) =>
    countMessItemsOnTheFloor(gameState) - countLooseItemsOnTheFloor(gameState);
  const tidied =
    countLooseItemsPutAway(nextGameState) > countLooseItemsPutAway(previousGameState) ||
    countKnockedDownObjects(nextGameState) < countKnockedDownObjects(previousGameState);
  // Clearing a spill under Cyrus is a rescue. The slip meter can disappear
  // one tick after the mess, so skip the tidy pop even in that first snapshot.
  if (tidied && (!previousCyrus.slippingOnMess || findMessOnTheFloor(nextGameState, previousCyrus.slippingOnMess.messKey))) {
    soundCues.push("clutterPutAway");
  }

  // The goblin: a cackle when it creeps out, a plop for each thing it dumps, a yelp when shooed.
  const previousGoblin = previousGameState.goblin;
  const nextGoblin = nextGameState.goblin;
  if (previousGoblin.phase === "away" && nextGoblin.phase === "visiting") {
    soundCues.push("goblinAppeared");
  }
  if (previousGoblin.phase === "visiting" && nextGoblin.phase === "visiting") {
    if (nextGoblin.plannedDrops.length < previousGoblin.plannedDrops.length && !nextGoblin.isRunningAway) {
      soundCues.push("goblinDroppedSomething");
    }
    if (nextGoblin.isRunningAway && !previousGoblin.isRunningAway) {
      soundCues.push("goblinShooed");
    }
  }

  // Tickets and power-ups. A finished ticket disappears and pays a power-up; a missed one just disappears.
  const powerUpsHeldBefore = countPowerUpsHeld(previousGameState);
  const powerUpsHeldAfter = countPowerUpsHeld(nextGameState);
  const nextTicketNumbers = new Set(nextGameState.taskTickets.map((ticket) => ticket.ticketNumber));
  const ticketsGone = previousGameState.taskTickets.filter((ticket) => !nextTicketNumbers.has(ticket.ticketNumber));
  if (nextGameState.nextTicketNumber > previousGameState.nextTicketNumber) {
    soundCues.push("newTicket");
  }
  if (powerUpsHeldAfter > powerUpsHeldBefore) {
    soundCues.push("rewardEarned");
  } else if (powerUpsHeldAfter < powerUpsHeldBefore) {
    soundCues.push("powerUpUsed");
  }
  const ticketsGoneUnfinished = ticketsGone.filter((ticket) => ticket.millisecondsRemaining <= 1000);
  if (ticketsGoneUnfinished.length > 0 && powerUpsHeldAfter <= powerUpsHeldBefore) {
    soundCues.push("ticketMissed");
  }
  // Steps of tickets still open (the last step of a ticket is covered by "rewardEarned").
  const stillOpenTicketsBefore = previousGameState.taskTickets.filter((ticket) => nextTicketNumbers.has(ticket.ticketNumber));
  const stepsBefore = stillOpenTicketsBefore.reduce((runningTotal, ticket) => runningTotal + ticket.completedStepCount, 0);
  if (countCompletedTaskSteps(nextGameState) > stepsBefore) {
    soundCues.push("taskStepDone");
  }

  // Cyrus's escape minigames.
  const previousContainment = previousCyrus.containment;
  const nextContainment = nextCyrus.containment;
  if (previousContainment && !nextContainment) {
    soundCues.push("escapedContainment");
  } else if (
    previousContainment &&
    nextContainment &&
    nextContainment.escapePressesRemaining < previousContainment.escapePressesRemaining
  ) {
    soundCues.push("escapePress");
  }

  return soundCues;
}
