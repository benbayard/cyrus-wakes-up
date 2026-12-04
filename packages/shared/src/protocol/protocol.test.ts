import { describe, expect, it } from "vitest";
import { createInitialGameState } from "../game-rules/index.ts";
import {
  encodeOutgoingMessage,
  gameRoomServerMessageSchema,
  type LobbyClientMessage,
  lobbyClientMessageSchema,
  parseIncomingMessage,
} from "./index.ts";

describe("message parsing", () => {
  it("accepts a valid matchmaking request and normalises the nickname", () => {
    const parseResult = parseIncomingMessage(
      lobbyClientMessageSchema,
      JSON.stringify({ type: "joinMatchmakingQueue", nickname: "  Grandma  ", rolePreference: "either" }),
    );
    expect(parseResult).toEqual({
      wasParsedSuccessfully: true,
      message: { type: "joinMatchmakingQueue", nickname: "Grandma", rolePreference: "either" },
    });
  });

  it("uppercases party codes so typing 'abcd' works", () => {
    const parseResult = parseIncomingMessage(
      lobbyClientMessageSchema,
      JSON.stringify({ type: "joinPrivateGame", nickname: "Uncle", privateGameCode: "abcd" }),
    );
    expect(parseResult.wasParsedSuccessfully && parseResult.message).toMatchObject({ privateGameCode: "ABCD" });
  });

  it.each([
    ["not JSON", "{oops"],
    ["unknown type", JSON.stringify({ type: "launchRocket" })],
    ["bad role", JSON.stringify({ type: "joinMatchmakingQueue", nickname: "A", rolePreference: "dog" })],
    ["empty nickname", JSON.stringify({ type: "joinMatchmakingQueue", nickname: "   ", rolePreference: "parent" })],
  ])("rejects %s", (_caseName, rawMessageText) => {
    expect(parseIncomingMessage(lobbyClientMessageSchema, rawMessageText).wasParsedSuccessfully).toBe(false);
  });

  it("round-trips a full game snapshot", () => {
    const snapshotMessage = {
      type: "gameRoomSnapshot" as const,
      gameState: createInitialGameState({ randomSeed: 9 }),
      playersInRoom: [],
      isPausedForReconnect: false,
      rolesWantingRematch: [],
      roleIntroduction: { rolesReady: ["parent"], millisecondsUntilAutomaticStart: 4_200 },
    };
    const parseResult = parseIncomingMessage(gameRoomServerMessageSchema, encodeOutgoingMessage(snapshotMessage));
    expect(parseResult).toEqual({ wasParsedSuccessfully: true, message: snapshotMessage });
  });

  it("only compiles typed messages (compile-time check)", () => {
    const validMessage: LobbyClientMessage = { type: "leaveMatchmakingQueue" };
    // @ts-expect-error — a misspelled message type must not type-check.
    const invalidMessage: LobbyClientMessage = { type: "leaveMatchmakingQeue" };
    expect([validMessage, invalidMessage]).toHaveLength(2);
  });
});
