import { z } from "zod";
import type { CyrusAbility, GameState, LooseItemWhereabouts, PowerUpType, TaskType } from "../game-rules/game-state.ts";
import type { InteractionAction } from "../game-rules/interactions.ts";

/**
 * Schemas for values that appear inside several messages. The `satisfies` checks tie
 * each schema to the TypeScript type the game rules use, so if a rule type changes and
 * the wire format doesn't (or vice versa), type-checking fails instead of the game.
 */

export const playerRoleSchema = z.enum(["parent", "cyrus"]);
export const rolePreferenceSchema = z.enum(["parent", "cyrus", "either"]);
export type RolePreference = z.infer<typeof rolePreferenceSchema>;

export const playerNicknameSchema = z.string().trim().min(1, "Pick a nickname").max(20, "Nicknames can be up to 20 characters");

export const floorPositionSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
});

export const interactiveObjectStateSchema = z.discriminatedUnion("objectKind", [
  z.object({ objectKind: z.literal("openable"), isOpen: z.boolean(), isLocked: z.boolean() }),
  z.object({ objectKind: z.literal("tippable"), tippableStatus: z.enum(["onSurface", "onFloor", "cleanedUp"]) }),
  z.object({ objectKind: z.literal("door"), isOpen: z.boolean() }),
]);

/** A hold-to-fill action in progress (either player). */
const heldInteractionSchema = z
  .object({
    action: z.string(),
    targetIdentifier: z.string().nullable(),
    millisecondsHeld: z.number().nonnegative(),
    millisecondsRequired: z.number().positive(),
  })
  .nullable();

export const looseItemWhereaboutsSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("onFloor"), position: floorPositionSchema }),
  z.object({ kind: z.literal("carriedByParent") }),
  z.object({ kind: z.literal("inCyrusHands") }),
  z.object({ kind: z.literal("putAway") }),
  z.object({ kind: z.literal("eaten") }),
]) satisfies z.ZodType<LooseItemWhereabouts>;

export const powerUpTypeSchema = z.enum([
  "cabinetLock",
  "drawerLatch",
  "pacifier",
  "babyGate",
  "playpen",
  "highChair",
  "squeakyToy",
  "fancyCoffee",
]) satisfies z.ZodType<PowerUpType>;

export const taskTypeSchema = z.enum([
  "loadDishwasher",
  "chopVegetables",
  "makeBottle",
  "takeOutTrash",
  "answerWorkCall",
]) satisfies z.ZodType<TaskType>;

export const powerUpSlotSchema = z.object({ powerUpType: powerUpTypeSchema, quantity: z.number().int().positive() });

export const cyrusAbilitySchema = z.enum(["cry", "soilDiaper", "gremlinMode", "wriggle"]) satisfies z.ZodType<CyrusAbility>;

