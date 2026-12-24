import { roleStartingPositions } from "@cyrus/shared/apartment";
import type { CyrusAbility, InteractionRequest, PlayerRole } from "@cyrus/shared/game-rules";
import { gameTuning } from "@cyrus/shared/game-rules";
import {
  encodeOutgoingMessage,
  type GameRoomClientMessage,
  type GameRoomServerMessage,
  gameRoomServerMessageSchema,
  parseIncomingMessage,
} from "@cyrus/shared/protocol";
import { PartySocket } from "partysocket";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";

/**
 * Connection to the game room for the current match.
 *
 * PartySocket reconnects automatically after a drop (phone locked, Wi-Fi blip); on every
 * (re)connect we re-send our reconnect token so the room knows which seat we are.
 */

interface ActiveGameRoomConnection {
  readonly socket: PartySocket;
  readonly myRole: PlayerRole;
  readonly stopTimers: () => void;
}

let activeGameRoomConnection: ActiveGameRoomConnection | null = null;

export function connectToGameRoom(options: {
  readonly gameRoomIdentifier: string;
  readonly reconnectToken: string;
  readonly myRole: PlayerRole;
}): () => void {
  disconnectFromGameRoom();

  const opponentRole: PlayerRole = options.myRole === "parent" ? "cyrus" : "parent";
  liveMovementState.localPlayerPosition = roleStartingPositions[options.myRole];
  // Both follow cameras look north. Face the players on arrival until movement sets a heading.
  liveMovementState.localPlayerHeadingInRadians = Math.PI;
  liveMovementState.remotePlayerPositionSamples = [
    { receivedAtMilliseconds: performance.now(), position: roleStartingPositions[opponentRole], headingInRadians: Math.PI },
  ];

  const socket = new PartySocket({
    host: window.location.host,
    party: "game-room-server",
    room: options.gameRoomIdentifier,
  });

  socket.addEventListener("open", () => {
    sendToGameRoom(socket, { type: "joinGameRoom", reconnectToken: options.reconnectToken });
  });
  socket.addEventListener("message", (messageEvent) => {
    const parseResult = parseIncomingMessage(gameRoomServerMessageSchema, messageEvent.data);
    if (!parseResult.wasParsedSuccessfully) {
      console.warn("Ignoring a game room message we don't understand", parseResult.problemDescription);
      return;
    }
    handleGameRoomServerMessage(parseResult.message, options.myRole, opponentRole);
  });

  // Report our own position ~15 times per second, but only when it actually changed.
  let lastReportedPositionKey = "";
  const positionReportTimer = setInterval(() => {
    const { localPlayerPosition, localPlayerHeadingInRadians } = liveMovementState;
    // A carried Cyrus isn't steering; he goes where the parent goes. Reporting where his phone
    // draws him would only get "you can't move" corrections back, snapping him about.
    if (options.myRole === "cyrus" && useGameClientStore.getState().latestGameState?.cyrusStatus.isBeingCarried) {
      return;
    }
    const positionKey = `${localPlayerPosition.x.toFixed(3)},${localPlayerPosition.z.toFixed(3)}`;
    if (positionKey === lastReportedPositionKey || socket.readyState !== WebSocket.OPEN) {
      return;
    }
    lastReportedPositionKey = positionKey;
    sendToGameRoom(socket, {
      type: "reportOwnPosition",
      position: localPlayerPosition,
      headingInRadians: localPlayerHeadingInRadians,
    });
  }, gameTuning.clientPositionReportIntervalInMilliseconds);

  // Measure latency every 2 seconds for the HUD (useful when debugging party Wi-Fi).
  const latencyPingTimer = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) {
      sendToGameRoom(socket, { type: "pingServer", clientSentAtMilliseconds: performance.now() });
    }
  }, 2_000);

  activeGameRoomConnection = {
    socket,
    myRole: options.myRole,
    stopTimers: () => {
      clearInterval(positionReportTimer);
      clearInterval(latencyPingTimer);
    },
  };
  return disconnectFromGameRoom;
}

export function disconnectFromGameRoom(): void {
  if (!activeGameRoomConnection) {
    return;
  }
  activeGameRoomConnection.stopTimers();
  activeGameRoomConnection.socket.close();
  activeGameRoomConnection = null;
}

function sendToGameRoom(socket: PartySocket, message: GameRoomClientMessage): void {
  socket.send(encodeOutgoingMessage(message));
}

