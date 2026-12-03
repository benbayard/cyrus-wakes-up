import type { PlayerRole } from "@cyrus/shared/game-rules";
import {
  type LobbyClientMessage,
  lobbyClientMessageSchema,
  parseIncomingMessage,
  type RolePreference,
} from "@cyrus/shared/protocol";
import { type Connection, getServerByName, Server, type WSMessage } from "partyserver";
import type { GameRoomServer } from "./game-room-server.ts";
import { sendLobbyMessageToConnection } from "./send-typed-message.ts";

/**
 * The single global lobby (one Durable Object instance named "global").
 *
 * It does two jobs:
 *  1. Matchmaking: "Play" puts you in a queue and the first compatible pair is matched.
 *  2. Party codes: one phone creates a 4-letter code, another joins with it.
 *
 * When two players are matched it creates a fresh game room, tells the room who to
 * expect (by secret reconnect token), and sends each phone its role and token. The lobby
 * keeps everything in memory: if it restarts, waiting players simply reconnect and
 * re-queue, which partysocket does automatically.
 */

interface WaitingPlayer {
  readonly connectionIdentifier: string;
  readonly nickname: string;
  readonly rolePreference: RolePreference;
}

/** Letters without I and O, matching the party code schema in the shared protocol. */
const privateGameCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export const globalLobbyName = "global";

export class LobbyServer extends Server<CloudflareEnvironment> {
  /** Players who pressed Play, oldest first. */
  private matchmakingQueue: WaitingPlayer[] = [];
  /** Hosts waiting for a friend to type their party code, keyed by code. */
  private privateGamesWaitingForFriend = new Map<string, WaitingPlayer>();

  override onMessage(connection: Connection, rawMessage: WSMessage): Promise<void> | void {
    const parseResult = parseIncomingMessage(lobbyClientMessageSchema, rawMessage);
    if (!parseResult.wasParsedSuccessfully) {
      sendLobbyMessageToConnection(connection, {
        type: "lobbyError",
        errorCode: "invalidMessage",
        humanReadableMessage: parseResult.problemDescription,
      });
      return;
    }
    return this.handleLobbyMessage(connection, parseResult.message);
  }

  override onClose(connection: Connection): void {
    this.forgetConnection(connection.id);
  }

  private async handleLobbyMessage(connection: Connection, message: LobbyClientMessage): Promise<void> {
    switch (message.type) {
      case "joinMatchmakingQueue": {
        this.forgetConnection(connection.id);
        const newlyWaitingPlayer: WaitingPlayer = {
          connectionIdentifier: connection.id,
          nickname: message.nickname,
          rolePreference: message.rolePreference,
        };
        const compatibleWaitingPlayer = this.matchmakingQueue.find((waitingPlayer) =>
          areRolePreferencesCompatible(waitingPlayer.rolePreference, newlyWaitingPlayer.rolePreference),
        );
        if (compatibleWaitingPlayer) {
          this.matchmakingQueue = this.matchmakingQueue.filter((waitingPlayer) => waitingPlayer !== compatibleWaitingPlayer);
          await this.startMatchBetween(compatibleWaitingPlayer, newlyWaitingPlayer);
          return;
        }
        this.matchmakingQueue.push(newlyWaitingPlayer);
        sendLobbyMessageToConnection(connection, {
          type: "queuedForMatch",
          playersWaitingCount: this.matchmakingQueue.length,
        });
        return;
      }

      case "leaveMatchmakingQueue":
        this.forgetConnection(connection.id);
        return;

      case "createPrivateGame": {
        this.forgetConnection(connection.id);
        const privateGameCode = this.generateUnusedPrivateGameCode();
        this.privateGamesWaitingForFriend.set(privateGameCode, {
          connectionIdentifier: connection.id,
          nickname: message.nickname,
          rolePreference: message.rolePreference,
        });
        sendLobbyMessageToConnection(connection, { type: "privateGameCreated", privateGameCode });
        return;
      }

      case "joinPrivateGame": {
        const hostWaitingForFriend = this.privateGamesWaitingForFriend.get(message.privateGameCode);
        if (!hostWaitingForFriend || hostWaitingForFriend.connectionIdentifier === connection.id) {
          sendLobbyMessageToConnection(connection, {
            type: "lobbyError",
            errorCode: "privateGameNotFound",
            humanReadableMessage: "No game with that code. Check the letters and try again.",
          });
          return;
        }
        this.privateGamesWaitingForFriend.delete(message.privateGameCode);
        this.forgetConnection(connection.id);
        // The friend takes whichever role the host didn't ask for.
        await this.startMatchBetween(hostWaitingForFriend, {
          connectionIdentifier: connection.id,
          nickname: message.nickname,
          rolePreference: "either",
        });
        return;
      }
    }
  }