export const gameStateSchema = z.object({
  phase: z.enum(["waitingForPlayers", "tidyUpRush", "cyrusAwake", "finished"]),
  millisecondsElapsedInCurrentPhase: z.number().nonnegative(),
  parentSanity: z.number().min(0).max(100),
  booBooCount: z.number().int().nonnegative(),
  winningRole: playerRoleSchema.nullable(),
  roundEndReason: z
    .enum([
      "cyrusFellAsleepSafely",
      "tooManyBooBoos",
      "parentSanityRanOut",
      "parentForfeitedByDisconnecting",
      "cyrusForfeitedByDisconnecting",
      "parentLeftTheGame",
      "cyrusLeftTheGame",
    ])
    .nullable(),
  randomSeed: z.number(),
  looseItems: z.array(z.object({ looseItemIdentifier: z.string(), whereabouts: looseItemWhereaboutsSchema })).readonly(),
  playerPositions: z.object({ parent: floorPositionSchema, cyrus: floorPositionSchema }),
  objectStates: z.record(z.string(), interactiveObjectStateSchema),
  cyrusStatus: z.object({
    itemInCyrusHands: z
      .object({
        looseItemIdentifier: z.string(),
        stage: z.enum(["grabbing", "chewing"]),
        millisecondsLeftInStage: z.number(),
      })
      .nullable(),
    climbingObjectIdentifier: z.string().nullable(),
    doItAgainCooldownMillisecondsByTarget: z.record(z.string(), z.number().nonnegative()),
    slippingOnMess: z.object({ messKey: z.string(), slipMeterFraction: z.number().min(0).max(1) }).nullable(),
    wobbleMeterFraction: z.number().min(0).max(1),
    isBeingCarried: z.boolean(),
    abilityCooldownMillisecondsRemaining: z.object({
      cry: z.number().nonnegative(),
      soilDiaper: z.number().nonnegative(),
      gremlinMode: z.number().nonnegative(),
    }),
    isCrying: z.boolean(),
    hasDirtyDiaper: z.boolean(),
    dirtyDiaperMillisecondsElapsed: z.number().nonnegative(),
    hasDirtyDiaperAlreadyCausedBooBoo: z.boolean(),
    soiledDiaperCount: z.number().int().nonnegative(),
    gremlinRoarMillisecondsRemaining: z.number().nonnegative(),
    gremlinSpeedBurstMillisecondsRemaining: z.number().nonnegative(),
    containment: z
      .object({
        containmentKind: z.enum(["squeakyToy", "highChair", "playpen"]),
        escapePressesRemaining: z.number().int().nonnegative(),
        millisecondsRemaining: z.number().nonnegative(),
        position: floorPositionSchema,
      })
      .nullable(),
    heldInteraction: heldInteractionSchema,
  }),
  parentStatus: z.object({
    carryMillisecondsRemaining: z.number().nullable(),
    pickUpCooldownMillisecondsRemaining: z.number().nonnegative(),
    isCurrentCarryAFreeRescue: z.boolean(),
    ticketTimersPausedMillisecondsRemaining: z.number().nonnegative(),
    heldInteraction: heldInteractionSchema,
    carriedLooseItemIdentifier: z.string().nullable(),
    powerUpSlots: z.array(powerUpSlotSchema.nullable()).readonly(),
  }),
  recentHappenings: z.array(z.object({ happeningNumber: z.number().int(), description: z.string() })).readonly(),
  taskTickets: z
    .array(
      z.object({
        ticketNumber: z.number().int().positive(),
        taskType: taskTypeSchema,
        completedStepCount: z.number().int().nonnegative(),
        millisecondsRemaining: z.number().nonnegative(),
        rewardPowerUp: powerUpTypeSchema,
      }),
    )
    .readonly(),
  nextTicketNumber: z.number().int().positive(),
  completedTicketCount: z.number().int().nonnegative(),
  millisecondsUntilNextTicket: z.number(),
  randomNumberGeneratorState: z.number().int().nonnegative(),
  goblin: z.discriminatedUnion("phase", [
    z.object({ phase: z.literal("away"), millisecondsUntilItCanCome: z.number().nonnegative() }),
    z.object({
      phase: z.literal("visiting"),
      position: floorPositionSchema,
      headingInRadians: z.number(),
      waypoints: z.array(floorPositionSchema).readonly(),
      plannedDrops: z.array(z.object({ looseItemIdentifier: z.string(), dropSpot: floorPositionSchema })).readonly(),
      isRunningAway: z.boolean(),
      pauseMillisecondsRemaining: z.number().nonnegative(),
    }),
  ]),
}) satisfies z.ZodType<GameState>;

export const interactionActionSchema = z.enum([
  "openObject",
  "pullObjectDown",
  "climbOnto",
  "grabLooseItem",
  "slideInMess",
  "pushDoorOpen",
  "closeObject",
  "cleanUpObject",
  "pickUpLooseItem",
  "putLooseItemAway",
  "dropCarriedLooseItem",
  "takeLooseItemFromCyrus",
  "pickUpCyrus",
  "rescueCyrusOffFurniture",
  "putCyrusDown",
  "openDoor",
  "closeDoor",
  "shooGoblin",
  "sootheCyrus",
  "changeDiaper",
  "doTaskStep",
  "escapeContainment",
]) satisfies z.ZodType<InteractionAction>;
