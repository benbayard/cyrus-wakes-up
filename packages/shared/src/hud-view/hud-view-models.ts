import { getInteractiveObjectDefinition } from "../apartment/index.ts";
import {
  type AvailableInteraction,
  type CyrusAbility,
  type GameState,
  gameTuning,
  getClockBannerForGameState,
  getCyrusAbilityStatuses,
  getNextStepOfTicket,
  getParentMoraleSpeedBand,
  getPowerUpSlotStatuses,
  getRemainingInGameMinutes,
  getRemainingTidyUpRushSeconds,
  getStationDisplayName,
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

export interface MoraleView {
  readonly moralePercent: number;
  readonly moodLabel: string;
}

export function describeMorale(gameState: GameState): MoraleView {
  return {
    moralePercent: Math.max(0, Math.min(100, gameState.parentMorale)),
    moodLabel: getParentMoraleSpeedBand(gameState.parentMorale).moodLabel,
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

  if (cyrusStatus.mouthedObjectIdentifier && cyrusStatus.uhOhMillisecondsRemaining !== null) {
    const mouthedObjectName = getInteractiveObjectDefinition(cyrusStatus.mouthedObjectIdentifier)?.displayName ?? "something";
    const countdownText = `${(cyrusStatus.uhOhMillisecondsRemaining / 1000).toFixed(1)}s`;
    alerts.push(
      isParent
        ? {
            alertKey: "uh-oh",
            icon: "alert",
            title: `Uh-oh! ${capitalise(mouthedObjectName)}`,
            detail: "Fish it out of his mouth",
            tone: "urgent",
            countdownText,
            testIdentifier: "uh-oh-alert",
          }
        : {
            alertKey: "uh-oh",
            icon: "crayon",
            title: `Mmm, ${mouthedObjectName}`,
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
  if (cyrusStatus.isCrying) {
    alerts.push(
      isParent
        ? {
            alertKey: "crying",
            icon: "tear",
            title: "Crying",
            detail: "Stand next to him and hold",
            tone: "urgent",
            testIdentifier: "crying-alert",
          }
        : {
            alertKey: "crying",
            icon: "tear",
            title: "WAAAH!",
            detail: "Draining their morale",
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
          title: "Stinky diaper",
          detail: "Carry him to the changing table",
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
  /** Hold-to-fill actions show a small "Hold" tag so players know not to just tap. */
  readonly isHoldAction: boolean;
}

const actionIcons: Readonly<Record<AvailableInteraction["action"], HudIconName>> = {
  openObject: "door",
  closeObject: "door",
  pullObjectDown: "alert",
  cleanUpObject: "broom",
  putObjectInMouth: "crayon",
  climbOnto: "climb",
  putClutterAway: "broom",
  fishObjectOutOfMouth: "hands",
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
  putClutterAway: "Put away",
  fishObjectOutOfMouth: "Fish it out!",
  pickUpCyrus: "Pick up",
  rescueCyrusOffFurniture: "Rescue!",
  putCyrusDown: "Put down",
  sootheCyrus: "Soothe",
  changeDiaper: "Change",
};

/** Safety first: these turn the big button coral, because a boo-boo is seconds away. */
const emergencyActions: ReadonlySet<AvailableInteraction["action"]> = new Set([
  "fishObjectOutOfMouth",
  "rescueCyrusOffFurniture",
]);

export function describeActionButton(interaction: AvailableInteraction | null, gameState: GameState): ActionButtonView {
  if (!interaction) {
    return { icon: "hands", label: "Nothing in reach", state: "idle", isHoldAction: false };
  }
  const isHoldAction = interaction.holdDurationInMilliseconds !== null && interaction.holdDurationInMilliseconds > 0;
  let icon = actionIcons[interaction.action];
  // Strip the rules' "Hold: " prefix: the Hold tag says it instead.
  let label = actionLabels[interaction.action] ?? interaction.buttonLabel.replace(/^Hold: /, "");
  if (interaction.action === "doTaskStep") {
    const ticketAtThisStation = gameState.taskTickets.find(
      (ticket) => getNextStepOfTicket(ticket)?.stationIdentifier === interaction.targetIdentifier,
    );
    if (ticketAtThisStation) {
      icon = taskIcons[ticketAtThisStation.taskType];
    }
  }
  if (interaction.action === "escapeContainment") {
    const containmentKind = gameState.cyrusStatus.containment?.containmentKind;
    icon = containmentKind === "squeakyToy" ? "duck" : containmentKind === "playpen" ? "playpen" : "chair";
    label = containmentKind === "squeakyToy" ? "Squeak!" : "Throw peas";
  }
  return { icon, label, state: emergencyActions.has(interaction.action) ? "emergency" : "ready", isHoldAction };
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
    return {
      ...shared,
      label: shortenReason(abilityStatus.reasonUnavailable ?? abilityStatus.buttonLabel),
      state: "disabled",
      cooldownFractionRemaining: 0,
    };
  });
}

/** Morale at or below this makes a held coffee glow. */
const coffeeHighlightMoraleThreshold = 35;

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
      return {
        ...shared,
        icon: presentation.icon,
        label: shortenReason(slotStatus.hint),
        state: "disabled",
        quantity: slotStatus.quantity,
      };
    }
    const isTheRightMoment =
      (slotStatus.powerUpType === "pacifier" && cyrusStatus.isCrying) ||
      (slotStatus.powerUpType === "fancyCoffee" && gameStateFromThisPhone.parentMorale <= coffeeHighlightMoraleThreshold) ||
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
  parentMoraleRanOut: { parent: "You ran out of steam.", cyrus: "The parent is face-down on the couch." },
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
      { statKey: "morale", value: `${Math.round(Math.max(0, gameState.parentMorale))}%`, caption: "Morale left" },
    ],
  };
}
