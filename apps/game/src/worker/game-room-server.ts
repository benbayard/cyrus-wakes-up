import { type FloorPosition, roleStartingPositions } from "@cyrus/shared/apartment";
import {
  advanceGameClock,
  createInitialGameState,
  decideAcceptedPositionFromReport,
  forfeitRound,
  type GameState,
  gameTuning,
  isRoundInProgress,
  type PlayerRole,
  startRound,
} from "@cyrus/shared/game-rules";
import {
  encodeOutgoingMessage,
  type GameRoomClientMessage,
  type GameRoomServerMessage,
  gameRoomClientMessageSchema,
  type PlayerInRoom,
  parseIncomingMessage,
} from "@cyrus/shared/protocol";
import { type Connection, Server, type WSMessage } from "partyserver";
import { sendGameRoomMessageToConnection } from "./send-typed-message.ts";

/**
 * One Durable Object per match: the referee.
 *
 * It owns the game state (clock, morale, boo-boos) and advances it 10 times a second
 * using the pure rules from @cyrus/shared/game-rules. Phones report their own movement;
 * the room checks it and relays it to the other phone. If a phone drops, the clock
 * pauses for up to 30 seconds while it reconnects, after which the other player wins.
 *
 * Rooms live only as long as a match; nothing here needs to survive a restart, so the
 * only thing written to durable storage is the list of expected players (it has to
 * survive the short gap between the lobby creating the room and the phones arriving).
 */

export interface MatchedPlayerRegistration {
  readonly reconnectToken: string;
  readonly role: PlayerRole;
  readonly nickname: string;
}

interface PlayerSeat {
  readonly role: PlayerRole;
  readonly nickname: string;
  readonly reconnectToken: string;
  connectionIdentifier: string | null;
  acceptedPosition: FloorPosition;
  headingInRadians: number;
  lastPositionReportAtMilliseconds: number;
  disconnectedSinceMilliseconds: number | null;
}

/** State saved on each WebSocket connection, so any message tells us which seat it came from. */
interface ConnectionSeatState {
  readonly role: PlayerRole;
}

const matchedPlayersStorageKey = "matchedPlayers";

export class GameRoomServer extends Server<CloudflareEnvironment> {
  private seatsByRole = new Map<PlayerRole, PlayerSeat>();
  private gameState: GameState = createInitialGameState({ randomSeed: Date.now() });
  private clockIntervalHandle: ReturnType<typeof setInterval> | null = null;
  private lastClockTickAtMilliseconds = 0;

  override async onStart(): Promise<void> {
    const storedRegistrations = await this.ctx.storage.get<MatchedPlayerRegistration[]>(matchedPlayersStorageKey);
    if (storedRegistrations) {
      this.createSeatsForRegistrations(storedRegistrations);
    }
  }

  /** Called by the lobby over Durable Object RPC right after it pairs two players. */
  async registerMatchedPlayers(matchedPlayerRegistrations: readonly MatchedPlayerRegistration[]): Promise<void> {
    await this.ctx.storage.put(matchedPlayersStorageKey, matchedPlayerRegistrations);
    this.createSeatsForRegistrations(matchedPlayerRegistrations);
  }

  override onMessage(connection: Connection<ConnectionSeatState>, rawMessage: WSMessage): void {
    const parseResult = parseIncomingMessage(gameRoomClientMessageSchema, rawMessage);
    if (!parseResult.wasParsedSuccessfully) {
      sendGameRoomMessageToConnection(connection, {
        type: "gameRoomError",
        errorCode: "invalidMessage",
        humanReadableMessage: parseResult.problemDescription,
      });
      return;
    }
    this.handleGameRoomMessage(connection, parseResult.message);
  }

  override onClose(connection: Connection<ConnectionSeatState>): void {
    const seat = connection.state ? this.seatsByRole.get(connection.state.role) : undefined;
    // Only mark the seat empty if this was its *current* connection (a rejoin may have replaced it).
    if (seat && seat.connectionIdentifier === connection.id) {
      seat.connectionIdentifier = null;
      seat.disconnectedSinceMilliseconds = Date.now();
      this.broadcastSnapshot();
    }
  }