/** The context button was pressed. The room double-checks it's allowed before anything happens. */
export function sendInteractionRequest(interactionRequest: InteractionRequest): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, {
      type: "requestInteraction",
      action: interactionRequest.action,
      targetIdentifier: interactionRequest.targetIdentifier,
    });
  }
}

/** Started holding the button on a hold-to-fill action; the room fills the progress bar while it's held. */
export function sendStartHoldingInteraction(interactionRequest: InteractionRequest): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, {
      type: "startHoldingInteraction",
      action: interactionRequest.action,
      targetIdentifier: interactionRequest.targetIdentifier,
    });
  }
}

export function sendStopHoldingInteraction(): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "stopHoldingInteraction" });
  }
}

/** The parent pressed power-up key 1, 2 or 3 (slot index 0, 1, 2). */
export function sendUsePowerUp(slotIndex: number): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "usePowerUp", slotIndex });
  }
}

export function sendCyrusAbility(ability: CyrusAbility): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "activateCyrusAbility", ability });
  }
}

/** Done with the role intro card; the round starts when both phones are ready. */
export function sendReadyForRound(): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "readyForRound" });
  }
}

/** "Leave game" from the in-game menu: the server ends the round as a loss for this phone. */
export function sendLeaveGame(): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "leaveGame" });
  }
}

export function sendRematchRequest(): void {
  if (activeGameRoomConnection?.socket.readyState === WebSocket.OPEN) {
    sendToGameRoom(activeGameRoomConnection.socket, { type: "requestRematch" });
  }
}

function handleGameRoomServerMessage(message: GameRoomServerMessage, myRole: PlayerRole, opponentRole: PlayerRole): void {
  const store = useGameClientStore.getState();
  switch (message.type) {
    case "joinedGameRoom":
      store.showError(null);
      return;

    case "rematchStarting": {
      // Same room, new roles: re-showing the game screen with the new role reconnects cleanly.
      const currentScreen = store.screen;
      if (currentScreen.screenName === "inGame") {
        store.showScreen({ ...currentScreen, myRole: message.yourRole });
      }
      return;
    }

    case "gameRoomSnapshot": {
      const wasCyrusBeingCarried = store.latestGameState?.cyrusStatus.isBeingCarried ?? false;
      store.receiveSnapshot(
        message.gameState,
        message.playersInRoom,
        message.isPausedForReconnect,
        message.rolesWantingRematch,
        message.roleIntroduction,
      );
      // While Cyrus is carried, his phone draws him in the parent's arms (see GameScene). The
      // moment he's put down, start him exactly where the server set him down.
      if (myRole === "cyrus" && wasCyrusBeingCarried && !message.gameState.cyrusStatus.isBeingCarried) {
        liveMovementState.localPlayerPosition = message.gameState.playerPositions.cyrus;
      }
      // Snapshots also carry the opponent's position; use it if no fresher playerMoved arrived.
      const opponentInSnapshot = message.playersInRoom.find((playerInRoom) => playerInRoom.role === opponentRole);
      const newestRemoteSample = liveMovementState.remotePlayerPositionSamples.at(-1);
      if (opponentInSnapshot && (!newestRemoteSample || performance.now() - newestRemoteSample.receivedAtMilliseconds > 250)) {
        recordRemotePlayerSample(opponentInSnapshot.position, opponentInSnapshot.headingInRadians);
      }
      return;
    }

    case "playerMoved":
      if (message.role === opponentRole) {
        recordRemotePlayerSample(message.position, message.headingInRadians);
      }
      return;

    case "ownPositionCorrected":
      // A late correction from just before a pick-up mustn't yank a carried Cyrus out of the parent's arms.
      if (myRole === "cyrus" && store.latestGameState?.cyrusStatus.isBeingCarried) {
        return;
      }
      liveMovementState.localPlayerPosition = message.position;
      return;

    case "pongFromServer":
      store.setRoundTripLatency(Math.round(performance.now() - message.clientSentAtMilliseconds));
      return;

    case "gameRoomError":
      store.showError(message.humanReadableMessage);
      return;
  }
}

function recordRemotePlayerSample(position: { x: number; z: number }, headingInRadians: number): void {
  const samples = liveMovementState.remotePlayerPositionSamples;
  samples.push({ receivedAtMilliseconds: performance.now(), position, headingInRadians });
  // Keep about one second of history; interpolation only looks ~100 ms back.
  if (samples.length > 30) {
    samples.splice(0, samples.length - 30);
  }
}
