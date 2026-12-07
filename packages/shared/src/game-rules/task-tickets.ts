import { getInteractiveObjectDefinition } from "../apartment/index.ts";
import { drawRandomFractionFromStoredState } from "../random/index.ts";
import { getRemainingInGameMinutes } from "./clock-display.ts";
import {
  addRecentHappening,
  type GameState,
  type PowerUpSlot,
  type PowerUpType,
  type TaskTicket,
  type TaskType,
} from "./game-state.ts";
import { changeParentSanity, getParentSanitySpeedBand } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * The parent's household jobs, Overcooked-style. Tickets arrive on a rail with their own
 * countdown; each is a short chain of steps at different stations. Finishing a ticket in
 * time earns the power-up shown on it; letting it run out costs sanity.
 *
 * Steps with a hold duration are done by holding the context button at the station
 * (the progress bar fills faster when sanity is high); steps with 0 are a single tap.
 */

export interface TaskStepDefinition {
  readonly stationIdentifier: string;
  /** Shown on the context button, e.g. "Chop veggies". */
  readonly buttonLabel: string;
  /** 0 for a tap; otherwise how long to hold at normal sanity. */
  readonly baseHoldDurationInMilliseconds: number;
  /** What the parent is carrying to the next station after this step (shown in the HUD), if anything. */
  readonly carriedItemAfterStep: string | null;
  /** Which little 3D animation plays at the station while the step is held. */
  readonly activityAnimation: "rinsing" | "loading" | "chopping" | "stirring" | "warming" | "tying" | "talking" | "grabbing";
}

export interface TaskDefinition {
  readonly displayName: string;
  readonly ticketIcon: string;
  readonly ticketDurationInMilliseconds: number;
  readonly steps: readonly TaskStepDefinition[];
}

export const taskDefinitions: Readonly<Record<TaskType, TaskDefinition>> = {
  loadDishwasher: {
    displayName: "Load the dishwasher",
    ticketIcon: "🍽️",
    ticketDurationInMilliseconds: 40_000,
    steps: [
      {
        stationIdentifier: "kitchenSink",
        buttonLabel: "Rinse dishes",
        baseHoldDurationInMilliseconds: 2_000,
        carriedItemAfterStep: "wet dishes",
        activityAnimation: "rinsing",
      },
      {
        stationIdentifier: "kitchenDishwasher",
        buttonLabel: "Load dishwasher",
        baseHoldDurationInMilliseconds: 2_000,
        carriedItemAfterStep: null,
        activityAnimation: "loading",
      },
    ],
  },
  chopVegetables: {
    displayName: "Chop vegetables",
    ticketIcon: "🥕",
    ticketDurationInMilliseconds: 35_000,
    steps: [
      {
        stationIdentifier: "kitchenFridge",
        buttonLabel: "Grab veggies",
        baseHoldDurationInMilliseconds: 0,
        carriedItemAfterStep: "veggies",
        activityAnimation: "grabbing",
      },
      {
        stationIdentifier: "kitchenCuttingBoard",
        buttonLabel: "Chop veggies",
        baseHoldDurationInMilliseconds: 3_000,
        carriedItemAfterStep: "chopped veggies",
        activityAnimation: "chopping",
      },
      {
        stationIdentifier: "kitchenStove",
        buttonLabel: "Into the pot",
        baseHoldDurationInMilliseconds: 1_000,
        carriedItemAfterStep: null,
        activityAnimation: "stirring",
      },
    ],
  },
  makeBottle: {
    displayName: "Make a bottle",
    ticketIcon: "🍼",
    ticketDurationInMilliseconds: 25_000,
    steps: [
      {
        stationIdentifier: "kitchenSink",
        buttonLabel: "Fill bottle",
        baseHoldDurationInMilliseconds: 1_500,
        carriedItemAfterStep: "bottle",
        activityAnimation: "rinsing",
      },
      {
        stationIdentifier: "kitchenStove",
        buttonLabel: "Warm bottle",
        baseHoldDurationInMilliseconds: 2_000,
        carriedItemAfterStep: null,
        activityAnimation: "warming",
      },
    ],
  },
  takeOutTrash: {
    displayName: "Take out the trash",
    ticketIcon: "🗑️",
    ticketDurationInMilliseconds: 20_000,
    steps: [
      {
        stationIdentifier: "kitchenTrashCan",
        buttonLabel: "Tie the bag",
        baseHoldDurationInMilliseconds: 1_500,
        carriedItemAfterStep: "trash bag",
        activityAnimation: "tying",
      },
      {
        stationIdentifier: "hallwayFrontDoor",
        buttonLabel: "Out it goes",
        baseHoldDurationInMilliseconds: 0,
        carriedItemAfterStep: null,
        activityAnimation: "grabbing",
      },
    ],
  },
  answerWorkCall: {
    displayName: "Answer a work call",
    ticketIcon: "💻",
    ticketDurationInMilliseconds: 15_000,
    steps: [
      {
        stationIdentifier: "livingRoomWorkDesk",
        buttonLabel: "Talk",
        baseHoldDurationInMilliseconds: 5_000,
        carriedItemAfterStep: null,
        activityAnimation: "talking",
      },
    ],
  },
};

