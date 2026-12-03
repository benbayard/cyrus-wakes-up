import { exports } from "cloudflare:workers";
import {
  encodeOutgoingMessage,
  type GameRoomClientMessage,
  type GameRoomServerMessage,
  gameRoomServerMessageSchema,
  type LobbyClientMessage,
  type LobbyServerMessage,
  lobbyServerMessageSchema,
  parseIncomingMessage,
} from "@cyrus/shared/protocol";
import type { z } from "zod";

/**
 * A fake phone for server tests: opens a real WebSocket to the Worker under test and
 * lets a test wait for the next message of a given type, fully typed.
 */
class TypedTestWebSocketClient<ClientMessage, ServerMessage extends { type: string }> {
  private readonly receivedMessagesNotYetConsumed: ServerMessage[] = [];
  private readonly waitersForNewMessages: (() => void)[] = [];

  constructor(
    private readonly webSocket: WebSocket,
    serverMessageSchema: z.ZodType<ServerMessage>,
  ) {
    webSocket.addEventListener("message", (messageEvent) => {
      const parseResult = parseIncomingMessage(serverMessageSchema, messageEvent.data);
      if (!parseResult.wasParsedSuccessfully) {
        throw new Error(`Server sent an invalid message: ${parseResult.problemDescription}`);
      }
      this.receivedMessagesNotYetConsumed.push(parseResult.message);
      for (const wakeWaiter of this.waitersForNewMessages.splice(0)) {
        wakeWaiter();
      }
    });
  }

  send(message: ClientMessage): void {
    this.webSocket.send(encodeOutgoingMessage(message));
  }

  /** Resolves with the first not-yet-consumed message of `messageType` (skipping others), or fails after a timeout. */
  async waitForMessage<MessageType extends ServerMessage["type"]>(
    messageType: MessageType,
    matchesExtraCondition: (message: Extract<ServerMessage, { type: MessageType }>) => boolean = () => true,
    timeoutInMilliseconds = 3_000,
  ): Promise<Extract<ServerMessage, { type: MessageType }>> {
    const giveUpAtMilliseconds = Date.now() + timeoutInMilliseconds;
    for (;;) {
      const matchingMessageIndex = this.receivedMessagesNotYetConsumed.findIndex(
        (receivedMessage) =>
          receivedMessage.type === messageType &&
          matchesExtraCondition(receivedMessage as Extract<ServerMessage, { type: MessageType }>),
      );
      if (matchingMessageIndex >= 0) {
        const [matchingMessage] = this.receivedMessagesNotYetConsumed.splice(matchingMessageIndex, 1);
        return matchingMessage as Extract<ServerMessage, { type: MessageType }>;
      }
      const millisecondsLeft = giveUpAtMilliseconds - Date.now();
      if (millisecondsLeft <= 0) {
        throw new Error(`Timed out waiting for a "${messageType}" message`);
      }
      await new Promise<void>((resolveWait) => {
        const timeoutHandle = setTimeout(resolveWait, millisecondsLeft);
        this.waitersForNewMessages.push(() => {
          clearTimeout(timeoutHandle);
          resolveWait();
        });
      });
    }
  }

  close(): void {
    this.webSocket.close();
  }
}

async function openWebSocketToWorker(pathname: string): Promise<WebSocket> {
  const upgradeResponse = await exports.default.fetch(`https://cyrus.test${pathname}`, {
    headers: { Upgrade: "websocket" },
  });
  const webSocket = upgradeResponse.webSocket;
  if (!webSocket) {
    throw new Error(
      `Expected a WebSocket upgrade for ${pathname}, got HTTP ${upgradeResponse.status}: ${await upgradeResponse.text()}`,
    );
  }
  webSocket.accept();
  return webSocket;
}

export async function connectFakePhoneToLobby() {
  return new TypedTestWebSocketClient<LobbyClientMessage, LobbyServerMessage>(
    await openWebSocketToWorker("/parties/lobby-server/global"),
    lobbyServerMessageSchema,
  );
}

export async function connectFakePhoneToGameRoom(gameRoomIdentifier: string) {
  return new TypedTestWebSocketClient<GameRoomClientMessage, GameRoomServerMessage>(
    await openWebSocketToWorker(`/parties/game-room-server/${gameRoomIdentifier}`),
    gameRoomServerMessageSchema,
  );
}
