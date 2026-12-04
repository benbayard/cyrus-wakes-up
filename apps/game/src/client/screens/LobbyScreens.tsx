import { playerNicknameSchema, privateGameCodeSchema, type RolePreference } from "@cyrus/shared/protocol";
import { useState } from "react";
import { closeLobbyConnection, sendLobbyMessage } from "../network/lobby-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";

/** Home screen: nickname, role preference, Play, and party codes. */
export function HomeScreen() {
  const nickname = useGameClientStore((state) => state.nickname);
  const setNickname = useGameClientStore((state) => state.setNickname);
  const rolePreference = useGameClientStore((state) => state.rolePreference);
  const setRolePreference = useGameClientStore((state) => state.setRolePreference);
  const visibleErrorMessage = useGameClientStore((state) => state.visibleErrorMessage);
  const showError = useGameClientStore((state) => state.showError);
  const [typedPartyCode, setTypedPartyCode] = useState("");

  /** Validates the nickname with the same schema the server uses, before sending anything. */
  const getValidNicknameOrShowError = (): string | null => {
    const nicknameValidation = playerNicknameSchema.safeParse(nickname);
    if (!nicknameValidation.success) {
      showError(nicknameValidation.error.issues[0]?.message ?? "Pick a nickname");
      return null;
    }
    return nicknameValidation.data;
  };

  const roleChoices: { readonly value: RolePreference; readonly label: string }[] = [
    { value: "parent", label: "Parent" },
    { value: "cyrus", label: "Cyrus" },
    { value: "either", label: "Either" },
  ];

  return (
    <div className="lobby-screen">
      <div className="lobby-columns">
        {/* Left (or top): name, role and the big Play button. */}
        <div className="lobby-column">
          <h1 className="game-title">Cyrus Wakes Up</h1>
          <p className="game-tagline">One parent. One baby. Two hours until nap time.</p>

          <label className="field-label" htmlFor="nickname-input">
            Your name
          </label>
          <input
            id="nickname-input"
            className="text-field"
            value={nickname}
            maxLength={20}
            placeholder="e.g. Grandma"
            onChange={(changeEvent) => setNickname(changeEvent.target.value)}
          />

          <div className="field-label">I want to play as</div>
          <div className="role-choice-row">
            {roleChoices.map((roleChoice) => (
              <button
                key={roleChoice.value}
                type="button"
                className={roleChoice.value === rolePreference ? "role-choice role-choice-selected" : "role-choice"}
                onClick={() => setRolePreference(roleChoice.value)}
              >
                {roleChoice.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="big-button"
            data-testid="play-button"
            onClick={() => {
              const validNickname = getValidNicknameOrShowError();
              if (validNickname) {
                sendLobbyMessage({ type: "joinMatchmakingQueue", nickname: validNickname, rolePreference });
              }
            }}
          >
            Play
          </button>
        </div>

        {/* Right (or below): playing with a friend in the room, by party code. */}
        <div className="lobby-column">
          <div className="party-code-section">
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                const validNickname = getValidNicknameOrShowError();
                if (validNickname) {
                  sendLobbyMessage({ type: "createPrivateGame", nickname: validNickname, rolePreference });
                }
              }}
            >
              Create party code
            </button>
            <div className="party-code-join-row">
              <input
                className="text-field party-code-field"
                value={typedPartyCode}
                maxLength={4}
                placeholder="CODE"
                autoCapitalize="characters"
                onChange={(changeEvent) => setTypedPartyCode(changeEvent.target.value.toUpperCase())}
              />
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  const validNickname = getValidNicknameOrShowError();
                  const partyCodeValidation = privateGameCodeSchema.safeParse(typedPartyCode);
                  if (!partyCodeValidation.success) {
                    showError("Party codes are 4 letters");
                    return;
                  }
                  if (validNickname) {
                    sendLobbyMessage({
                      type: "joinPrivateGame",
                      nickname: validNickname,
                      privateGameCode: partyCodeValidation.data,
                    });
                  }
                }}
              >
                Join
              </button>
            </div>
          </div>

          {visibleErrorMessage && <div className="lobby-error">{visibleErrorMessage}</div>}
          <p className="rotate-hint">Best played with your phone sideways.</p>
        </div>
      </div>
    </div>
  );
}

export function WaitingForMatchScreen({ playersWaitingCount }: { readonly playersWaitingCount: number }) {
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  return (
    <div className="lobby-screen" data-testid="waiting-for-match">
      <h2>Finding someone to play with…</h2>
      <p>{playersWaitingCount} waiting</p>
      <button
        type="button"
        className="secondary-button"
        onClick={() => {
          sendLobbyMessage({ type: "leaveMatchmakingQueue" });
          closeLobbyConnection();
          returnToHome();
        }}
      >
        Cancel
      </button>
    </div>
  );
}

export function HostingPrivateGameScreen({ privateGameCode }: { readonly privateGameCode: string }) {
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  return (
    <div className="lobby-screen">
      <h2>Tell a friend this code</h2>
      <div className="party-code-display" data-testid="party-code">
        {privateGameCode}
      </div>
      <p>The game starts as soon as they join.</p>
      <button
        type="button"
        className="secondary-button"
        onClick={() => {
          closeLobbyConnection();
          returnToHome();
        }}
      >
        Cancel
      </button>
    </div>
  );
}
