import { z } from "zod";
import { playerNicknameSchema, playerRoleSchema, rolePreferenceSchema } from "./shared-schemas.ts";

/**
 * Messages between a phone and the single global lobby (matchmaking + party codes).
 * Each union is discriminated on `type`, so a `switch (message.type)` narrows the
 * payload and TypeScript complains if a new message type is left unhandled.
 */

/** Four letters, skipping look-alikes (I, O) so codes are easy to read across a room. */
export const privateGameCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z]{4}$/, "Party codes are 4 letters");

export const lobbyClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("joinMatchmakingQueue"),
    nickname: playerNicknameSchema,
    rolePreference: rolePreferenceSchema,
  }),
  z.object({ type: z.literal("leaveMatchmakingQueue") }),
  z.object({
    type: z.literal("createPrivateGame"),
    nickname: playerNicknameSchema,
    rolePreference: rolePreferenceSchema,
  }),
  z.object({
    type: z.literal("joinPrivateGame"),
    nickname: playerNicknameSchema,
    privateGameCode: privateGameCodeSchema,
  }),
]);
export type LobbyClientMessage = z.infer<typeof lobbyClientMessageSchema>;

export const lobbyErrorCodeSchema = z.enum(["invalidMessage", "privateGameNotFound", "alreadyWaiting"]);

export const lobbyServerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("queuedForMatch"),
    playersWaitingCount: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("privateGameCreated"),
    privateGameCode: privateGameCodeSchema,
  }),
  z.object({
    type: z.literal("matchFound"),
    gameRoomIdentifier: z.string().min(1),
    assignedRole: playerRoleSchema,
    opponentNickname: playerNicknameSchema,
    /** Secret that proves to the game room which player this phone is, also used to rejoin after a drop. */
    reconnectToken: z.string().min(16),
  }),
  z.object({
    type: z.literal("lobbyError"),
    errorCode: lobbyErrorCodeSchema,
    humanReadableMessage: z.string(),
  }),
]);
export type LobbyServerMessage = z.infer<typeof lobbyServerMessageSchema>;
