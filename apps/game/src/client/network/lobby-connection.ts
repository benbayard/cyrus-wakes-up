import {
  encodeOutgoingMessage,
  type LobbyClientMessage,
  type LobbyServerMessage,
  lobbyServerMessageSchema,
  parseIncomingMessage,
} from "@cyrus/shared/protocol";
import { PartySocket } from "partysocket";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * Connection to the global lobby. Opened lazily when the player taps Play (or creates /
 * joins a party code) and closed once they're matched into a game room.
 */

let lobbySocket: PartySocket | null = null;
/** Messages queued while the socket is still connecting, sent on open. */
let messagesWaitingForConnection: LobbyClientMessage[] = [];

function openLobbySocketIfNeeded(): PartySocket {
  if (lobbySocket) {
    return lobbySocket;
  }
  const newLobbySocket = new PartySocket({
    host: window.location.host,
    party: "lobby-server",
    room: "global",
  });
  newLobbySocket.addEventListener("open", () => {
    for (const queuedMessage of messagesWaitingForConnection.splice(0)) {
      newLobbySocket.send(encodeOutgoingMessage(queuedMessage));
    }
  });
  newLobbySocket.addEventListener("message", (messageEvent) => {
    const parseResult = parseIncomingMessage(lobbyServerMessageSchema, messageEvent.data);
    if (!parseResult.wasParsedSuccessfully) {
      console.warn("Ignoring a lobby message we don't understand", parseResult.problemDescription);
      return;
    }
    handleLobbyServerMessage(parseResult.message);
  });
  lobbySocket = newLobbySocket;
  return newLobbySocket;
}

export function sendLobbyMessage(message: LobbyClientMessage): void {
  const socket = openLobbySocketIfNeeded();
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(encodeOutgoingMessage(message));
  } else {
    messagesWaitingForConnection.push(message);
  }
}

export function closeLobbyConnection(): void {
  lobbySocket?.close();
  lobbySocket = null;
  messagesWaitingForConnection = [];
}

function handleLobbyServerMessage(message: LobbyServerMessage): void {
  const store = useGameClientStore.getState();
  switch (message.type) {
    case "queuedForMatch":
      store.showScreen({ screenName: "waitingForMatch", playersWaitingCount: message.playersWaitingCount });
      return;
    case "privateGameCreated":
      store.showScreen({ screenName: "hostingPrivateGame", privateGameCode: message.privateGameCode });
      return;
    case "matchFound":
      closeLobbyConnection();
      store.showScreen({
        screenName: "inGame",
        gameRoomIdentifier: message.gameRoomIdentifier,
        myRole: message.assignedRole,
        opponentNickname: message.opponentNickname,
        reconnectToken: message.reconnectToken,
      });
      return;
    case "lobbyError":
      store.showError(message.humanReadableMessage);
      return;
  }
}