const allTaskTypes = Object.keys(taskDefinitions) as TaskType[];

/** Power-ups that can be offered as rewards, unlocking as the clock runs down. */
const rewardPool: readonly { readonly powerUpType: PowerUpType; readonly availableWhenInGameMinutesRemainAtMost: number }[] = [
  { powerUpType: "cabinetLock", availableWhenInGameMinutesRemainAtMost: 120 },
  { powerUpType: "drawerLatch", availableWhenInGameMinutesRemainAtMost: 120 },
  { powerUpType: "pacifier", availableWhenInGameMinutesRemainAtMost: 120 },
  { powerUpType: "squeakyToy", availableWhenInGameMinutesRemainAtMost: 120 },
  { powerUpType: "highChair", availableWhenInGameMinutesRemainAtMost: 60 },
  { powerUpType: "playpen", availableWhenInGameMinutesRemainAtMost: 60 },
  { powerUpType: "fancyCoffee", availableWhenInGameMinutesRemainAtMost: 30 },
];

export function getNextStepOfTicket(taskTicket: TaskTicket): TaskStepDefinition | undefined {
  return taskDefinitions[taskTicket.taskType].steps[taskTicket.completedStepCount];
}

/** What the parent is carrying between stations, if anything (for the HUD). */
export function getItemsTheParentIsCarrying(gameState: GameState): string[] {
  return gameState.taskTickets.flatMap((taskTicket) => {
    const previousStep = taskDefinitions[taskTicket.taskType].steps[taskTicket.completedStepCount - 1];
    return previousStep?.carriedItemAfterStep ? [previousStep.carriedItemAfterStep] : [];
  });
}

/** Holding a task step goes faster in a good mood and slower when frazzled. */
export function getTaskStepHoldDuration(gameState: GameState, taskStep: TaskStepDefinition): number {
  return Math.round(taskStep.baseHoldDurationInMilliseconds / getParentSanitySpeedBand(gameState.parentSanity).speedMultiplier);
}

function drawRandomFraction(gameState: GameState): { readonly randomFraction: number; readonly gameState: GameState } {
  const { randomFraction, nextGeneratorState } = drawRandomFractionFromStoredState(gameState.randomNumberGeneratorState);
  return { randomFraction, gameState: { ...gameState, randomNumberGeneratorState: nextGeneratorState } };
}

