import {
  apartmentOuterBounds,
  clampPositionToApartmentBounds,
  type FloorPosition,
  pushPositionOutOfFurniture,
} from "@cyrus/shared/apartment";
import {
  canRoleMoveInCurrentPhase,
  type GameState,
  getBlockingFootprintsInGameState,
  getMaximumMovementSpeedInMetresPerSecond,
  type PlayerRole,
} from "@cyrus/shared/game-rules";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { DirectionalLight, Group, Object3D } from "three";
import { Vector3 } from "three";
import { getCameraShakeOffset } from "../effects/game-feel.ts";
import { getCombinedMovementVector } from "../input/movement-input.ts";
import { liveMovementState, useGameClientStore } from "../state/game-client-store.ts";
import { ActivityAnimations } from "./ActivityAnimations.tsx";
import { ApartmentGreybox } from "./ApartmentGreybox.tsx";
import { FurnitureGreybox, getCyrusStandingHeight } from "./FurnitureGreybox.tsx";
import { GoblinInScene } from "./GoblinInScene.tsx";
import { UpdateHighlights } from "./HighlightOutline.tsx";
import { LooseItemsOnTheFloor } from "./LooseItems.tsx";
import { PlayerAvatar } from "./PlayerAvatar.tsx";
import { TrackCharacterHeadOnScreen } from "./ProgressBarAboveCharacter.tsx";
import { WayfindingInScene } from "./WayfindingInScene.tsx";

/** Roughly how wide each character is, for sliding along furniture. */
/** Longest frame we simulate in full; anything longer (a tab coming back from the background) is cut short. */
const maximumSimulatedSecondsPerFrame = 0.25;
/** Each movement sub-step covers at most this much time (about 0.2 m at running speed). */
const maximumSecondsPerMovementSubStep = 0.05;
const avatarRadiusInMetres: Record<PlayerRole, number> = { parent: 0.25, cyrus: 0.28 };

/** Height to draw Cyrus at: in the parent's arms, on top of furniture, or on the floor. */
function getCyrusDrawingHeight(gameState: GameState | null): number {
  if (!gameState) {
    return 0;
  }
  if (gameState.cyrusStatus.isBeingCarried) {
    return 0.9;
  }
  return getCyrusStandingHeight(gameState.cyrusStatus.climbingObjectIdentifier);
}

/**
 * The other player is drawn a little in the past, so there are always two samples to blend
 * between. Normally 100 ms; if their samples are arriving further apart (a slow phone, party
 * Wi-Fi), the delay grows to 1.5× the gap between them (up to 250 ms), so they still glide
 * instead of stopping and jumping. It eases between values so the drawing never lurches.
 */
const remotePlayerInterpolationDelayRange = { minimumInMilliseconds: 100, maximumInMilliseconds: 250 };
let currentRemotePlayerInterpolationDelayInMilliseconds = remotePlayerInterpolationDelayRange.minimumInMilliseconds;

function updateRemotePlayerInterpolationDelay(): number {
  const recentSamples = liveMovementState.remotePlayerPositionSamples.slice(-6);
  const firstRecentSample = recentSamples[0];
  const lastRecentSample = recentSamples.at(-1);
  if (firstRecentSample && lastRecentSample && recentSamples.length >= 3) {
    const averageGapInMilliseconds =
      (lastRecentSample.receivedAtMilliseconds - firstRecentSample.receivedAtMilliseconds) / (recentSamples.length - 1);
    // A long gap usually means they stood still (positions are only sent when they change): don't count it.
    if (averageGapInMilliseconds < 500) {
      const targetDelay = Math.min(
        remotePlayerInterpolationDelayRange.maximumInMilliseconds,
        Math.max(remotePlayerInterpolationDelayRange.minimumInMilliseconds, averageGapInMilliseconds * 1.5),
      );
      currentRemotePlayerInterpolationDelayInMilliseconds +=
        (targetDelay - currentRemotePlayerInterpolationDelayInMilliseconds) * 0.05;
    }
  }
  return currentRemotePlayerInterpolationDelayInMilliseconds;
}

export function GameScene({ myRole }: { readonly myRole: PlayerRole }) {
  const opponentRole: PlayerRole = myRole === "parent" ? "cyrus" : "parent";

  return (
    <Canvas shadows="percentage" camera={{ fov: 50, position: [6, 9, 12] }} dpr={[1, 2]}>
      <color attach="background" args={["#accdd3"]} />
      <ApartmentSunlight />
      <ApartmentGreybox />
      <LooseItemsOnTheFloor />
      <FurnitureGreybox />
      <ActivityAnimations />
      <GoblinInScene />
      <LocallyControlledPlayer myRole={myRole} />
      <InterpolatedRemotePlayer opponentRole={opponentRole} />
      <WayfindingInScene myRole={myRole} />
      <UpdateHighlights myRole={myRole} />
    </Canvas>
  );
}

