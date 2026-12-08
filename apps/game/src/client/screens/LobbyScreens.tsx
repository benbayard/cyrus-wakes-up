import { playerNicknameSchema, privateGameCodeSchema, type RolePreference } from "@cyrus/shared/protocol";
import { useState } from "react";
import { closeLobbyConnection, sendLobbyMessage } from "../network/lobby-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";
import {
  AvatarDisc,
  BigButton,
  CodeTiles,
  DividerWithText,
  ErrorToast,
  LogoLockup,
  MenuBackdrop,
  MenuCard,
  QuietButton,
  SearchingDots,
  SegmentedControl,
  StatusLine,
  TextField,
} from "../ui/index.ts";
import "./lobby-screens.css";
import { FullscreenOffer } from "./screen-fit.tsx";

const roleChoices = [
  { value: "parent", label: "Parent", tone: "parent" },
  { value: "cyrus", label: "Cyrus", tone: "cyrus" },
  { value: "either", label: "Either", tone: "gold" },
] as const satisfies readonly { readonly value: RolePreference; readonly label: string; readonly tone: string }[];

/** "You'll be the Parent" etc., for the waiting screen. */
const roleExpectationByPreference: Record<RolePreference, string> = {
  parent: "the Parent",
  cyrus: "Cyrus",
  either: "whoever's needed",
};

/** The coral error bar, pinned to the bottom of any menu screen. */
function MenuError() {
  const visibleErrorMessage = useGameClientStore((state) => state.visibleErrorMessage);
  return visibleErrorMessage ? (
    <div className="lobby-error-slot">
      <ErrorToast text={visibleErrorMessage} />
    </div>
  ) : null;
}

/**
 * Home: the logo and pitch on the left; on the right your name, who you want to play,
 * "Find a game", and party codes for playing with someone in the same room.
 */
export function HomeScreen() {
  const nickname = useGameClientStore((state) => state.nickname);
  const setNickname = useGameClientStore((state) => state.setNickname);
  const rolePreference = useGameClientStore((state) => state.rolePreference);
  const setRolePreference = useGameClientStore((state) => state.setRolePreference);
  const showError = useGameClientStore((state) => state.showError);
  const [isJoiningWithCode, setIsJoiningWithCode] = useState(false);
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

  const joinWithTypedCode = () => {
    const validNickname = getValidNicknameOrShowError();
    const partyCodeValidation = privateGameCodeSchema.safeParse(typedPartyCode);
    if (!partyCodeValidation.success) {
      showError("Party codes are 4 letters");
      return;
    }
    if (validNickname) {
      sendLobbyMessage({ type: "joinPrivateGame", nickname: validNickname, privateGameCode: partyCodeValidation.data });
    }
  };

  return (
    <MenuBackdrop>
      <div className="lobby-home">
        <div className="lobby-home-intro">
          <LogoLockup />
          <p className="lobby-home-pitch">
            One phone is the parent, one is baby Cyrus. Two hours until nap time. Only one of you wants that nap.
          </p>
          <FullscreenOffer variant="lobby" />
        </div>
        <MenuCard width={360}>
          <div className="lobby-stack">
            <TextField
              fieldId="nickname-input"
              label="Your name"
              value={nickname}
              onChange={setNickname}
              placeholder="e.g. Grandma"
              maxLength={20}
            />
            <SegmentedControl label="Play as" options={roleChoices} selectedValue={rolePreference} onChange={setRolePreference} />
            <BigButton
              label="Find a game"
              icon="arrow-right"
              testIdentifier="play-button"
              onClick={() => {
                const validNickname = getValidNicknameOrShowError();
                if (validNickname) {
                  sendLobbyMessage({ type: "joinMatchmakingQueue", nickname: validNickname, rolePreference });
                }
              }}
            />
            <DividerWithText text="or play with someone here" />
            {isJoiningWithCode ? (
              <div className="lobby-row">
                <div className="lobby-code-field">
                  <TextField
                    fieldId="party-code-input"
                    label="Party code"
                    value={typedPartyCode}
                    onChange={setTypedPartyCode}
                    placeholder="ABCD"
                    maxLength={4}
                    isCode
                  />
                </div>
                <BigButton
                  label="Join"
                  tone="gold"
                  isFullWidth={false}
                  testIdentifier="join-party-button"
                  onClick={joinWithTypedCode}
                />
                <QuietButton label="Back" onClick={() => setIsJoiningWithCode(false)} />
              </div>
            ) : (
              <div className="lobby-row">
                <QuietButton
                  label="Host a party"
                  icon="users"
                  isFullWidth
                  testIdentifier="host-party-button"
                  onClick={() => {
                    const validNickname = getValidNicknameOrShowError();
                    if (validNickname) {
                      sendLobbyMessage({ type: "createPrivateGame", nickname: validNickname, rolePreference });
                    }
                  }}
                />
                <QuietButton label="Join a party" icon="keypad" isFullWidth onClick={() => setIsJoiningWithCode(true)} />
              </div>
            )}
          </div>
        </MenuCard>
      </div>
      <MenuError />
    </MenuBackdrop>
  );
}

/** Matchmaking: your avatar, dots, a "?" for whoever you'll be matched with, and Cancel. */
export function WaitingForMatchScreen({ playersWaitingCount }: { readonly playersWaitingCount: number }) {
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  const rolePreference = useGameClientStore((state) => state.rolePreference);
  const otherPeopleLooking = Math.max(0, playersWaitingCount - 1);
  return (
    <MenuBackdrop dimness="dark">
      <MenuCard width={400} testIdentifier="waiting-for-match">
        <div className="lobby-stack lobby-centered">
          <div className="lobby-row lobby-row-centered">
            <AvatarDisc
              playerRole={rolePreference === "either" ? null : rolePreference}
              isSearching={rolePreference === "either"}
            />
            <SearchingDots />
            <AvatarDisc playerRole={null} isSearching />
          </div>
          <h2 className="lobby-heading">Finding someone to play with</h2>
          <span className="lobby-muted">
            You'll be <strong>{roleExpectationByPreference[rolePreference]}</strong>
            {otherPeopleLooking > 0
              ? ` · ${otherPeopleLooking} other ${otherPeopleLooking === 1 ? "person" : "people"} looking`
              : ""}
          </span>
          <QuietButton
            label="Cancel"
            onClick={() => {
              sendLobbyMessage({ type: "leaveMatchmakingQueue" });
              closeLobbyConnection();
              returnToHome();
            }}
          />
        </div>
      </MenuCard>
      <MenuError />
    </MenuBackdrop>
  );
}

/** Hosting a party: the code as big tiles, what the other person should do, and Cancel. */
export function HostingPrivateGameScreen({ privateGameCode }: { readonly privateGameCode: string }) {
  const returnToHome = useGameClientStore((state) => state.returnToHome);
  return (
    <MenuBackdrop dimness="dark">
      <MenuCard width={420}>
        <div className="lobby-stack lobby-centered">
          <span className="ui-field-label">Your party code</span>
          <CodeTiles code={privateGameCode} />
          <span className="lobby-muted lobby-narrow">
            On the other phone, tap <strong>Join a party</strong> and type these letters.
          </span>
          <StatusLine tone="good" text="Waiting for player 2" />
          <QuietButton
            label="Cancel"
            onClick={() => {
              closeLobbyConnection();
              returnToHome();
            }}
          />
        </div>
      </MenuCard>
      <MenuError />
    </MenuBackdrop>
  );
}
