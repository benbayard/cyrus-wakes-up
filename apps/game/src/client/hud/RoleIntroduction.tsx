import type { PlayerRole } from "@cyrus/shared/game-rules";
import { useEffect, useRef, useState } from "react";
import { sendReadyForRound } from "../network/game-room-connection.ts";
import { useGameClientStore } from "../state/game-client-store.ts";
import { BigButton, HudRegion, MenuCard, RoleIntroLayout } from "../ui/index.ts";
import { RoleGoals } from "./role-goals.tsx";

/*
 * The role intro card before a round. It shows the first time this phone plays each role;
 * after that the phone says "ready" straight away and only a small "starting…" card shows.
 * The round begins when both phones are ready, or after a few seconds regardless.
 */

const seenIntroStorageKeyPrefix = "cyrus-wakes-up:seen-role-intro:";

function hasThisPhoneSeenIntroFor(role: PlayerRole): boolean {
  try {
    return localStorage.getItem(seenIntroStorageKeyPrefix + role) === "true";
  } catch {
    return false;
  }
}

function rememberThisPhoneHasSeenIntroFor(role: PlayerRole): void {
  try {
    localStorage.setItem(seenIntroStorageKeyPrefix + role, "true");
  } catch {
    // Seeing the card again next time is harmless.
  }
}

/** Seconds until the round starts on its own, ticking down on this phone's clock. */
function useSecondsUntilAutomaticStart(automaticStartAtLocalMilliseconds: number): number {
  const [nowInMilliseconds, setNowInMilliseconds] = useState(() => performance.now());
  useEffect(() => {
    const ticker = setInterval(() => setNowInMilliseconds(performance.now()), 250);
    return () => clearInterval(ticker);
  }, []);
  return Math.max(0, Math.ceil((automaticStartAtLocalMilliseconds - nowInMilliseconds) / 1000));
}

export function RoleIntroduction({
  myRole,
  opponentNickname,
}: {
  readonly myRole: PlayerRole;
  readonly opponentNickname: string;
}) {
  const roleIntroduction = useGameClientStore((state) => state.roleIntroduction);
  // Decided once per intro, so the card doesn't vanish the moment we mark it seen.
  const [isShowingCard] = useState(() => !hasThisPhoneSeenIntroFor(myRole));
  const hasSentReadyRef = useRef(false);

  const sayReady = () => {
    if (!hasSentReadyRef.current) {
      hasSentReadyRef.current = true;
      rememberThisPhoneHasSeenIntroFor(myRole);
      sendReadyForRound();
    }
  };

  // Seen this role's card before: ready straight away.
  useEffect(() => {
    if (!isShowingCard) {
      sayReady();
    }
  });

  const secondsUntilStart = useSecondsUntilAutomaticStart(roleIntroduction?.automaticStartAtLocalMilliseconds ?? 0);
  if (!roleIntroduction) {
    return null;
  }
  const amIReady = roleIntroduction.rolesReady.includes(myRole);
  const isOpponentReady = roleIntroduction.rolesReady.some((role) => role !== myRole);

  if (!isShowingCard) {
    return (
      <HudRegion region="center">
        <MenuCard width={320} testIdentifier="round-starting">
          <div className="hud-joining">
            {isOpponentReady ? "Here we go!" : `Waiting for ${opponentNickname}… ${secondsUntilStart}`}
          </div>
        </MenuCard>
      </HudRegion>
    );
  }

  return (
    <div className="hud-full-screen">
      <RoleIntroLayout
        playerRole={myRole}
        heading={myRole === "parent" ? "You're the Parent" : "You're Cyrus"}
        opponentLine={myRole === "parent" ? `vs Cyrus (${opponentNickname})` : `vs the Parent (${opponentNickname})`}
        footnote={
          myRole === "parent"
            ? "Round starts with a 30-second tidy-up while Cyrus naps."
            : "Round starts with a 30-second tidy-up while you nap."
        }
        goals={<RoleGoals playerRole={myRole} />}
        readyButton={
          <BigButton
            label={amIReady ? `Waiting for ${opponentNickname}…` : "I'm ready"}
            tone={myRole}
            isDisabled={amIReady}
            isFullWidth={false}
            testIdentifier="ready-button"
            onClick={sayReady}
          />
        }
        readyCaption={
          <>
            Starts in <strong>{secondsUntilStart}</strong> or when you're both ready
          </>
        }
      />
    </div>
  );
}