/** Adds a new random ticket (task and reward) to the rail. */
export function addRandomTaskTicket(gameState: GameState): GameState {
  const taskDraw = drawRandomFraction(gameState);
  const rewardDraw = drawRandomFraction(taskDraw.gameState);
  const minutesRemaining = getRemainingInGameMinutes(gameState);
  const unlockedRewards = rewardPool.filter((reward) => minutesRemaining <= reward.availableWhenInGameMinutesRemainAtMost);
  // Don't repeat a task that's already on the rail when another is available.
  const tasksNotAlreadyOpen = allTaskTypes.filter(
    (taskType) => !gameState.taskTickets.some((taskTicket) => taskTicket.taskType === taskType),
  );
  const candidateTasks = tasksNotAlreadyOpen.length > 0 ? tasksNotAlreadyOpen : allTaskTypes;
  const taskType = candidateTasks[Math.floor(taskDraw.randomFraction * candidateTasks.length)] ?? "makeBottle";
  const rewardPowerUp =
    unlockedRewards[Math.floor(rewardDraw.randomFraction * unlockedRewards.length)]?.powerUpType ?? "pacifier";
  const newTicket: TaskTicket = {
    ticketNumber: gameState.nextTicketNumber,
    taskType,
    completedStepCount: 0,
    millisecondsRemaining: taskDefinitions[taskType].ticketDurationInMilliseconds,
    rewardPowerUp,
  };
  return {
    ...rewardDraw.gameState,
    taskTickets: [...gameState.taskTickets, newTicket],
    nextTicketNumber: gameState.nextTicketNumber + 1,
  };
}

/** Runs every tick while Cyrus is awake: new tickets arrive, open ones count down and may expire. */
export function advanceTaskTickets(gameState: GameState, elapsedMilliseconds: number): GameState {
  let updatedState: GameState = gameState;

  // Cyrus just started crying or filled his diaper: the chores wait while the parent goes to him.
  const pauseRemaining = updatedState.parentStatus.ticketTimersPausedMillisecondsRemaining;
  if (pauseRemaining > 0) {
    updatedState = {
      ...updatedState,
      parentStatus: {
        ...updatedState.parentStatus,
        ticketTimersPausedMillisecondsRemaining: Math.max(0, pauseRemaining - elapsedMilliseconds),
      },
    };
    return advanceTicketArrivals(updatedState, elapsedMilliseconds);
  }

  // Count down open tickets; expired ones cost sanity.
  const expiredTickets = updatedState.taskTickets.filter((taskTicket) => taskTicket.millisecondsRemaining <= elapsedMilliseconds);
  updatedState = {
    ...updatedState,
    taskTickets: updatedState.taskTickets
      .filter((taskTicket) => taskTicket.millisecondsRemaining > elapsedMilliseconds)
      .map((taskTicket) => ({ ...taskTicket, millisecondsRemaining: taskTicket.millisecondsRemaining - elapsedMilliseconds })),
  };
  for (const expiredTicket of expiredTickets) {
    updatedState = addRecentHappening(
      changeParentSanity(updatedState, -gameTuning.parentSanityLostForMissedTicket),
      `Missed: ${taskDefinitions[expiredTicket.taskType].displayName.toLowerCase()}.`,
    );
    if (updatedState.phase === "finished") {
      return updatedState;
    }
  }
  // A hold on an expired ticket's step ends with it.
  const heldInteraction = updatedState.parentStatus.heldInteraction;
  if (
    heldInteraction?.action === "doTaskStep" &&
    !updatedState.taskTickets.some((taskTicket) => String(taskTicket.ticketNumber) === heldInteraction.targetIdentifier)
  ) {
    updatedState = { ...updatedState, parentStatus: { ...updatedState.parentStatus, heldInteraction: null } };
  }
  return advanceTicketArrivals(updatedState, elapsedMilliseconds);
}