  private handleGameRoomMessage(connection: Connection<ConnectionSeatState>, message: GameRoomClientMessage): void {
    switch (message.type) {
      case "joinGameRoom": {
        const seat = [...this.seatsByRole.values()].find(
          (candidateSeat) => candidateSeat.reconnectToken === message.reconnectToken,
        );
        if (!seat) {
          sendGameRoomMessageToConnection(connection, {
            type: "gameRoomError",
            errorCode: "unknownReconnectToken",
            humanReadableMessage: "This game has ended or the link is wrong.",
          });
          return;
        }
        seat.connectionIdentifier = connection.id;
        seat.disconnectedSinceMilliseconds = null;
        connection.setState({ role: seat.role });
        sendGameRoomMessageToConnection(connection, { type: "joinedGameRoom", yourRole: seat.role });
        this.startRoundIfBothPlayersArePresent();
        this.broadcastSnapshot();
        return;
      }

      case "reportOwnPosition": {
        const seat = this.getSeatForConnection(connection);
        if (!seat) {
          return;
        }
        const nowInMilliseconds = Date.now();
        const positionDecision = decideAcceptedPositionFromReport({
          role: seat.role,
          gameState: this.gameState,
          previouslyAcceptedPosition: seat.acceptedPosition,
          reportedPosition: message.position,
          millisecondsSincePreviousReport: nowInMilliseconds - seat.lastPositionReportAtMilliseconds,
        });
        seat.acceptedPosition = positionDecision.acceptedPosition;
        seat.headingInRadians = message.headingInRadians;
        seat.lastPositionReportAtMilliseconds = nowInMilliseconds;
        if (!positionDecision.wasAcceptedAsReported) {
          sendGameRoomMessageToConnection(connection, {
            type: "ownPositionCorrected",
            position: positionDecision.acceptedPosition,
          });
        }
        this.broadcastGameRoomMessage(
          {
            type: "playerMoved",
            role: seat.role,
            position: seat.acceptedPosition,
            headingInRadians: seat.headingInRadians,
          },
          [connection.id],
        );
        return;
      }

      case "pingServer":
        sendGameRoomMessageToConnection(connection, {
          type: "pongFromServer",
          clientSentAtMilliseconds: message.clientSentAtMilliseconds,
        });
        return;
    }
  }

  private getSeatForConnection(connection: Connection<ConnectionSeatState>): PlayerSeat | undefined {
    if (!connection.state) {
      sendGameRoomMessageToConnection(connection, {
        type: "gameRoomError",
        errorCode: "notJoinedYet",
        humanReadableMessage: "Join the game room before sending game messages.",
      });
      return undefined;
    }
    return this.seatsByRole.get(connection.state.role);
  }

  private createSeatsForRegistrations(matchedPlayerRegistrations: readonly MatchedPlayerRegistration[]): void {
    for (const registration of matchedPlayerRegistrations) {
      if (this.seatsByRole.has(registration.role)) {
        continue;
      }
      this.seatsByRole.set(registration.role, {
        role: registration.role,
        nickname: registration.nickname,
        reconnectToken: registration.reconnectToken,
        connectionIdentifier: null,
        acceptedPosition: roleStartingPositions[registration.role],
        headingInRadians: 0,
        lastPositionReportAtMilliseconds: Date.now(),
        disconnectedSinceMilliseconds: null,
      });
    }
  }

  private startRoundIfBothPlayersArePresent(): void {
    const everySeatIsConnected =
      this.seatsByRole.size === 2 && [...this.seatsByRole.values()].every((seat) => seat.connectionIdentifier !== null);
    if (!everySeatIsConnected || this.gameState.phase !== "waitingForPlayers") {
      return;
    }
    this.gameState = startRound(this.gameState);
    this.lastClockTickAtMilliseconds = Date.now();
    this.clockIntervalHandle ??= setInterval(() => this.advanceOneClockTick(), gameTuning.serverTickIntervalInMilliseconds);
  }

  /** Runs 10 times per second while a round is in progress. */
  private advanceOneClockTick(): void {
    const nowInMilliseconds = Date.now();
    const millisecondsSinceLastTick = nowInMilliseconds - this.lastClockTickAtMilliseconds;
    this.lastClockTickAtMilliseconds = nowInMilliseconds;

    const disconnectedSeat = [...this.seatsByRole.values()].find((seat) => seat.disconnectedSinceMilliseconds !== null);
    if (disconnectedSeat?.disconnectedSinceMilliseconds != null) {
      // Paused: the clock doesn't run while someone is missing, but the grace period does.
      const millisecondsDisconnected = nowInMilliseconds - disconnectedSeat.disconnectedSinceMilliseconds;
      if (millisecondsDisconnected >= gameTuning.reconnectGracePeriodInMilliseconds) {
        this.gameState = forfeitRound(this.gameState, disconnectedSeat.role);
      }
    } else {
      this.gameState = advanceGameClock(this.gameState, millisecondsSinceLastTick);
    }

    this.broadcastSnapshot();

    if (!isRoundInProgress(this.gameState) && this.clockIntervalHandle) {
      clearInterval(this.clockIntervalHandle);
      this.clockIntervalHandle = null;
    }
  }

  private broadcastSnapshot(): void {
    const playersInRoom: PlayerInRoom[] = [...this.seatsByRole.values()].map((seat) => ({
      role: seat.role,
      nickname: seat.nickname,
      isConnected: seat.connectionIdentifier !== null,
      position: seat.acceptedPosition,
      headingInRadians: seat.headingInRadians,
    }));
    this.broadcastGameRoomMessage({
      type: "gameRoomSnapshot",
      gameState: this.gameState,
      playersInRoom,
      isPausedForReconnect:
        isRoundInProgress(this.gameState) &&
        [...this.seatsByRole.values()].some((seat) => seat.disconnectedSinceMilliseconds !== null),
    });
  }

  private broadcastGameRoomMessage(message: GameRoomServerMessage, connectionIdentifiersToSkip?: string[]): void {
    this.broadcast(encodeOutgoingMessage(message), connectionIdentifiersToSkip);
  }
}
