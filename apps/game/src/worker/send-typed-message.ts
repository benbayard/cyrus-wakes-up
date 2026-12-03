import type { GameRoomServerMessage, LobbyServerMessage } from "@cyrus/shared/protocol";
import { encodeOutgoingMessage } from "@cyrus/shared/protocol";
import type { Connection } from "partyserver";

/**
 * The only way server code sends anything to a phone. Taking the message *type* rather
 * than a string means the compiler checks every outgoing message against the shared
 * protocol, the same schemas the client validates against when it receives them.
 */
export function sendLobbyMessageToConnection(connection: Connection, message: LobbyServerMessage): void {
  connection.send(encodeOutgoingMessage(message));
}

export function sendGameRoomMessageToConnection(connection: Connection, message: GameRoomServerMessage): void {
  connection.send(encodeOutgoingMessage(message));
}
