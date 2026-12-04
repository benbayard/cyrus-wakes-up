import type { FloorPosition } from "@cyrus/shared/apartment";
import type { GameState, PlayerRole } from "@cyrus/shared/game-rules";
import type { PlayerInRoom, RolePreference } from "@cyrus/shared/protocol";
import { create } from "zustand";

/**
 * Everything the client UI reacts to, in one store.
 *
 * Things that change every frame (the local player's exact position, joystick input,
 * the remote player's interpolation buffer) deliberately live *outside* React state, in
 * plain mutable objects, so 60 fps movement never triggers React re-renders.
 */

export type ClientScreen =
  | { readonly screenName: "home" }
  | { readonly screenName: "waitingForMatch"; readonly playersWaitingCount: number }
  | { readonly screenName: "hostingPrivateGame"; readonly privateGameCode: string }
  | {
      readonly screenName: "inGame";
      readonly gameRoomIdentifier: string;
      readonly myRole: PlayerRole;
      readonly opponentNickname: string;
      readonly reconnectToken: string;
    };

export interface GameClientState {
  readonly screen: ClientScreen;
  readonly nickname: string;
  readonly rolePreference: RolePreference;
  readonly latestGameState: GameState | null;
  readonly latestPlayersInRoom: readonly PlayerInRoom[];
  readonly isPausedForReconnect: boolean;
  readonly rolesWantingRematch: readonly PlayerRole[];
  /** While the role intro card is up: who's ready, and when (on this phone's clock) it starts anyway. */
  readonly roleIntroduction: {
    readonly rolesReady: readonly PlayerRole[];
    readonly automaticStartAtLocalMilliseconds: number;
  } | null;
  readonly roundTripLatencyInMilliseconds: number | null;
  readonly visibleErrorMessage: string | null;

  showScreen(screen: ClientScreen): void;
  setNickname(nickname: string): void;
  setRolePreference(rolePreference: RolePreference): void;
  receiveSnapshot(
    gameState: GameState,
    playersInRoom: readonly PlayerInRoom[],
    isPausedForReconnect: boolean,
    rolesWantingRematch: readonly PlayerRole[],
    roleIntroduction: { readonly rolesReady: readonly PlayerRole[]; readonly millisecondsUntilAutomaticStart: number } | null,
  ): void;
  setRoundTripLatency(roundTripLatencyInMilliseconds: number): void;
  showError(errorMessage: string | null): void;
  returnToHome(): void;
}

const savedNicknameStorageKey = "cyrus-wakes-up:nickname";

function readSavedNickname(): string {
  try {
    return localStorage.getItem(savedNicknameStorageKey) ?? "";
  } catch {
    // Some private-browsing modes throw on storage access; a blank nickname is fine.
    return "";
  }
}

export const useGameClientStore = create<GameClientState>()((setState) => ({
  screen: { screenName: "home" },
  nickname: readSavedNickname(),
  rolePreference: "either",
  latestGameState: null,
  latestPlayersInRoom: [],
  isPausedForReconnect: false,
  rolesWantingRematch: [],
  roleIntroduction: null,
  roundTripLatencyInMilliseconds: null,
  visibleErrorMessage: null,

  showScreen: (screen) => setState({ screen, visibleErrorMessage: null }),
  setNickname: (nickname) => {
    try {
      localStorage.setItem(savedNicknameStorageKey, nickname);
    } catch {
      // Not being able to remember the nickname is harmless.
    }
    setState({ nickname });
  },
  setRolePreference: (rolePreference) => setState({ rolePreference }),
  receiveSnapshot: (latestGameState, latestPlayersInRoom, isPausedForReconnect, rolesWantingRematch, roleIntroduction) =>
    setState({
      latestGameState,
      latestPlayersInRoom,
      isPausedForReconnect,
      rolesWantingRematch,
      roleIntroduction: roleIntroduction
        ? {
            rolesReady: roleIntroduction.rolesReady,
            automaticStartAtLocalMilliseconds: performance.now() + roleIntroduction.millisecondsUntilAutomaticStart,
          }
        : null,
    }),
  setRoundTripLatency: (roundTripLatencyInMilliseconds) => setState({ roundTripLatencyInMilliseconds }),
  showError: (visibleErrorMessage) => setState({ visibleErrorMessage }),
  returnToHome: () =>
    setState({
      screen: { screenName: "home" },
      latestGameState: null,
      latestPlayersInRoom: [],
      isPausedForReconnect: false,
      roleIntroduction: null,
    }),
}));

/**
 * Per-frame movement data, mutated in place by the game loop and the network layer.
 * Not reactive on purpose (see the note at the top of this file).
 */
export const liveMovementState = {
  localPlayerPosition: { x: 0, z: 0 } as FloorPosition,
  localPlayerHeadingInRadians: 0,
  /** Recent positions of the other player, newest last, for smooth interpolation. */
  remotePlayerPositionSamples: [] as { receivedAtMilliseconds: number; position: FloorPosition; headingInRadians: number }[],
};
