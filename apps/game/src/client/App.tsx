import { useEffect } from "react";
import { useGameSoundEffects } from "./audio/GameSounds.tsx";
import { unlockAudioOnFirstInteraction } from "./audio/sound-effects.ts";
import { useGameFeel } from "./effects/game-feel.ts";
import { InGameHud } from "./hud/InGameHud.tsx";
import { listenToKeyboardMovement } from "./input/movement-input.ts";
import { VirtualJoystick } from "./input/VirtualJoystick.tsx";
import { connectToGameRoom } from "./network/game-room-connection.ts";
import { GameScene } from "./scene/GameScene.tsx";
import { HomeScreen, HostingPrivateGameScreen, WaitingForMatchScreen } from "./screens/LobbyScreens.tsx";
import { TurnSidewaysOverlay } from "./screens/screen-fit.tsx";
import { useGameClientStore } from "./state/game-client-store.ts";

export function App() {
  useEffect(unlockAudioOnFirstInteraction, []);
  return (
    <>
      <CurrentScreen />
      {/* Over everything, on every screen, while a phone is held upright. */}
      <TurnSidewaysOverlay />
    </>
  );
}

function CurrentScreen() {
  const screen = useGameClientStore((state) => state.screen);

  switch (screen.screenName) {
    case "home":
      return <HomeScreen />;
    case "waitingForMatch":
      return <WaitingForMatchScreen playersWaitingCount={screen.playersWaitingCount} />;
    case "hostingPrivateGame":
      return <HostingPrivateGameScreen privateGameCode={screen.privateGameCode} />;
    case "inGame":
      return (
        <InGameScreen
          key={`${screen.gameRoomIdentifier}:${screen.myRole}`}
          gameRoomIdentifier={screen.gameRoomIdentifier}
          reconnectToken={screen.reconnectToken}
          myRole={screen.myRole}
          opponentNickname={screen.opponentNickname}
        />
      );
  }
}

function InGameScreen(props: {
  readonly gameRoomIdentifier: string;
  readonly reconnectToken: string;
  readonly myRole: "parent" | "cyrus";
  readonly opponentNickname: string;
}) {
  const { gameRoomIdentifier, reconnectToken, myRole, opponentNickname } = props;

  // Connect for as long as this screen is showing; leaving the screen disconnects.
  useEffect(
    () => connectToGameRoom({ gameRoomIdentifier, reconnectToken, myRole }),
    [gameRoomIdentifier, reconnectToken, myRole],
  );
  useEffect(() => listenToKeyboardMovement(), []);
  useGameSoundEffects(myRole);
  useGameFeel(myRole);

  return (
    <div className="in-game-screen">
      <GameScene myRole={myRole} />
      <VirtualJoystick />
      <InGameHud myRole={myRole} opponentNickname={opponentNickname} />
    </div>
  );
}
