import type { FloorPosition } from "@cyrus/shared/apartment";
import {
  activateCyrusAbility,
  activatePowerUpFromSlot,
  advanceGameClock,
  applyInteraction,
  applyReportedPosition,
  createInitialGameState,
  forfeitRound,
  type GameState,
  gameTuning,
  getOpposingRole,
  isRoundInProgress,
  type PlayerRole,
  startHoldingInteraction,
  startRound,
  stopHoldingInteraction,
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
  /** Changes on rematch, when the players swap roles. */
  role: PlayerRole;
  readonly nickname: string;
  readonly reconnectToken: string;
  connectionIdentifier: string | null;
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
  private rolesWantingRematch = new Set<PlayerRole>();
  /**
   * The role intro card shown before each round. Phones that have seen the card for their role
   * before send "ready" straight away, so in practice it only waits on first-timers.
   */
  private roleIntroduction: {
    readonly startedAtMilliseconds: number;
    readonly rolesReady: Set<PlayerRole>;
    readonly automaticStartTimeoutHandle: ReturnType<typeof setTimeout>;
  } | null = null;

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
        const positionResult = applyReportedPosition(this.gameState, {
          role: seat.role,
          reportedPosition: message.position,
          millisecondsSincePreviousReport: nowInMilliseconds - seat.lastPositionReportAtMilliseconds,
        });
        this.gameState = positionResult.gameState;
        seat.headingInRadians = message.headingInRadians;
        seat.lastPositionReportAtMilliseconds = nowInMilliseconds;
        const acceptedPosition = this.gameState.playerPositions[seat.role];
        if (!positionResult.wasAcceptedAsReported) {
          sendGameRoomMessageToConnection(connection, { type: "ownPositionCorrected", position: acceptedPosition });
        }
        this.broadcastGameRoomMessage(
          { type: "playerMoved", role: seat.role, position: acceptedPosition, headingInRadians: seat.headingInRadians },
          [connection.id],
        );
        return;
      }

      case "requestInteraction": {
        const seat = this.getSeatForConnection(connection);
        if (!seat) {
          return;
        }
        const positionsBeforeInteraction = this.gameState.playerPositions;
        const interactionResult = applyInteraction(this.gameState, seat.role, {
          action: message.action,
          targetIdentifier: message.targetIdentifier,
        });
        if (!interactionResult.wasApplied) {
          // Usually a near-miss (walked out of reach as they tapped); the next snapshot sorts out the button.
          return;
        }
        this.gameState = interactionResult.gameState;
        this.correctPlayersMovedByTheRules(positionsBeforeInteraction);
        this.broadcastSnapshot();
        return;
      }

      case "startHoldingInteraction": {
        const seat = this.getSeatForConnection(connection);
        if (!seat) {
          return;
        }
        const holdResult = startHoldingInteraction(this.gameState, seat.role, {
          action: message.action,
          targetIdentifier: message.targetIdentifier,
        });
        if (holdResult.wasStarted) {
          this.gameState = holdResult.gameState;
          this.broadcastSnapshot();
        }
        return;
      }

      case "stopHoldingInteraction": {
        const seat = this.getSeatForConnection(connection);
        if (seat) {
          this.gameState = stopHoldingInteraction(this.gameState, seat.role);
          this.broadcastSnapshot();
        }
        return;
      }

      case "usePowerUp": {
        const seat = this.getSeatForConnection(connection);
        if (seat?.role !== "parent") {
          return;
        }
        const positionsBeforePowerUp = this.gameState.playerPositions;
        const powerUpResult = activatePowerUpFromSlot(this.gameState, message.slotIndex);
        if (powerUpResult.wasUsed) {
          this.gameState = powerUpResult.gameState;
          // A high chair or playpen moves Cyrus into it.
          this.correctPlayersMovedByTheRules(positionsBeforePowerUp);
          this.broadcastSnapshot();
        }
        return;
      }

      case "activateCyrusAbility": {
        const seat = this.getSeatForConnection(connection);
        if (seat?.role !== "cyrus") {
          return;
        }
        const abilityResult = activateCyrusAbility(this.gameState, message.ability);
        if (abilityResult.wasUsed) {
          this.gameState = abilityResult.gameState;
          this.broadcastSnapshot();
        }
        return;
      }

      case "readyForRound": {
        const seat = this.getSeatForConnection(connection);
        if (!seat) {
          return;
        }
        this.markRoleReadyForRound(seat.role);
        this.broadcastSnapshot();
        return;
      }

      case "leaveGame": {
        const seat = this.getSeatForConnection(connection);
        if (!seat) {
          return;
        }
        const stateBeforeLeaving = this.gameState;
        this.gameState = forfeitRound(this.gameState, seat.role, "leftTheGame");
        if (this.gameState !== stateBeforeLeaving) {
          this.broadcastSnapshot();
        }
        return;
      }

      case "requestRematch": {
        const seat = this.getSeatForConnection(connection);
        if (!seat || this.gameState.phase !== "finished") {
          return;
        }
        this.rolesWantingRematch.add(seat.role);
        if (this.rolesWantingRematch.size === 2) {
          this.startRematchWithRolesSwapped();
        } else {
          this.broadcastSnapshot();
        }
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
        headingInRadians: 0,
        lastPositionReportAtMilliseconds: Date.now(),
        disconnectedSinceMilliseconds: null,
      });
    }
  }

  /** Once both phones are here, show the role intro (the round itself starts when both are ready). */
  private startRoundIfBothPlayersArePresent(): void {
    const everySeatIsConnected =
      this.seatsByRole.size === 2 && [...this.seatsByRole.values()].every((seat) => seat.connectionIdentifier !== null);
    if (!everySeatIsConnected || this.gameState.phase !== "waitingForPlayers" || this.roleIntroduction) {
      return;
    }
    this.beginRoleIntroduction();
  }

  private beginRoleIntroduction(): void {
    this.roleIntroduction = {
      startedAtMilliseconds: Date.now(),
      rolesReady: new Set(),
      automaticStartTimeoutHandle: setTimeout(() => {
        this.startRoundNow();
        this.broadcastSnapshot();
      }, gameTuning.roleIntroductionMaximumDurationInMilliseconds),
    };
  }

  private markRoleReadyForRound(role: PlayerRole): void {
    if (!this.roleIntroduction) {
      return;
    }
    this.roleIntroduction.rolesReady.add(role);
    if (this.roleIntroduction.rolesReady.size === 2) {
      this.startRoundNow();
    }
  }

  /** Ends the intro (if any) and starts the tidy-up rush and the 10 Hz clock. */
  private startRoundNow(): void {
    if (this.roleIntroduction) {
      clearTimeout(this.roleIntroduction.automaticStartTimeoutHandle);
      this.roleIntroduction = null;
    }
    if (this.gameState.phase !== "waitingForPlayers") {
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
      const positionsBeforeTick = this.gameState.playerPositions;
      this.gameState = advanceGameClock(this.gameState, millisecondsSinceLastTick);
      this.correctPlayersMovedByTheRules(positionsBeforeTick);
    }

    this.broadcastSnapshot();

    if (!isRoundInProgress(this.gameState) && this.clockIntervalHandle) {
      clearInterval(this.clockIntervalHandle);
      this.clockIntervalHandle = null;
    }
  }

  /**
   * The rules sometimes move a player themselves (Cyrus tumbling off the couch, being put
   * down, climbing up). Each phone simulates its own movement, so tell it to snap there.
   */
  private correctPlayersMovedByTheRules(positionsBefore: Readonly<Record<PlayerRole, FloorPosition>>): void {
    for (const seat of this.seatsByRole.values()) {
      const positionNow = this.gameState.playerPositions[seat.role];
      const positionBefore = positionsBefore[seat.role];
      const connection = seat.connectionIdentifier ? this.getConnection(seat.connectionIdentifier) : undefined;
      if (connection && (positionNow.x !== positionBefore.x || positionNow.z !== positionBefore.z)) {
        sendGameRoomMessageToConnection(connection, { type: "ownPositionCorrected", position: positionNow });
      }
    }
  }

  /** Both players tapped Rematch: swap roles, reset the apartment and start a new tidy-up rush. */
  private startRematchWithRolesSwapped(): void {
    const seatsBeforeSwap = [...this.seatsByRole.values()];
    this.seatsByRole = new Map();
    for (const seat of seatsBeforeSwap) {
      seat.role = getOpposingRole(seat.role);
      this.seatsByRole.set(seat.role, seat);
    }
    this.rolesWantingRematch.clear();
    // A fresh apartment, then the intro again (each phone now has the other role).
    this.gameState = createInitialGameState({ randomSeed: Date.now() });
    for (const seat of this.seatsByRole.values()) {
      const connection = seat.connectionIdentifier
        ? this.getConnection<ConnectionSeatState>(seat.connectionIdentifier)
        : undefined;
      if (connection) {
        connection.setState({ role: seat.role });
        sendGameRoomMessageToConnection(connection, { type: "rematchStarting", yourRole: seat.role });
      }
    }
    this.beginRoleIntroduction();
    this.broadcastSnapshot();
  }

  private broadcastSnapshot(): void {
    const playersInRoom: PlayerInRoom[] = [...this.seatsByRole.values()].map((seat) => ({
      role: seat.role,
      nickname: seat.nickname,
      isConnected: seat.connectionIdentifier !== null,
      position: this.gameState.playerPositions[seat.role],
      headingInRadians: seat.headingInRadians,
    }));
    this.broadcastGameRoomMessage({
      type: "gameRoomSnapshot",
      gameState: this.gameState,
      playersInRoom,
      isPausedForReconnect:
        isRoundInProgress(this.gameState) &&
        [...this.seatsByRole.values()].some((seat) => seat.disconnectedSinceMilliseconds !== null),
      rolesWantingRematch: [...this.rolesWantingRematch],
      roleIntroduction: this.roleIntroduction
        ? {
            rolesReady: [...this.roleIntroduction.rolesReady],
            millisecondsUntilAutomaticStart: Math.max(
              0,
              gameTuning.roleIntroductionMaximumDurationInMilliseconds -
                (Date.now() - this.roleIntroduction.startedAtMilliseconds),
            ),
          }
        : null,
    });
  }

  private broadcastGameRoomMessage(message: GameRoomServerMessage, connectionIdentifiersToSkip?: string[]): void {
    this.broadcast(encodeOutgoingMessage(message), connectionIdentifiersToSkip);
  }
}