/** New tickets keep arriving even while the open ones' timers are paused. */
function advanceTicketArrivals(gameState: GameState, elapsedMilliseconds: number): GameState {
  const updatedState = gameState;
  // New tickets arrive on a timer (faster in the second hour), up to the rail's limit.
  const millisecondsUntilNextTicket = updatedState.millisecondsUntilNextTicket - elapsedMilliseconds;
  if (millisecondsUntilNextTicket > 0) {
    return { ...updatedState, millisecondsUntilNextTicket };
  }
  const ticketInterval =
    getRemainingInGameMinutes(updatedState) > 60
      ? gameTuning.taskTicketIntervalFirstHourInMilliseconds
      : gameTuning.taskTicketIntervalSecondHourInMilliseconds;
  const stateWithTimerReset: GameState = {
    ...updatedState,
    millisecondsUntilNextTicket: millisecondsUntilNextTicket + ticketInterval,
  };
  if (stateWithTimerReset.taskTickets.length >= gameTuning.maximumOpenTaskTickets) {
    return stateWithTimerReset;
  }
  const stateWithNewTicket = addRandomTaskTicket(stateWithTimerReset);
  const newestTicket = stateWithNewTicket.taskTickets.at(-1);
  return newestTicket
    ? addRecentHappening(stateWithNewTicket, `New task: ${taskDefinitions[newestTicket.taskType].displayName.toLowerCase()}.`)
    : stateWithNewTicket;
}

/** Puts a power-up into the slots: stacks with the same item, else the first empty slot. */
export function addPowerUpToSlots(
  powerUpSlots: readonly (PowerUpSlot | null)[],
  powerUpType: PowerUpType,
): { readonly powerUpSlots: readonly (PowerUpSlot | null)[]; readonly wasAdded: boolean } {
  const matchingSlotIndex = powerUpSlots.findIndex((powerUpSlot) => powerUpSlot?.powerUpType === powerUpType);
  if (matchingSlotIndex >= 0) {
    return {
      powerUpSlots: powerUpSlots.map((powerUpSlot, slotIndex) =>
        slotIndex === matchingSlotIndex && powerUpSlot ? { ...powerUpSlot, quantity: powerUpSlot.quantity + 1 } : powerUpSlot,
      ),
      wasAdded: true,
    };
  }
  const emptySlotIndex = powerUpSlots.indexOf(null);
  if (emptySlotIndex < 0) {
    return { powerUpSlots, wasAdded: false };
  }
  return {
    powerUpSlots: powerUpSlots.map((powerUpSlot, slotIndex) =>
      slotIndex === emptySlotIndex ? { powerUpType, quantity: 1 } : powerUpSlot,
    ),
    wasAdded: true,
  };
}

/** One step of a ticket is done; if it was the last, the ticket is finished and pays its reward. */
export function completeTaskStep(gameState: GameState, ticketNumber: number): GameState {
  const taskTicket = gameState.taskTickets.find((openTicket) => openTicket.ticketNumber === ticketNumber);
  if (!taskTicket) {
    return gameState;
  }
  const taskDefinition = taskDefinitions[taskTicket.taskType];
  const completedStepCount = taskTicket.completedStepCount + 1;
  if (completedStepCount < taskDefinition.steps.length) {
    return {
      ...gameState,
      taskTickets: gameState.taskTickets.map((openTicket) =>
        openTicket.ticketNumber === ticketNumber ? { ...openTicket, completedStepCount } : openTicket,
      ),
    };
  }

  // Finished on time: sanity, and the power-up shown on the ticket.
  const { powerUpSlots, wasAdded } = addPowerUpToSlots(gameState.parentStatus.powerUpSlots, taskTicket.rewardPowerUp);
  const finishedState = changeParentSanity(
    {
      ...gameState,
      taskTickets: gameState.taskTickets.filter((openTicket) => openTicket.ticketNumber !== ticketNumber),
      completedTicketCount: gameState.completedTicketCount + 1,
      parentStatus: { ...gameState.parentStatus, powerUpSlots },
    },
    gameTuning.parentSanityGainedForFinishingTicket,
  );
  return addRecentHappening(
    finishedState,
    wasAdded
      ? `Done: ${taskDefinition.displayName.toLowerCase()}! Earned a power-up.`
      : `Done: ${taskDefinition.displayName.toLowerCase()}! (No room for the power-up.)`,
  );
}

/** Station names for the HUD ("→ cutting board"). */
export function getStationDisplayName(stationIdentifier: string): string {
  return getInteractiveObjectDefinition(stationIdentifier)?.displayName ?? stationIdentifier;
}