/**
 * Afternoon "sun" through the windows. Two things make its shadows look right:
 *  - it aims at the middle of the apartment (three.js lights aim at the world origin,
 *    a corner of the apartment, unless given a target object that's in the scene), and
 *  - its shadow area is sized to cover the whole 12 m × 9 m floor, so shadows aren't
 *    cut off at the edges or stretched blurry; a small bias removes striped "acne".
 */
const apartmentCentre = {
  x: (apartmentOuterBounds.minimumCorner.x + apartmentOuterBounds.maximumCorner.x) / 2,
  z: (apartmentOuterBounds.minimumCorner.z + apartmentOuterBounds.maximumCorner.z) / 2,
};
const shadowAreaHalfWidthInMetres = 9;

export function ApartmentSunlight() {
  const sunlightRef = useRef<DirectionalLight>(null);
  const sunlightTargetRef = useRef<Object3D>(null);

  useEffect(() => {
    if (sunlightRef.current && sunlightTargetRef.current) {
      sunlightRef.current.target = sunlightTargetRef.current;
    }
  }, []);

  return (
    <>
      {/* Warm light through the windows, sky above and diffuse bounce from the open side of the house. */}
      <hemisphereLight args={["#fff9ef", "#dbc0c2", 1.55]} />
      <directionalLight position={[3, 4, 8]} color="#fff5eb" intensity={0.95} />
      <object3D ref={sunlightTargetRef} position={[apartmentCentre.x, 0, apartmentCentre.z]} />
      <directionalLight
        ref={sunlightRef}
        position={[apartmentCentre.x - 5, 10, apartmentCentre.z - 3.8]}
        color="#ffe4bc"
        intensity={1.85}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-shadowAreaHalfWidthInMetres}
        shadow-camera-right={shadowAreaHalfWidthInMetres}
        shadow-camera-top={shadowAreaHalfWidthInMetres}
        shadow-camera-bottom={-shadowAreaHalfWidthInMetres}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0005}
        shadow-normalBias={0.012}
        shadow-radius={3}
      />
    </>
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
      // Slow phones (or a backgrounded tab) can deliver long frames. Rather than slowing the
      // player down by clamping hard, cover up to a quarter-second per frame in small sub-steps,
      // so each step stays short enough that furniture collision can't be tunnelled through.
      const secondsToSimulate = Math.min(secondsSinceLastFrame, maximumSimulatedSecondsPerFrame);
      const subStepCount = Math.max(1, Math.ceil(secondsToSimulate / maximumSecondsPerMovementSubStep));
      const metresPerSubStep =
        (getMaximumMovementSpeedInMetresPerSecond(myRole, latestGameState) * secondsToSimulate) / subStepCount;
      // Slide along walls, shut doors and furniture instead of walking through them (Cyrus can walk
      // around on top of what he's climbed).
      const blockingFootprints = getBlockingFootprintsInGameState(latestGameState, {
        exceptClimbableIdentifier: myRole === "cyrus" ? latestGameState.cyrusStatus.climbingObjectIdentifier : null,
      });
      for (let subStepIndex = 0; subStepIndex < subStepCount; subStepIndex += 1) {
        // Joystick "forward" moves north on the floor plan (negative z), matching the camera's view.
        const requestedPosition: FloorPosition = {
          x: liveMovementState.localPlayerPosition.x + movementVector.x * metresPerSubStep,
          z: liveMovementState.localPlayerPosition.z - movementVector.y * metresPerSubStep,
        };
        liveMovementState.localPlayerPosition = pushPositionOutOfFurniture(
          clampPositionToApartmentBounds(requestedPosition),
          avatarRadiusInMetres[myRole],
          blockingFootprints,
        );
      }
      liveMovementState.localPlayerHeadingInRadians = Math.atan2(-movementVector.x, movementVector.y);
    }

    // Carried, Cyrus's phone doesn't steer: he rides in the parent's arms, drawn at the same
    // smoothly blended spot as the parent beside him (snapping to each server update instead
    // made him judder ten times a second and slip out of their arms).
    if (myRole === "cyrus" && latestGameState?.cyrusStatus.isBeingCarried) {
      const carryingParentPose = getInterpolatedRemotePlayerPose();
      if (carryingParentPose) {
        liveMovementState.localPlayerPosition = carryingParentPose.position;
        liveMovementState.localPlayerHeadingInRadians = carryingParentPose.headingInRadians;
      }
    }

    const avatarGroup = avatarGroupRef.current;
    if (avatarGroup) {
      avatarGroup.position.set(
        liveMovementState.localPlayerPosition.x,
        myRole === "cyrus" ? getCyrusDrawingHeight(latestGameState) : 0,
        liveMovementState.localPlayerPosition.z,
      );
      avatarGroup.rotation.y = liveMovementState.localPlayerHeadingInRadians;
    }

    // Follow camera: low and close for Cyrus (the world looks huge), higher for the parent.
    const cameraHeight = myRole === "cyrus" ? 2.2 : 5.5;
    const cameraDistanceBehind = myRole === "cyrus" ? 3.2 : 5;
    // The camera may sit outside the south wall; that wall is a low "dollhouse cutaway"
    // (see ApartmentGreybox) so it never blocks the view. Only keep it within the side walls.
    const cameraFloorPosition = clampPositionToApartmentBounds(
      { x: liveMovementState.localPlayerPosition.x, z: apartmentOuterBounds.minimumCorner.z + 1 },
      0.3,
    );
    const desiredCameraPosition = new Vector3(
      cameraFloorPosition.x,
      cameraHeight,
      liveMovementState.localPlayerPosition.z + cameraDistanceBehind,
    );
    camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-secondsSinceLastFrame * 6));
    cameraLookTarget.current.set(liveMovementState.localPlayerPosition.x, 0.4, liveMovementState.localPlayerPosition.z);
    // A boo-boo or a roar jolts the view; the jitter is applied to where we look, so the follow stays smooth.
    const shakeOffset = getCameraShakeOffset(performance.now());
    cameraLookTarget.current.x += shakeOffset.x;
    cameraLookTarget.current.y += shakeOffset.y;
    camera.lookAt(cameraLookTarget.current);
  });

  return (
    <>
      <PlayerAvatar ref={avatarGroupRef} role={myRole} />
      <TrackCharacterHeadOnScreen role={myRole} followedAvatarRef={avatarGroupRef} />
    </>
  );
}

