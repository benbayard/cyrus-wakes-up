import {
  type FloorPosition,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  getLooseItemHomeDefinition,
} from "../apartment/index.ts";
import {
  type AvailableInteraction,
  type CyrusAbility,
  findMessOnTheFloor,
  type GameState,
  gameTuning,
  getClockBannerForGameState,
  getCyrusAbilityStatuses,
  getLooseItemDisplayName,
  getNextStepOfTicket,
  getParentSanitySpeedBand,
  getPowerUpSlotStatuses,
  getRemainingInGameMinutes,
  getRemainingTidyUpRushSeconds,
  getStationDisplayName,
  isCyrusTryingToEatSomething,
  type PlayerRole,
  type PowerUpType,
  type RecentHappening,
  type TaskType,
  taskDefinitions,
} from "../game-rules/index.ts";
import type { HudIconName } from "./icon-names.ts";

/*
 * HUD view models: turn the game state into exactly what each HUD component shows (icons,
 * short labels, tones, meter fractions). Pure functions, so wording and icon choices are
 * unit-tested like the rules, and the client's screens only lay components out.
 */

// ---------------------------------------------------------------- shared vocabulary

const taskIcons: Readonly<Record<TaskType, HudIconName>> = {
  loadDishwasher: "plate",
  chopVegetables: "carrot",
  makeBottle: "bottle",
  takeOutTrash: "trash",
  answerWorkCall: "phone",
};

export const powerUpPresentation: Readonly<Record<PowerUpType, { readonly icon: HudIconName; readonly shortName: string }>> = {
  cabinetLock: { icon: "lock", shortName: "Lock" },
  drawerLatch: { icon: "lock", shortName: "Latch" },
  pacifier: { icon: "pacifier", shortName: "Pacifier" },
  babyGate: { icon: "door", shortName: "Gate" },
  playpen: { icon: "playpen", shortName: "Playpen" },
  highChair: { icon: "chair", shortName: "Chair" },
  squeakyToy: { icon: "duck", shortName: "Squeaky" },
  fancyCoffee: { icon: "coffee", shortName: "Coffee" },
};

const cyrusAbilityIcons: Readonly<Record<CyrusAbility, HudIconName>> = {
  cry: "tear",
  soilDiaper: "stink",
  gremlinMode: "bolt",
  wriggle: "wriggle",
};

/** The longest label that fits inside a 62px ability button (two short lines). */
export const maximumShortReasonLength = 12;

/**
 * The rules explain why something can't be used in a sentence ("Pick Cyrus up first"). A 62px
 * button has room for about a dozen characters, so each known reason has a short form.
 */
const shortReasons: Readonly<Record<string, string>> = {
  "Find a cabinet": "Need cabinet",
  "Find a drawer": "Need drawer",
  "Get closer to Cyrus": "Get closer",
  "Pick Cyrus up first": "Hold him",
  "He's busy": "He's busy",
  "Coming soon": "Soon",
  "Not yet": "Not yet",
  "Still napping": "Napping",
  "Already crying": "Crying",
  "Already stinky": "Stinky",
  "All out": "All out",
  "Being held": "Held",
  Stuck: "Stuck",
  "Already a gremlin": "Gremlin!",
  "Nothing to escape": "Not stuck",
  Recharging: "Recharging",
};

export function shortenReason(reason: string): string {
  const knownShortForm = shortReasons[reason];
  if (knownShortForm) {
    return knownShortForm;
  }
  return reason.length <= maximumShortReasonLength ? reason : `${reason.slice(0, maximumShortReasonLength - 1)}…`;
}

// ---------------------------------------------------------------- top bar

export interface SanityView {
  readonly sanityPercent: number;
  readonly moodLabel: string;
}

export function describeSanity(gameState: GameState): SanityView {
  return {
    sanityPercent: Math.max(0, Math.min(100, gameState.parentSanity)),
    moodLabel: getParentSanitySpeedBand(gameState.parentSanity).moodLabel,
  };
}

export interface NapClockView {
  readonly timeText: string;
  readonly caption: string;
  /** How far through the awake part of the round we are, 0–1 (the thin gold line). */
  readonly dayProgressFraction: number;
}

export function describeNapClock(gameState: GameState): NapClockView | null {
  if (gameState.phase === "tidyUpRush") {
    return { timeText: "2:00", caption: "until nap", dayProgressFraction: 0 };
  }
  if (gameState.phase !== "cyrusAwake") {
    return null;
  }
  const remainingInGameMinutes = getRemainingInGameMinutes(gameState);
  const remainingWholeMinutes = Math.ceil(remainingInGameMinutes);
  return {
    timeText: `${Math.floor(remainingWholeMinutes / 60)}:${String(remainingWholeMinutes % 60).padStart(2, "0")}`,
    caption: "until nap",
    dayProgressFraction: 1 - remainingInGameMinutes / gameTuning.awakeRoundDurationInInGameMinutes,
  };
}

export interface CenterBannerView {
  readonly headline: string;
  readonly chipIcon: HudIconName;
  readonly chipText: string;
  readonly chipTimerText?: string;
}

/** The big centre message: the tidy-up rush, Cyrus waking, and the Majora's Mask-style hour cards. */
export function describeCenterBanner(gameState: GameState, viewerRole: PlayerRole): CenterBannerView | null {
  if (gameState.phase === "tidyUpRush") {
    const secondsLeft = getRemainingTidyUpRushSeconds(gameState);
    return viewerRole === "parent"
      ? {
          headline: "Cyrus is napping",
          chipIcon: "broom",
          chipText: "Tidy up before he wakes",
          chipTimerText: `0:${String(secondsLeft).padStart(2, "0")}`,
        }
      : {
          headline: "You're napping",
          chipIcon: "moon",
          chipText: "Waking up in",
          chipTimerText: `0:${String(secondsLeft).padStart(2, "0")}`,
        };
  }
  const clockBanner = getClockBannerForGameState(gameState);
  if (!clockBanner) {
    return null;
  }
  // "— 1 Hour Remains —" → "1 hour".
  const timeLeft = clockBanner.subtitle
    .replace(/—/g, "")
    .replace(/Remains?/, "")
    .trim()
    .toLowerCase();
  if (clockBanner.headline) {
    return {
      headline: viewerRole === "parent" ? "Cyrus is awake!" : "You're awake!",
      chipIcon: "moon",
      chipText: `${timeLeft} until nap`,
    };
  }
  return { headline: `${capitalise(timeLeft)} left`, chipIcon: "moon", chipText: "until nap time" };
}