  private async startMatchBetween(firstPlayer: WaitingPlayer, secondPlayer: WaitingPlayer): Promise<void> {
    const firstPlayerRole = chooseRoleForFirstPlayer(firstPlayer.rolePreference, secondPlayer.rolePreference);
    const secondPlayerRole: PlayerRole = firstPlayerRole === "parent" ? "cyrus" : "parent";
    const gameRoomIdentifier = crypto.randomUUID();
    const firstPlayerReconnectToken = crypto.randomUUID();
    const secondPlayerReconnectToken = crypto.randomUUID();

    // Tell the room who to expect *before* telling the phones, so their join can't race ahead.
    // In pull-request previews the isolated room namespace is on ctx.exports; in production it's the env binding.
    const loopbackExports = this.ctx.exports as Partial<Record<string, unknown>> | undefined;
    const gameRoomNamespace = (loopbackExports?.GameRoomServer ??
      this.env.GameRoomServer) as unknown as DurableObjectNamespace<GameRoomServer>;
    const gameRoomStub = await getServerByName<CloudflareEnvironment, GameRoomServer>(gameRoomNamespace, gameRoomIdentifier);
    await gameRoomStub.registerMatchedPlayers([
      { reconnectToken: firstPlayerReconnectToken, role: firstPlayerRole, nickname: firstPlayer.nickname },
      { reconnectToken: secondPlayerReconnectToken, role: secondPlayerRole, nickname: secondPlayer.nickname },
    ]);

    const firstPlayerConnection = this.getConnection(firstPlayer.connectionIdentifier);
    const secondPlayerConnection = this.getConnection(secondPlayer.connectionIdentifier);
    if (firstPlayerConnection) {
      sendLobbyMessageToConnection(firstPlayerConnection, {
        type: "matchFound",
        gameRoomIdentifier,
        assignedRole: firstPlayerRole,
        opponentNickname: secondPlayer.nickname,
        reconnectToken: firstPlayerReconnectToken,
      });
    }
    if (secondPlayerConnection) {
      sendLobbyMessageToConnection(secondPlayerConnection, {
        type: "matchFound",
        gameRoomIdentifier,
        assignedRole: secondPlayerRole,
        opponentNickname: firstPlayer.nickname,
        reconnectToken: secondPlayerReconnectToken,
      });
    }
  }

  private forgetConnection(connectionIdentifier: string): void {
    this.matchmakingQueue = this.matchmakingQueue.filter(
      (waitingPlayer) => waitingPlayer.connectionIdentifier !== connectionIdentifier,
    );
    for (const [privateGameCode, hostWaitingForFriend] of this.privateGamesWaitingForFriend) {
      if (hostWaitingForFriend.connectionIdentifier === connectionIdentifier) {
        this.privateGamesWaitingForFriend.delete(privateGameCode);
      }
    }
  }

  private generateUnusedPrivateGameCode(): string {
    for (;;) {
      const randomLetterIndexes = crypto.getRandomValues(new Uint8Array(4));
      const candidateCode = Array.from(
        randomLetterIndexes,
        (randomByte) => privateGameCodeAlphabet[randomByte % privateGameCodeAlphabet.length],
      ).join("");
      if (!this.privateGamesWaitingForFriend.has(candidateCode)) {
        return candidateCode;
      }
    }
  }
}

/** Two players can be paired unless they both insist on the same role. */
export function areRolePreferencesCompatible(firstPreference: RolePreference, secondPreference: RolePreference): boolean {
  return firstPreference === "either" || secondPreference === "either" || firstPreference !== secondPreference;
}

/**
 * Gives each player what they asked for when possible. When both said "either", the
 * player who has waited longer (the first one) gets to be Cyrus, the more fun role.
 */
export function chooseRoleForFirstPlayer(firstPreference: RolePreference, secondPreference: RolePreference): PlayerRole {
  if (firstPreference !== "either") {
    return firstPreference;
  }
  if (secondPreference !== "either") {
    return secondPreference === "parent" ? "cyrus" : "parent";
  }
  return "cyrus";
}
