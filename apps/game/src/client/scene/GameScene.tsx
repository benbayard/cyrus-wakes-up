import { clampPositionToApartmentBounds, type FloorPosition } from "@cyrus/shared/apartment";
import {
  canRoleMoveInCurrentPhase,
  type GameState,
  getMaximumMovementSpeedInMetresPerSecond,
  type PlayerRole,
} from "@cyrus/shared/game-rules";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { type Group, Vector3 } from "three";
import { getCombinedMovementVector } from "../input/movement-input.ts";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";
import { ApartmentGreybox } from "./ApartmentGreybox.tsx";
import { PlayerAvatar } from "./PlayerAvatar.tsx";

/** Shared empty list so the store selector returns the same value until clutter actually arrives. */
const noClutterYet: readonly never[] = [];

/** The other player is drawn this far in the past so there are always two samples to blend between. */
const remotePlayerInterpolationDelayInMilliseconds = 100;

export function GameScene({ myRole }: { readonly myRole: PlayerRole }) {
  const clutterItems = useGameClientStore((state) => state.latestGameState?.clutterItems ?? noClutterYet);
  const opponentRole: PlayerRole = myRole === "parent" ? "cyrus" : "parent";

  return (
    <Canvas shadows="percentage" camera={{ fov: 50, position: [6, 9, 12] }} dpr={[1, 2]}>
      <color attach="background" args={["#2b2240"]} />
      <hemisphereLight args={["#fff6e8", "#5a4a6e", 1.1]} />
      <directionalLight position={[8, 12, 6]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <ApartmentGreybox clutterItems={clutterItems} />
      <LocallyControlledPlayer myRole={myRole} />
      <InterpolatedRemotePlayer opponentRole={opponentRole} />
    </Canvas>
  );
}

/** Moves our own character every frame from joystick input, and the camera with it. */
function LocallyControlledPlayer({ myRole }: { readonly myRole: PlayerRole }) {
  const avatarGroupRef = useRef<Group>(null);
  const cameraLookTarget = useRef(new Vector3());
  const { camera } = useThree();

  useFrame((_frameState, secondsSinceLastFrame) => {
    const latestGameState: GameState | null = useGameClientStore.getState().latestGameState;
    const movementVector = getCombinedMovementVector();

    if (latestGameState && canRoleMoveInCurrentPhase(myRole, latestGameState) && (movementVector.x || movementVector.y)) {
      const metresThisFrame =
        getMaximumMovementSpeedInMetresPerSecond(myRole, latestGameState) * Math.min(secondsSinceLastFrame, 0.1);
      // Joystick "forward" moves north on the floor plan (negative z), matching the camera's view.
      const requestedPosition: FloorPosition = {
        x: liveMovementState.localPlayerPosition.x + movementVector.x * metresThisFrame,
        z: liveMovementState.localPlayerPosition.z - movementVector.y * metresThisFrame,
      };
      liveMovementState.localPlayerPosition = clampPositionToApartmentBounds(requestedPosition);
      liveMovementState.localPlayerHeadingInRadians = Math.atan2(-movementVector.x, movementVector.y);
    }

    const avatarGroup = avatarGroupRef.current;
    if (avatarGroup) {
      avatarGroup.position.set(liveMovementState.localPlayerPosition.x, 0, liveMovementState.localPlayerPosition.z);
      avatarGroup.rotation.y = liveMovementState.localPlayerHeadingInRadians;
    }

    // Follow camera: low and close for Cyrus (the world looks huge), higher for the parent.
    const cameraHeight = myRole === "cyrus" ? 2.2 : 5.5;
    const cameraDistanceBehind = myRole === "cyrus" ? 3.2 : 5;
    const desiredCameraPosition = new Vector3(
      liveMovementState.localPlayerPosition.x,
      cameraHeight,
      liveMovementState.localPlayerPosition.z + cameraDistanceBehind,
    );
    camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-secondsSinceLastFrame * 6));
    cameraLookTarget.current.set(liveMovementState.localPlayerPosition.x, 0.4, liveMovementState.localPlayerPosition.z);
    camera.lookAt(cameraLookTarget.current);
  });

  return <PlayerAvatar ref={avatarGroupRef} role={myRole} />;
}

/** Draws the other player smoothly by blending between the two network samples around "now minus 100 ms". */
function InterpolatedRemotePlayer({ opponentRole }: { readonly opponentRole: PlayerRole }) {
  const avatarGroupRef = useRef<Group>(null);

  useFrame(() => {
    const avatarGroup = avatarGroupRef.current;
    const samples = liveMovementState.remotePlayerPositionSamples;
    const newestSample = samples.at(-1);
    if (!avatarGroup || !newestSample) {
      return;
    }
    const renderTimeInMilliseconds = performance.now() - remotePlayerInterpolationDelayInMilliseconds;
    let olderSample = samples[0] ?? newestSample;
    let newerSample = newestSample;
    for (let sampleIndex = samples.length - 1; sampleIndex > 0; sampleIndex -= 1) {
      const candidateOlderSample = samples[sampleIndex - 1];
      const candidateNewerSample = samples[sampleIndex];
      if (
        candidateOlderSample &&
        candidateNewerSample &&
        candidateOlderSample.receivedAtMilliseconds <= renderTimeInMilliseconds
      ) {
        olderSample = candidateOlderSample;
        newerSample = candidateNewerSample;
        break;
      }
    }
    const sampleSpanInMilliseconds = newerSample.receivedAtMilliseconds - olderSample.receivedAtMilliseconds;
    const blendFraction =
      sampleSpanInMilliseconds > 0
        ? Math.min(1, Math.max(0, (renderTimeInMilliseconds - olderSample.receivedAtMilliseconds) / sampleSpanInMilliseconds))
        : 1;
    avatarGroup.position.set(
      olderSample.position.x + (newerSample.position.x - olderSample.position.x) * blendFraction,
      0,
      olderSample.position.z + (newerSample.position.z - olderSample.position.z) * blendFraction,
    );
    avatarGroup.rotation.y = newerSample.headingInRadians;
  });

  return <PlayerAvatar ref={avatarGroupRef} role={opponentRole} />;
}