// ---------------------------------------------------------------- alerts

export type AlertTone = "urgent" | "warning" | "info" | "cyrus";

export interface AlertView {
  readonly alertKey: string;
  readonly icon: HudIconName;
  readonly title: string;
  readonly detail: string;
  readonly tone: AlertTone;
  readonly meterFraction?: number;
  readonly countdownText?: string;
  readonly testIdentifier: string;
}

/**
 * The left column: everything about Cyrus that needs attention, most urgent first, worded for
 * whoever is looking (the parent gets instructions; Cyrus gets encouragement).
 */
export function describeAlerts(gameState: GameState, viewerRole: PlayerRole): AlertView[] {
  if (gameState.phase !== "cyrusAwake") {
    return [];
  }
  const cyrusStatus = gameState.cyrusStatus;
  const isParent = viewerRole === "parent";
  const alerts: AlertView[] = [];

  if (cyrusStatus.itemInCyrusHands && isCyrusTryingToEatSomething(cyrusStatus.itemInCyrusHands)) {
    const { looseItemIdentifier, stage, millisecondsLeftInStage } = cyrusStatus.itemInCyrusHands;
    const itemName = getLooseItemDisplayName(looseItemIdentifier);
    const isChewing = stage === "chewing";
    // While he's grabbing, the countdown is the grab plus the whole chew: that's the parent's real deadline.
    const millisecondsUntilSwallowed = isChewing
      ? millisecondsLeftInStage
      : millisecondsLeftInStage + gameTuning.uhOhTimerDurationInMilliseconds;
    const countdownText = `${(millisecondsUntilSwallowed / 1000).toFixed(1)}s`;
    alerts.push(
      isParent
        ? {
            alertKey: "uh-oh",
            icon: "alert",
            title: isChewing ? `Uh-oh! ${capitalise(itemName)}` : `Grabbing the ${itemName}`,
            detail: isChewing ? "Take it out of his mouth!" : "Get to him and take it",
            tone: isChewing ? "urgent" : "warning",
            countdownText,
            testIdentifier: "uh-oh-alert",
          }
        : {
            alertKey: "uh-oh",
            icon: "crayon",
            title: isChewing ? `Mmm, ${itemName}` : `Grabbing the ${itemName}…`,
            detail: "Keep it until the timer runs out",
            tone: "cyrus",
            countdownText,
            testIdentifier: "uh-oh-alert",
          },
    );
  }
  if (cyrusStatus.climbingObjectIdentifier) {
    const climbedObjectName = getInteractiveObjectDefinition(cyrusStatus.climbingObjectIdentifier)?.displayName ?? "furniture";
    alerts.push(
      isParent
        ? {
            alertKey: "climbing",
            icon: "climb",
            title: `Climbing the ${climbedObjectName}`,
            detail: "Grab him before he falls",
            tone: "warning",
            meterFraction: cyrusStatus.wobbleMeterFraction,
            testIdentifier: "wobble-alert",
          }
        : {
            alertKey: "climbing",
            icon: "climb",
            title: "Wobble…",
            detail: `Up on the ${climbedObjectName}`,
            tone: "cyrus",
            meterFraction: cyrusStatus.wobbleMeterFraction,
            testIdentifier: "wobble-alert",
          },
    );
  }
  if (cyrusStatus.slippingOnMess) {
    const messName = findMessOnTheFloor(gameState, cyrusStatus.slippingOnMess.messKey)?.displayName ?? "mess";
    alerts.push(
      isParent
        ? {
            alertKey: "slipping",
            icon: "alert",
            title: `Slipping on the ${messName}`,
            detail: "Grab him or clear the mess",
            tone: "warning",
            meterFraction: cyrusStatus.slippingOnMess.slipMeterFraction,
            testIdentifier: "slip-alert",
          }
        : {
            alertKey: "slipping",
            icon: "alert",
            title: "Wheee!",
            detail: `Sliding in the ${messName}`,
            tone: "cyrus",
            meterFraction: cyrusStatus.slippingOnMess.slipMeterFraction,
            testIdentifier: "slip-alert",
          },
    );
  }
  if (cyrusStatus.isCrying) {
    alerts.push(
      isParent
        ? {
            alertKey: "crying",
            icon: "tear",
            title: "Cyrus is crying!",
            detail: "Go to him and soothe him",
            tone: "urgent",
            testIdentifier: "crying-alert",
          }
        : {
            alertKey: "crying",
            icon: "tear",
            title: "WAAAH!",
            detail: "Draining their sanity",
            tone: "cyrus",
            testIdentifier: "crying-alert",
          },
    );
  }
  if (cyrusStatus.hasDirtyDiaper) {
    const meterFraction = cyrusStatus.hasDirtyDiaperAlreadyCausedBooBoo
      ? undefined
      : Math.min(1, cyrusStatus.dirtyDiaperMillisecondsElapsed / gameTuning.dirtyDiaperMillisecondsBeforeBooBoo);
    const diaperAlert: AlertView = isParent
      ? {
          alertKey: "diaper",
          icon: "stink",
          title: "Cyrus needs a change!",
          // The two steps, one at a time: get him first, then the table.
          detail: cyrusStatus.isBeingCarried ? "Take him to the changing table" : "Go pick him up",
          tone: "warning",
          testIdentifier: "diaper-alert",
        }
      : {
          alertKey: "diaper",
          icon: "stink",
          title: "Heh heh…",
          detail: "Stinky until they change you",
          tone: "cyrus",
          testIdentifier: "diaper-alert",
        };
    alerts.push(meterFraction === undefined ? diaperAlert : { ...diaperAlert, meterFraction });
  }
  if (cyrusStatus.gremlinRoarMillisecondsRemaining > 0 || cyrusStatus.gremlinSpeedBurstMillisecondsRemaining > 0) {
    const isRoaring = cyrusStatus.gremlinRoarMillisecondsRemaining > 0;
    alerts.push({
      alertKey: "gremlin",
      icon: "bolt",
      title: isRoaring ? "ROOOAAAR!" : "Gremlin mode",
      detail: isParent ? "He's twice as fast for a bit" : "Double speed, go go go",
      tone: isParent ? "urgent" : "cyrus",
      testIdentifier: "gremlin-alert",
    });
  }
  if (cyrusStatus.containment) {
    const containment = cyrusStatus.containment;
    const containmentPresentation = {
      squeakyToy: {
        icon: "duck",
        parentTitle: "Busy with the squeaky toy",
        cyrusTitle: "Squeaky toy",
        cyrusDetail: "Squeak to get bored of it",
      },
      highChair: {
        icon: "chair",
        parentTitle: "In the high chair",
        cyrusTitle: "High chair",
        cyrusDetail: "Throw peas to get out",
      },
      playpen: { icon: "playpen", parentTitle: "In the playpen", cyrusTitle: "Playpen", cyrusDetail: "Wriggle out" },
    } as const satisfies Record<
      string,
      { readonly icon: HudIconName; readonly parentTitle: string; readonly cyrusTitle: string; readonly cyrusDetail: string }
    >;
    const presentation = containmentPresentation[containment.containmentKind];
    const pressesNeeded = {
      squeakyToy: gameTuning.squeakyToyEscapePresses,
      highChair: gameTuning.highChairEscapePresses,
      playpen: gameTuning.playpenEscapePresses,
    }[containment.containmentKind];
    alerts.push({
      alertKey: "containment",
      icon: presentation.icon,
      title: isParent ? presentation.parentTitle : presentation.cyrusTitle,
      detail: isParent ? "Quick, get something done" : presentation.cyrusDetail,
      tone: isParent ? "info" : "cyrus",
      meterFraction: 1 - containment.escapePressesRemaining / pressesNeeded,
      countdownText: `${Math.ceil(containment.millisecondsRemaining / 1000)}s`,
      testIdentifier: "containment-alert",
    });
  }
  const carryMillisecondsRemaining = gameState.parentStatus.carryMillisecondsRemaining;
  if (cyrusStatus.isBeingCarried && carryMillisecondsRemaining !== null) {
    alerts.push({
      alertKey: "carrying",
      icon: "timer",
      title: isParent ? "Arms getting tired" : "Up, up, up!",
      detail: isParent ? "Put him down somewhere safe" : "Wriggle when they put you down",
      tone: "info",
      meterFraction: carryMillisecondsRemaining / gameTuning.parentMaximumCarryDurationInMilliseconds,
      testIdentifier: "carry-alert",
    });
  }
  return alerts;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------------------------------------------------------------- chore tickets

export interface TicketView {
  readonly ticketNumber: number;
  readonly icon: HudIconName;
  readonly taskName: string;
  readonly nextStationName: string;
  readonly stepProgressText: string;
  readonly timeFractionRemaining: number;
  readonly rewardIcon: HudIconName;
  readonly rewardName: string;
  readonly isRunningOut: boolean;
  /** Stopped for a moment because Cyrus needs the parent first (crying, a dirty diaper). */
  readonly isPaused: boolean;
  /** The stakes, shown on every ticket so it's obvious chores are what keeps the parent sane: "+10" and "−10". */
  readonly sanityGainText: string;
  readonly sanityLossText: string;
}

/** Below this fraction of its time left, a ticket turns coral and nudges. */
export const ticketRunningOutFraction = 0.25;

export function describeTickets(gameState: GameState): TicketView[] {
  return gameState.taskTickets.map((ticket) => {
    const taskDefinition = taskDefinitions[ticket.taskType];
    const nextStep = getNextStepOfTicket(ticket);
    const timeFractionRemaining = ticket.millisecondsRemaining / taskDefinition.ticketDurationInMilliseconds;
    return {
      ticketNumber: ticket.ticketNumber,
      icon: taskIcons[ticket.taskType],
      taskName: taskDefinition.displayName,
      nextStationName: nextStep ? capitalise(getStationDisplayName(nextStep.stationIdentifier)) : "Done",
      stepProgressText: `${ticket.completedStepCount}/${taskDefinition.steps.length}`,
      timeFractionRemaining,
      rewardIcon: powerUpPresentation[ticket.rewardPowerUp].icon,
      rewardName: `a ${powerUpDisplayNameFor(ticket.rewardPowerUp)}`,
      isRunningOut: timeFractionRemaining < ticketRunningOutFraction,
      isPaused: gameState.parentStatus.ticketTimersPausedMillisecondsRemaining > 0,
      sanityGainText: `+${gameTuning.parentSanityGainedForFinishingTicket}`,
      // A real minus sign (not a hyphen), so it reads at a glance on a small screen.
      sanityLossText: `\u2212${gameTuning.parentSanityLostForMissedTicket}`,
    };
  });
}

function powerUpDisplayNameFor(powerUpType: PowerUpType): string {
  return powerUpPresentation[powerUpType].shortName.toLowerCase();
}

// ---------------------------------------------------------------- the action arc

export type ActionButtonViewState = "ready" | "emergency" | "idle";

export interface ActionButtonView {
  readonly icon: HudIconName;
  readonly label: string;
  readonly state: ActionButtonViewState;
}

const actionIcons: Readonly<Record<AvailableInteraction["action"], HudIconName>> = {
  openObject: "door",
  closeObject: "door",
  openDoor: "door",
  closeDoor: "door",
  pushDoorOpen: "door",
  pullObjectDown: "alert",
  cleanUpObject: "broom",
  climbOnto: "climb",
  grabLooseItem: "crayon",
  carryOffLooseItem: "hands",
  dropLooseItemAsCyrus: "hands",
  slideInMess: "alert",
  pickUpLooseItem: "hands",
  putLooseItemAway: "broom",
  dropCarriedLooseItem: "hands",
  takeLooseItemFromCyrus: "hands",
  pickUpCyrus: "hands",
  rescueCyrusOffFurniture: "hands",
  putCyrusDown: "hands",
  sootheCyrus: "heart",
  changeDiaper: "sparkle",
  doTaskStep: "sparkle",
  escapeContainment: "sparkle",
};

/** Short labels for the big button; the rules' longer wording names the object ("Open the drawer"). */
const actionLabels: Readonly<Partial<Record<AvailableInteraction["action"], string>>> = {
  closeObject: "Close it",
  cleanUpObject: "Clean up",
  pickUpLooseItem: "Pick up",
  putLooseItemAway: "Put away",
  grabLooseItem: "Grab it!",
  carryOffLooseItem: "Take it",
  dropLooseItemAsCyrus: "Drop it",
  slideInMess: "Slide!",
  dropCarriedLooseItem: "Drop it",
  takeLooseItemFromCyrus: "Take it!",
  pickUpCyrus: "Pick up",
  rescueCyrusOffFurniture: "Rescue!",
  putCyrusDown: "Put down",
  sootheCyrus: "Soothe",
  changeDiaper: "Change",
};

/** Safety first: these turn the big button coral, because a boo-boo is seconds away. */
const emergencyActions: ReadonlySet<AvailableInteraction["action"]> = new Set([
  "takeLooseItemFromCyrus",
  "rescueCyrusOffFurniture",
]);

/**
 * The big button. Timed actions (soothing, changing, chore steps, pushing a door) start with
 * one tap and fill their progress bar by themselves; while one is going the button reads
 * "Stop", and another tap stops it.
 */
export function describeActionButton(
  interaction: AvailableInteraction | null,
  gameState: GameState,
  role: PlayerRole,
): ActionButtonView {
  const myTimedActionInProgress =
    role === "parent" ? gameState.parentStatus.heldInteraction : gameState.cyrusStatus.heldInteraction;
  if (myTimedActionInProgress) {
    return {
      icon: actionIcons[myTimedActionInProgress.action as AvailableInteraction["action"]] ?? "hands",
      label: "Stop",
      state: "ready",
    };
  }
  if (!interaction) {
    return { icon: "hands", label: "Nothing in reach", state: "idle" };
  }
  let icon = actionIcons[interaction.action];
  let label = actionLabels[interaction.action] ?? interaction.buttonLabel;
  if (interaction.action === "doTaskStep") {
    const ticketBeingWorkedOn = gameState.taskTickets.find(
      (ticket) => String(ticket.ticketNumber) === interaction.targetIdentifier,
    );
    if (ticketBeingWorkedOn) {
      icon = taskIcons[ticketBeingWorkedOn.taskType];
    }
  }
  if (interaction.action === "escapeContainment") {
    const containmentKind = gameState.cyrusStatus.containment?.containmentKind;
    icon = containmentKind === "squeakyToy" ? "duck" : containmentKind === "playpen" ? "playpen" : "chair";
    label = containmentKind === "squeakyToy" ? "Squeak!" : "Throw peas";
  }
  // Taking a toy he's carrying off isn't an emergency; taking something he's about to eat is.
  const isEmergency =
    emergencyActions.has(interaction.action) &&
    (interaction.action !== "takeLooseItemFromCyrus" || isCyrusTryingToEatSomething(gameState.cyrusStatus.itemInCyrusHands));
  if (interaction.action === "takeLooseItemFromCyrus" && !isEmergency) {
    label = "Take it";
  }
  return { icon, label, state: isEmergency ? "emergency" : "ready" };
}

export type AbilityButtonViewState = "ready" | "highlight" | "cooldown" | "disabled" | "empty";

export interface AbilityButtonView {
  readonly buttonKey: string;
  readonly icon: HudIconName;
  readonly label: string | null;
  readonly state: AbilityButtonViewState;
  readonly cooldownFractionRemaining: number;
  readonly cooldownSecondsText?: string;
  readonly quantity?: number;
  readonly testIdentifier: string;
}

function describeCooldown(millisecondsRemaining: number, totalMilliseconds: number) {
  return {
    cooldownFractionRemaining: totalMilliseconds > 0 ? Math.min(1, millisecondsRemaining / totalMilliseconds) : 0,
    cooldownSecondsText: String(Math.ceil(millisecondsRemaining / 1000)),
  };
}

/** Cyrus's arc: Cry, Diaper, Gremlin, Wriggle. Wriggle lights up when it's his way out. */
export function describeCyrusAbilityButtons(gameState: GameState): AbilityButtonView[] {
  return getCyrusAbilityStatuses(gameState).map((abilityStatus) => {
    const shared = {
      buttonKey: abilityStatus.ability,
      icon: cyrusAbilityIcons[abilityStatus.ability],
      testIdentifier: `ability-button-${abilityStatus.ability}`,
    };
    if (abilityStatus.isUsableNow) {
      return {
        ...shared,
        label: abilityStatus.buttonLabel,
        state: abilityStatus.ability === "wriggle" ? "highlight" : "ready",
        cooldownFractionRemaining: 0,
      };
    }
    if (abilityStatus.cooldownMillisecondsRemaining > 0 && abilityStatus.reasonUnavailable === "Recharging") {
      return {
        ...shared,
        label: abilityStatus.buttonLabel,
        state: "cooldown",
        ...describeCooldown(abilityStatus.cooldownMillisecondsRemaining, abilityStatus.cooldownTotalMilliseconds),
      };
    }
    // Greyed out under its own name. Buttons say what they do, never what's going on in the
    // game ("Crying", "Napping", "Not stuck"): the alerts and banners carry that.
    return {
      ...shared,
      label: abilityStatus.buttonLabel,
      state: "disabled",
      cooldownFractionRemaining: 0,
    };
  });
}

/** Sanity at or below this makes a held coffee glow. */
const coffeeHighlightSanityThreshold = 35;

/**
 * The parent's arc: Pick up (or Put down / Rescue) and the three power-up slots. Pass the game
 * state as seen from this phone (with its own up-to-the-moment position), since what's in reach
 * decides what can be used.
 */
export function describeParentArcButtons(
  gameStateFromThisPhone: GameState,
  pickUpInteraction: AvailableInteraction | null,
): AbilityButtonView[] {
  const pickUpCooldownRemaining = gameStateFromThisPhone.parentStatus.pickUpCooldownMillisecondsRemaining;
  let pickUpButton: AbilityButtonView;
  if (pickUpInteraction) {
    pickUpButton = {
      buttonKey: "pick-up",
      icon: "hands",
      label: actionLabels[pickUpInteraction.action] ?? pickUpInteraction.buttonLabel,
      // Rescue is the emergency use of this button; make it impossible to miss.
      state: emergencyActions.has(pickUpInteraction.action) ? "highlight" : "ready",
      cooldownFractionRemaining: 0,
      testIdentifier: "pick-up-button",
    };
  } else if (pickUpCooldownRemaining > 0) {
    pickUpButton = {
      buttonKey: "pick-up",
      icon: "hands",
      label: "Pick up",
      state: "cooldown",
      ...describeCooldown(pickUpCooldownRemaining, gameTuning.parentPickUpCooldownInMilliseconds),
      testIdentifier: "pick-up-button",
    };
  } else {
    pickUpButton = {
      buttonKey: "pick-up",
      icon: "hands",
      label: "Pick up",
      state: "disabled",
      cooldownFractionRemaining: 0,
      testIdentifier: "pick-up-button",
    };
  }

  const cyrusStatus = gameStateFromThisPhone.cyrusStatus;
  const powerUpButtons = getPowerUpSlotStatuses(gameStateFromThisPhone).map((slotStatus): AbilityButtonView => {
    const shared = {
      buttonKey: `power-up-slot-${slotStatus.slotIndex + 1}`,
      testIdentifier: `power-up-slot-${slotStatus.slotIndex + 1}`,
      cooldownFractionRemaining: 0,
    };
    if (!slotStatus.powerUpType) {
      return { ...shared, icon: "lock", label: null, state: "empty" };
    }
    const presentation = powerUpPresentation[slotStatus.powerUpType];
    if (!slotStatus.isUsableNow) {
      // Greyed out under its own name, like Cyrus's abilities (buttons never describe the game state).
      return {
        ...shared,
        icon: presentation.icon,
        label: presentation.shortName,
        state: "disabled",
        quantity: slotStatus.quantity,
      };
    }
    const isTheRightMoment =
      (slotStatus.powerUpType === "pacifier" && cyrusStatus.isCrying) ||
      (slotStatus.powerUpType === "fancyCoffee" && gameStateFromThisPhone.parentSanity <= coffeeHighlightSanityThreshold) ||
      ((slotStatus.powerUpType === "highChair" || slotStatus.powerUpType === "playpen") && cyrusStatus.isBeingCarried) ||
      (slotStatus.powerUpType === "squeakyToy" && cyrusStatus.gremlinSpeedBurstMillisecondsRemaining > 0);
    return {
      ...shared,
      icon: presentation.icon,
      label: presentation.shortName,
      state: isTheRightMoment ? "highlight" : "ready",
      quantity: slotStatus.quantity,
    };
  });
  return [pickUpButton, ...powerUpButtons];
}

// ---------------------------------------------------------------- toasts

export interface ToastView {
  readonly toastKey: number;
  readonly icon: HudIconName;
  readonly text: string;
  readonly tone?: AlertTone;
}

/** The newest "what just happened" line, with an icon picked from what it's about. */
export function describeLatestHappening(recentHappenings: readonly RecentHappening[]): ToastView | null {
  const newestHappening = recentHappenings.at(-1);
  if (!newestHappening) {
    return null;
  }
  const text = newestHappening.description;
  const lowerCaseText = text.toLowerCase();
  const iconRules: readonly { readonly matches: RegExp; readonly icon: HudIconName; readonly tone?: AlertTone }[] = [
    { matches: /boo-boo/, icon: "bandage", tone: "urgent" },
    { matches: /missed/, icon: "timer", tone: "warning" },
    { matches: /new task|new chore/, icon: "sparkle" },
    { matches: /earned|power-up|reward/, icon: "sparkle", tone: "warning" },
    { matches: /cry|waaah|calm/, icon: "tear" },
    { matches: /diaper|smell|change/, icon: "stink" },
    { matches: /roar|gremlin/, icon: "bolt" },
    { matches: /awake|wakes/, icon: "moon" },
    { matches: /lock|latch/, icon: "lock" },
    { matches: /coffee/, icon: "coffee" },
  ];
  const matchingRule = iconRules.find((iconRule) => iconRule.matches.test(lowerCaseText));
  const toastView: ToastView = { toastKey: newestHappening.happeningNumber, icon: matchingRule?.icon ?? "sparkle", text };
  return matchingRule?.tone ? { ...toastView, tone: matchingRule.tone } : toastView;
}

// ---------------------------------------------------------------- the result card

export interface RoundResultView {
  readonly hasWon: boolean;
  readonly title: string;
  readonly reason: string;
  readonly stats: readonly { readonly statKey: string; readonly value: string; readonly caption: string }[];
}

/** Why the round ended, told from each side. */
const roundEndReasonText: Readonly<
  Record<NonNullable<GameState["roundEndReason"]>, { readonly parent: string; readonly cyrus: string }>
> = {
  cyrusFellAsleepSafely: { parent: "Cyrus fell asleep safe and sound.", cyrus: "Nap time. The parent kept you safe." },
  tooManyBooBoos: { parent: "Three boo-boos. Cyrus wins this one.", cyrus: "Three boo-boos. The nap is cancelled." },
  parentSanityRanOut: { parent: "You ran out of steam.", cyrus: "The parent is face-down on the couch." },
  parentForfeitedByDisconnecting: { parent: "Your phone lost connection.", cyrus: "The parent's phone lost connection." },
  cyrusForfeitedByDisconnecting: { parent: "Cyrus's phone lost connection.", cyrus: "Your phone lost connection." },
  parentLeftTheGame: { parent: "You left the game.", cyrus: "The parent left the game." },
  cyrusLeftTheGame: { parent: "Cyrus left the game.", cyrus: "You left the game." },
};

export function describeRoundResult(gameState: GameState, viewerRole: PlayerRole): RoundResultView | null {
  if (gameState.phase !== "finished" || !gameState.roundEndReason) {
    return null;
  }
  const hasWon = gameState.winningRole === viewerRole;
  return {
    hasWon,
    title: hasWon ? "You win!" : "So close",
    reason: roundEndReasonText[gameState.roundEndReason][viewerRole],
    stats: [
      { statKey: "boo-boos", value: `${gameState.booBooCount}/${gameTuning.booBooCountThatEndsTheRound}`, caption: "Boo-boos" },
      { statKey: "chores", value: String(gameState.completedTicketCount), caption: "Chores done" },
      { statKey: "sanity", value: `${Math.round(Math.max(0, gameState.parentSanity))}%`, caption: "Sanity left" },
    ],
  };
}

// ---------------------------------------------------------------- progress over a character's head

export interface ProgressOverCharacterView {
  readonly label: string;
  /** Progress at the moment of this snapshot (the client creeps it forward between snapshots). */
  readonly fractionAtSnapshot: number;
  /** True for holds, which fill at real time between snapshots; false for press-counting escapes. */
  readonly fillsOverTime: boolean;
  readonly millisecondsRequired: number;
  /** Danger bars (Cyrus wobbling or chewing something) are coral and pulse, so the parent spots them across the room. */
  readonly isDanger: boolean;
}

const taskActivityLabels: Readonly<Record<string, string>> = {
  rinsing: "Rinsing",
  loading: "Loading",
  chopping: "Chopping",
  stirring: "Stirring",
  warming: "Warming",
  tying: "Tying up",
  talking: "On a call",
  grabbing: "Grabbing",
};

/**
 * The small labelled bar over a character's head: the parent while holding a chore step,
 * soothing or changing; Cyrus while pushing a door open or escaping the high chair,
 * playpen or squeaky toy.
 */
export function describeProgressOverCharacter(gameState: GameState, characterRole: PlayerRole): ProgressOverCharacterView | null {
  if (characterRole === "parent") {
    const heldInteraction = gameState.parentStatus.heldInteraction;
    if (!heldInteraction || heldInteraction.millisecondsRequired <= 0) {
      return null;
    }
    let label = "Working";
    if (heldInteraction.action === "sootheCyrus") {
      label = "Soothing";
    } else if (heldInteraction.action === "changeDiaper") {
      label = "Changing";
    } else if (heldInteraction.action === "doTaskStep") {
      const ticketBeingWorkedOn = gameState.taskTickets.find(
        (ticket) => String(ticket.ticketNumber) === heldInteraction.targetIdentifier,
      );
      const nextStep = ticketBeingWorkedOn ? getNextStepOfTicket(ticketBeingWorkedOn) : undefined;
      label = (nextStep && taskActivityLabels[nextStep.activityAnimation]) ?? "Working";
    }
    return {
      label,
      fractionAtSnapshot: Math.min(1, heldInteraction.millisecondsHeld / heldInteraction.millisecondsRequired),
      fillsOverTime: true,
      millisecondsRequired: heldInteraction.millisecondsRequired,
      isDanger: false,
    };
  }

  // Over Cyrus: danger first (chewing, grabbing, wobbling), then escaping a container.
  const { itemInCyrusHands, climbingObjectIdentifier, wobbleMeterFraction } = gameState.cyrusStatus;
  if (itemInCyrusHands && isCyrusTryingToEatSomething(itemInCyrusHands)) {
    const stageDurationInMilliseconds =
      itemInCyrusHands.stage === "grabbing"
        ? gameTuning.cyrusGrabDurationInMilliseconds
        : gameTuning.uhOhTimerDurationInMilliseconds;
    return {
      label: itemInCyrusHands.stage === "grabbing" ? "Grabbing…" : "Chewing!",
      fractionAtSnapshot: Math.min(1, Math.max(0, 1 - itemInCyrusHands.millisecondsLeftInStage / stageDurationInMilliseconds)),
      fillsOverTime: true,
      millisecondsRequired: stageDurationInMilliseconds,
      isDanger: true,
    };
  }
  if (gameState.cyrusStatus.slippingOnMess) {
    const mess = findMessOnTheFloor(gameState, gameState.cyrusStatus.slippingOnMess.messKey);
    return {
      label: "Slipping!",
      fractionAtSnapshot: gameState.cyrusStatus.slippingOnMess.slipMeterFraction,
      fillsOverTime: true,
      millisecondsRequired: mess?.isBroken
        ? gameTuning.brokenMessSlipMeterFillDurationInMilliseconds
        : gameTuning.slipMeterFillDurationInMilliseconds,
      isDanger: true,
    };
  }
  if (climbingObjectIdentifier !== null) {
    return {
      label: "Wobbling!",
      fractionAtSnapshot: wobbleMeterFraction,
      fillsOverTime: true,
      millisecondsRequired: gameTuning.wobbleMeterFillDurationInMilliseconds,
      isDanger: true,
    };
  }
  // Pushing a heavy door open: a hold, so it fills while he keeps pushing.
  const cyrusHeldInteraction = gameState.cyrusStatus.heldInteraction;
  if (cyrusHeldInteraction && cyrusHeldInteraction.millisecondsRequired > 0) {
    return {
      label: "Pushing",
      fractionAtSnapshot: Math.min(1, cyrusHeldInteraction.millisecondsHeld / cyrusHeldInteraction.millisecondsRequired),
      fillsOverTime: true,
      millisecondsRequired: cyrusHeldInteraction.millisecondsRequired,
      isDanger: false,
    };
  }
  const containment = gameState.cyrusStatus.containment;
  if (!containment) {
    return null;
  }
  const pressesNeeded = {
    squeakyToy: gameTuning.squeakyToyEscapePresses,
    highChair: gameTuning.highChairEscapePresses,
    playpen: gameTuning.playpenEscapePresses,
  }[containment.containmentKind];
  return {
    label: "Escaping",
    fractionAtSnapshot: Math.min(1, Math.max(0, 1 - containment.escapePressesRemaining / pressesNeeded)),
    fillsOverTime: false,
    millisecondsRequired: 0,
    isDanger: false,
  };
}

// ---------------------------------------------------------------- sanity pop-ups

export interface SanityChangeView {
  /** "+10" or "−10" (with a real minus sign). */
  readonly amountText: string;
  /** Why it changed, in two or three words: "Chore done", "Chore missed", "Boo-boo". */
  readonly reasonText: string;
  readonly isGain: boolean;
}

/**
 * Steady drains (mess, crying) move sanity a fraction of a point per snapshot; anything
 * bigger than this between two snapshots is a one-off event worth a pop-up.
 */
const smallestSanityChangeWorthAPopUp = 1.5;

/**
 * A floating "+10 Chore done" / "−10 Chore missed" by the sanity bar, so players connect
 * what they did (or didn't do) with the bar moving. Null when nothing notable happened.
 */
export function describeSanityChange(previousGameState: GameState, nextGameState: GameState): SanityChangeView | null {
  const sanityChange = nextGameState.parentSanity - previousGameState.parentSanity;
  if (Math.abs(sanityChange) < smallestSanityChangeWorthAPopUp) {
    return null;
  }
  const isGain = sanityChange > 0;
  const roundedChange = Math.round(Math.abs(sanityChange));
  const newHappenings = nextGameState.recentHappenings.filter(
    (happening) => happening.happeningNumber > (previousGameState.recentHappenings.at(-1)?.happeningNumber ?? 0),
  );
  const putAwayCount = (gameState: GameState) =>
    gameState.looseItems.filter((looseItem) => looseItem.whereabouts.kind === "putAway").length;

  let reasonText = isGain ? "Feeling better" : "Ugh";
  if (nextGameState.completedTicketCount > previousGameState.completedTicketCount) {
    reasonText = "Chore done";
  } else if (newHappenings.some((happening) => happening.description.startsWith("Missed"))) {
    reasonText = "Chore missed";
  } else if (nextGameState.booBooCount > previousGameState.booBooCount) {
    reasonText = "Boo-boo";
  } else if (newHappenings.some((happening) => happening.description.startsWith("CRASH"))) {
    reasonText = "Something broke";
  } else if (putAwayCount(nextGameState) > putAwayCount(previousGameState)) {
    reasonText = "Tidied";
  } else if (previousGameState.cyrusStatus.itemInCyrusHands !== null && nextGameState.cyrusStatus.itemInCyrusHands === null) {
    reasonText = "Saved it";
  } else if (previousGameState.cyrusStatus.isCrying && !nextGameState.cyrusStatus.isCrying) {
    reasonText = "Calm again";
  } else if (previousGameState.cyrusStatus.hasDirtyDiaper && !nextGameState.cyrusStatus.hasDirtyDiaper) {
    reasonText = "Fresh diaper";
  }
  return {
    amountText: `${isGain ? "+" : "\u2212"}${roundedChange}`,
    reasonText,
    isGain,
  };
}

// ---------------------------------------------------------------- wayfinding

export type WayfindingTone = "danger" | "home" | "chore";

export interface WayfindingTargetView {
  /** Stable across snapshots, so the client can animate one marker per target. */
  readonly targetKey: string;
  /** Where to point: a spot on the floor plan, or a character (the client knows exactly where they're drawn). */
  readonly target:
    | {
        readonly kind: "floorSpot";
        readonly position: FloorPosition;
        readonly heightInMetres: number;
        /** The furniture or station there, which the scene outlines. */
        readonly objectIdentifier: string;
      }
    | { readonly kind: "character"; readonly role: PlayerRole };
  /** What to do there, in a couple of words: "Take it!", "Toy box", "Sink". */
  readonly label: string;
  readonly tone: WayfindingTone;
}

function describeObjectAsWayfindingSpot(
  objectIdentifier: string,
): Extract<WayfindingTargetView["target"], { readonly kind: "floorSpot" }> | null {
  const objectDefinition = getInteractiveObjectDefinition(objectIdentifier);
  if (!objectDefinition || !("footprint" in objectDefinition)) {
    return null;
  }
  return {
    kind: "floorSpot",
    position: objectDefinition.footprint.centre,
    heightInMetres: objectDefinition.heightInMetres,
    objectIdentifier,
  };
}

/**
 * Where the parent should go next, as markers in the room (and arrows at the screen edge
 * when they're off-screen): Cyrus when he's in danger or crying, plus what the parent is working
 * towards (the home of what they're carrying, the changing table, or else the next station
 * of every open chore). Cyrus's phone gets none: finding mischief is his game.
 */
export function describeWayfindingTargets(gameState: GameState, viewerRole: PlayerRole): WayfindingTargetView[] {
  if (viewerRole !== "parent" || (gameState.phase !== "cyrusAwake" && gameState.phase !== "tidyUpRush")) {
    return [];
  }
  const { cyrusStatus, parentStatus } = gameState;
  const targets: WayfindingTargetView[] = [];

  if (gameState.phase === "cyrusAwake" && !cyrusStatus.isBeingCarried) {
    if (isCyrusTryingToEatSomething(cyrusStatus.itemInCyrusHands)) {
      targets.push({ targetKey: "cyrus", target: { kind: "character", role: "cyrus" }, label: "Take it!", tone: "danger" });
    } else if (cyrusStatus.climbingObjectIdentifier !== null || cyrusStatus.slippingOnMess !== null) {
      targets.push({ targetKey: "cyrus", target: { kind: "character", role: "cyrus" }, label: "Rescue!", tone: "danger" });
    } else if (cyrusStatus.isCrying) {
      // Crying drains sanity every second until he's soothed: point straight at him, wherever he is.
      targets.push({ targetKey: "cyrus", target: { kind: "character", role: "cyrus" }, label: "Soothe him!", tone: "danger" });
    } else if (cyrusStatus.hasDirtyDiaper && !cyrusStatus.isBeingCarried) {
      // First step of a change: go and get him (then the changing table lights up, below).
      targets.push({ targetKey: "cyrus", target: { kind: "character", role: "cyrus" }, label: "Pick him up", tone: "danger" });
    }
  }

  if (parentStatus.carriedLooseItemIdentifier !== null) {
    const homeIdentifier = getLooseItemDefinition(parentStatus.carriedLooseItemIdentifier)?.homeIdentifier;
    const homeSpot = homeIdentifier ? describeObjectAsWayfindingSpot(homeIdentifier) : null;
    if (homeIdentifier && homeSpot) {
      targets.push({
        targetKey: `home:${homeIdentifier}`,
        target: homeSpot,
        label: capitalise(getLooseItemHomeDefinition(homeIdentifier)?.displayName ?? "Put away"),
        tone: "home",
      });
    }
    return targets;
  }

  if (cyrusStatus.isBeingCarried && cyrusStatus.hasDirtyDiaper) {
    const changingTableSpot = describeObjectAsWayfindingSpot("nurseryChangingTable");
    if (changingTableSpot) {
      targets.push({ targetKey: "changingTable", target: changingTableSpot, label: "Change him", tone: "home" });
    }
    return targets;
  }

  // Hands free: point at the next step of every open chore at once, oldest (closest to
  // running out) first. Several labels pulling different ways is the point: parenting is a lot.
  const stationsAlreadyMarked = new Set<string>();
  for (const ticket of gameState.taskTickets) {
    const nextStep = getNextStepOfTicket(ticket);
    const stationSpot = nextStep ? describeObjectAsWayfindingSpot(nextStep.stationIdentifier) : null;
    if (!nextStep || !stationSpot || stationsAlreadyMarked.has(nextStep.stationIdentifier)) {
      continue;
    }
    stationsAlreadyMarked.add(nextStep.stationIdentifier);
    targets.push({
      targetKey: `chore:${ticket.ticketNumber}:${ticket.completedStepCount}`,
      target: stationSpot,
      label: nextStep.buttonLabel,
      tone: "chore",
    });
  }
  return targets;
}

// ---------------------------------------------------------------- highlight outlines

/**
 * Something to outline in the 3D scene because a button would act on it right now: a piece
 * of furniture or a station, a loose item, or Cyrus himself. Keys are stable strings so the
 * scene can check "am I highlighted?" cheaply every frame.
 */
export type HighlightKey = `object:${string}` | `looseItem:${string}` | `character:${PlayerRole}`;

/**
 * What the player's buttons would act on, from the interactions available right now: the
 * context button's choice, plus whatever the Pick up button would grab (Cyrus). Things
 * that act on nothing in particular (putting Cyrus down, dropping what you carry, escaping
 * a high chair) outline nothing.
 */
export function describeInteractionHighlights(
  gameState: GameState,
  availableInteractions: readonly AvailableInteraction[],
): HighlightKey[] {
  const highlightKeys = new Set<HighlightKey>();
  const bestContextInteraction = availableInteractions.find((interaction) => interaction.inputSlot === "contextButton");
  const bestPickUpInteraction = availableInteractions.find((interaction) => interaction.inputSlot === "pickUpButton");

  for (const interaction of [bestContextInteraction, bestPickUpInteraction]) {
    if (!interaction) {
      continue;
    }
    const target = interaction.targetIdentifier;
    switch (interaction.action) {
      case "openObject":
      case "closeObject":
      case "openDoor":
      case "closeDoor":
      case "pushDoorOpen":
      case "pullObjectDown":
      case "cleanUpObject":
      case "climbOnto":
        if (target) {
          highlightKeys.add(`object:${target}`);
        }
        break;
      case "pickUpLooseItem":
      case "grabLooseItem":
        if (target) {
          highlightKeys.add(`looseItem:${target}`);
        }
        break;
      case "carryOffLooseItem": {
        // Off the floor: outline the item. Out of a home: outline the home (the item is inside it).
        const looseItem = target ? gameState.looseItems.find((candidate) => candidate.looseItemIdentifier === target) : undefined;
        const homeIdentifier = target ? getLooseItemDefinition(target)?.homeIdentifier : undefined;
        if (looseItem?.whereabouts.kind === "onFloor") {
          highlightKeys.add(`looseItem:${looseItem.looseItemIdentifier}`);
        } else if (homeIdentifier) {
          highlightKeys.add(`object:${homeIdentifier}`);
        }
        break;
      }
      case "slideInMess":
        // The mess key is already "looseItem:…" or "object:…", the same shape as a highlight key.
        if (target) {
          highlightKeys.add(target as HighlightKey);
        }
        break;
      case "putLooseItemAway": {
        const homeIdentifier = target ? getLooseItemDefinition(target)?.homeIdentifier : undefined;
        if (homeIdentifier) {
          highlightKeys.add(`object:${homeIdentifier}`);
        }
        break;
      }
      case "doTaskStep": {
        const ticket = gameState.taskTickets.find((taskTicket) => String(taskTicket.ticketNumber) === target);
        const nextStep = ticket ? getNextStepOfTicket(ticket) : undefined;
        if (nextStep) {
          highlightKeys.add(`object:${nextStep.stationIdentifier}`);
        }
        break;
      }
      case "changeDiaper":
        highlightKeys.add("object:nurseryChangingTable");
        break;
      case "sootheCyrus":
      case "takeLooseItemFromCyrus":
      case "pickUpCyrus":
      case "rescueCyrusOffFurniture":
        highlightKeys.add("character:cyrus");
        break;
      case "putCyrusDown":
      case "dropCarriedLooseItem":
      case "dropLooseItemAsCyrus":
      case "escapeContainment":
        break;
    }
  }
  return [...highlightKeys];
}
