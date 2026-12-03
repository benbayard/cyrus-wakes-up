import { z } from "zod";
import type { GameState } from "../game-rules/game-state.ts";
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
  z.object({ objectKind: z.literal("openable"), isOpen: z.boolean() }),
  z.object({ objectKind: z.literal("tippable"), tippableStatus: z.enum(["onSurface", "onFloor", "cleanedUp"]) }),
  z.object({
    objectKind: z.literal("mouthable"),
    mouthableStatus: z.enum(["lyingAround", "inCyrusMouth", "putAwaySafely", "eaten"]),
  }),
]);

export const gameStateSchema = z.object({
  phase: z.enum(["waitingForPlayers", "tidyUpRush", "cyrusAwake", "finished"]),
  millisecondsElapsedInCurrentPhase: z.number().nonnegative(),
  parentMorale: z.number().min(0).max(100),
  booBooCount: z.number().int().nonnegative(),
  winningRole: playerRoleSchema.nullable(),
  roundEndReason: z
    .enum([
      "cyrusFellAsleepSafely",
      "tooManyBooBoos",
      "parentMoraleRanOut",
      "parentForfeitedByDisconnecting",
      "cyrusForfeitedByDisconnecting",
    ])
    .nullable(),
  randomSeed: z.number(),
  clutterItems: z
    .array(
      z.object({
        clutterItemIdentifier: z.string(),
        position: floorPositionSchema,
        isPutAway: z.boolean(),
      }),
    )
    .readonly(),
  playerPositions: z.object({ parent: floorPositionSchema, cyrus: floorPositionSchema }),
  objectStates: z.record(z.string(), interactiveObjectStateSchema),
  cyrusStatus: z.object({
    mouthedObjectIdentifier: z.string().nullable(),
    uhOhMillisecondsRemaining: z.number().nullable(),
    climbingObjectIdentifier: z.string().nullable(),
    wobbleMeterFraction: z.number().min(0).max(1),
    isBeingCarried: z.boolean(),
  }),
  parentStatus: z.object({
    carryMillisecondsRemaining: z.number().nullable(),
    pickUpCooldownMillisecondsRemaining: z.number().nonnegative(),
    isCurrentCarryAFreeRescue: z.boolean(),
  }),
  recentHappenings: z.array(z.object({ happeningNumber: z.number().int(), description: z.string() })).readonly(),
}) satisfies z.ZodType<GameState>;

export const interactionActionSchema = z.enum([
  "openObject",
  "pullObjectDown",
  "putObjectInMouth",
  "climbOnto",
  "closeObject",
  "cleanUpObject",
  "putClutterAway",
  "fishObjectOutOfMouth",
  "pickUpCyrus",
  "rescueCyrusOffFurniture",
  "putCyrusDown",
]) satisfies z.ZodType<InteractionAction>;