/**
 * Where to draw the other player right now: blended between the two network samples around
 * "now minus 100 ms", so they glide instead of jumping ten times a second.
 */
function getInterpolatedRemotePlayerPose(): { readonly position: FloorPosition; readonly headingInRadians: number } | null {
  const samples = liveMovementState.remotePlayerPositionSamples;
  const newestSample = samples.at(-1);
  if (!newestSample) {
    return null;
  }
  const renderTimeInMilliseconds = performance.now() - updateRemotePlayerInterpolationDelay();
  let olderSample = samples[0] ?? newestSample;
  let newerSample = newestSample;
  for (let sampleIndex = samples.length - 1; sampleIndex > 0; sampleIndex -= 1) {
    const candidateOlderSample = samples[sampleIndex - 1];
    const candidateNewerSample = samples[sampleIndex];
    if (candidateOlderSample && candidateNewerSample && candidateOlderSample.receivedAtMilliseconds <= renderTimeInMilliseconds) {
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
  return {
    position: {
      x: olderSample.position.x + (newerSample.position.x - olderSample.position.x) * blendFraction,
      z: olderSample.position.z + (newerSample.position.z - olderSample.position.z) * blendFraction,
    },
    headingInRadians: newerSample.headingInRadians,
  };
}

/** Draws the other player smoothly (see getInterpolatedRemotePlayerPose). */
function InterpolatedRemotePlayer({ opponentRole }: { readonly opponentRole: PlayerRole }) {
  const avatarGroupRef = useRef<Group>(null);

  useFrame(() => {
    const avatarGroup = avatarGroupRef.current;
    if (!avatarGroup) {
      return;
    }
    const latestGameState = useGameClientStore.getState().latestGameState;
    // The parent's own phone draws a carried Cyrus right in their arms, with no network delay.
    if (opponentRole === "cyrus" && latestGameState?.cyrusStatus.isBeingCarried) {
      avatarGroup.position.set(
        liveMovementState.localPlayerPosition.x,
        getCyrusDrawingHeight(latestGameState),
        liveMovementState.localPlayerPosition.z,
      );
      avatarGroup.rotation.y = liveMovementState.localPlayerHeadingInRadians;
      return;
    }
    const remotePose = getInterpolatedRemotePlayerPose();
    if (!remotePose) {
      return;
    }
    avatarGroup.position.set(
      remotePose.position.x,
      opponentRole === "cyrus" ? getCyrusDrawingHeight(latestGameState) : 0,
      remotePose.position.z,
    );
    avatarGroup.rotation.y = remotePose.headingInRadians;
  });

  return (
    <>
      <PlayerAvatar ref={avatarGroupRef} role={opponentRole} />
      <TrackCharacterHeadOnScreen role={opponentRole} followedAvatarRef={avatarGroupRef} />
    </>
  );
}
