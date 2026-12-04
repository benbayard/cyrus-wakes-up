import { z } from "zod";
import {
  cyrusAbilitySchema,
  floorPositionSchema,
  gameStateSchema,
  interactionActionSchema,
  playerNicknameSchema,
  playerRoleSchema,
} from "./shared-schemas.ts";

/**
 * Messages between a phone and the game room it was matched into.
 *
 * Phones send *intents* ("here's where I am", "I want to do X"); the room decides what
 * actually happens and sends back *events* and snapshots. Movement is the one thing a
 * phone simulates itself, for responsiveness, and the room sanity-checks it.
 */

export const gameRoomClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("joinGameRoom"),
    reconnectToken: z.string().min(16),
  }),
  z.object({
    type: z.literal("reportOwnPosition"),
    position: floorPositionSchema,
    headingInRadians: z.number().finite(),
  }),
  z.object({
    /** "I pressed the context button": the room checks it's really available before applying it. */
    type: z.literal("requestInteraction"),
    action: interactionActionSchema,
    targetIdentifier: z.string().nullable(),
  }),
  z.object({
    /** Started holding the button on a hold-to-fill action (soothe, change a diaper, tasks). */
    type: z.literal("startHoldingInteraction"),
    action: interactionActionSchema,
    targetIdentifier: z.string().nullable(),
  }),
  z.object({
    /** Let go of the button; an unfinished hold loses its progress. */
    type: z.literal("stopHoldingInteraction"),
  }),
  z.object({
    /** The parent pressed a power-up key (1, 2, 3 → slot 0, 1, 2). */
    type: z.literal("usePowerUp"),
    slotIndex: z.number().int().min(0).max(2),
  }),
  z.object({
    /** Cyrus pressed an ability button (Space, 1, 2, 3). */
    type: z.literal("activateCyrusAbility"),
    ability: cyrusAbilitySchema,
  }),
  z.object({
    /** Done with the role intro card (or this phone has seen it before); the round starts when both are ready. */
    type: z.literal("readyForRound"),
  }),
  z.object({
    /** Chose "Leave game" in the in-game menu: the round ends now, as a loss for whoever left. */
    type: z.literal("leaveGame"),
  }),
  z.object({
    /** Tapped Rematch on the result card; the next round starts when both players have. */
    type: z.literal("requestRematch"),
  }),
  z.object({
    type: z.literal("pingServer"),
    clientSentAtMilliseconds: z.number(),
  }),
]);
export type GameRoomClientMessage = z.infer<typeof gameRoomClientMessageSchema>;

export const playerInRoomSchema = z.object({
  role: playerRoleSchema,
  nickname: playerNicknameSchema,
  isConnected: z.boolean(),
  position: floorPositionSchema,
  headingInRadians: z.number(),
});
export type PlayerInRoom = z.infer<typeof playerInRoomSchema>;

export const gameRoomErrorCodeSchema = z.enum(["invalidMessage", "unknownReconnectToken", "notJoinedYet"]);

export const gameRoomServerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("joinedGameRoom"),
    yourRole: playerRoleSchema,
  }),
  z.object({
    /** Both players tapped Rematch: a fresh round starts with roles swapped. */
    type: z.literal("rematchStarting"),
    yourRole: playerRoleSchema,
  }),
  z.object({
    /** Sent ~10 times per second: the referee's view of the round plus both players. */
    type: z.literal("gameRoomSnapshot"),
    gameState: gameStateSchema,
    playersInRoom: z.array(playerInRoomSchema),
    /** True while the round is paused waiting for a dropped phone to come back. */
    isPausedForReconnect: z.boolean(),
    /** Roles that have tapped Rematch on the result card. */
    rolesWantingRematch: z.array(playerRoleSchema),
    /** While both phones are on the role intro card: who's ready, and how long until it starts anyway. */
    roleIntroduction: z
      .object({
        rolesReady: z.array(playerRoleSchema),
        millisecondsUntilAutomaticStart: z.number().nonnegative(),
      })
      .nullable(),
  }),
  z.object({
    /** Relayed movement of the *other* player, between snapshots, for smooth motion. */
    type: z.literal("playerMoved"),
    role: playerRoleSchema,
    position: floorPositionSchema,
    headingInRadians: z.number(),
  }),
  z.object({
    /** The room rejected or clamped your reported position; snap to this one. */
    type: z.literal("ownPositionCorrected"),
    position: floorPositionSchema,
  }),
  z.object({
    type: z.literal("pongFromServer"),
    clientSentAtMilliseconds: z.number(),
  }),
  z.object({
    type: z.literal("gameRoomError"),
    errorCode: gameRoomErrorCodeSchema,
    humanReadableMessage: z.string(),
  }),
]);
export type GameRoomServerMessage = z.infer<typeof gameRoomServerMessageSchema>;
