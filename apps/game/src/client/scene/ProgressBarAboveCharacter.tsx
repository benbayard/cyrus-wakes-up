import { type GameState, gameTuning, type HeldInteraction, type PlayerRole } from "@cyrus/shared/game-rules";
import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useRef } from "react";
import type { Group, Mesh } from "three";
import { useGameClientStore } from "../state/game-client-store.ts";

const barWidthInMetres = 0.9;
const barHeightInMetres = 0.13;
const borderThicknessInMetres = 0.035;
/** How far above the character's feet (or above Cyrus's drawn height) the bar floats. */
const barHeightAboveCharacterInMetres: Record<PlayerRole, number> = { parent: 2.15, cyrus: 1.05 };
/** The role colours from the UI system's tokens (parent sky, Cyrus tangerine). */
const barFillColorByRole: Record<PlayerRole, string> = { parent: "#5aa9f2", cyrus: "#ff9b3f" };
/**
 * The server only sends snapshots 10 times a second, so between snapshots we keep the parent's
 * hold bar creeping forward at real time. We stop extrapolating a little after the last snapshot,
 * so if the parent lets go the bar doesn't keep filling on its own.
 */
const maximumExtrapolationInMilliseconds = 160;

const pressesNeededToEscapeByContainmentKind = {
  squeakyToy: gameTuning.squeakyToyEscapePresses,
  highChair: gameTuning.highChairEscapePresses,
  playpen: gameTuning.playpenEscapePresses,
} as const;

/**
 * A small progress bar floating over a character's head, always facing the camera and drawn on
 * top of everything, so the player watches their character (not their thumb) while it fills:
 *  - over the parent while they hold a task step, soothe Cyrus or change his diaper;
 *  - over Cyrus while he's mashing his way out of the high chair, playpen or squeaky-toy distraction.
 * Both phones see both bars, so each player can tell what the other is busy with.
 */
export function ProgressBarAboveCharacter({
  role,
  followedAvatarRef,
}: {
  readonly role: PlayerRole;
  readonly followedAvatarRef: RefObject<Group | null>;
}) {
  const barGroupRef = useRef<Group>(null);
  const fillMeshRef = useRef<Mesh>(null);
  const lastSeenHeldInteraction = useRef<{ heldInteraction: HeldInteraction | null; receivedAtMilliseconds: number }>({
    heldInteraction: null,
    receivedAtMilliseconds: 0,
  });
  const { camera } = useThree();

  useFrame(() => {
    const barGroup = barGroupRef.current;
    const fillMesh = fillMeshRef.current;
    const followedAvatar = followedAvatarRef.current;
    if (!barGroup || !fillMesh || !followedAvatar) {
      return;
    }
    const latestGameState = useGameClientStore.getState().latestGameState;
    const nowInMilliseconds = performance.now();

    let progressFraction: number | null = null;
    if (latestGameState && role === "parent") {
      const heldInteraction = latestGameState.parentStatus.heldInteraction;
      // A new snapshot means a new object; remember when it arrived so we can extrapolate from it.
      if (heldInteraction !== lastSeenHeldInteraction.current.heldInteraction) {
        lastSeenHeldInteraction.current = { heldInteraction, receivedAtMilliseconds: nowInMilliseconds };
      }
      progressFraction = getParentHoldProgressFraction(
        heldInteraction,
        nowInMilliseconds - lastSeenHeldInteraction.current.receivedAtMilliseconds,
      );
    } else if (latestGameState && role === "cyrus") {
      progressFraction = getCyrusEscapeProgressFraction(latestGameState);
    }

    barGroup.visible = progressFraction !== null;
    if (progressFraction === null) {
      return;
    }
    barGroup.position.set(
      followedAvatar.position.x,
      followedAvatar.position.y + barHeightAboveCharacterInMetres[role],
      followedAvatar.position.z,
    );
    // Billboard: face the camera, whichever way the character is turned.
    barGroup.quaternion.copy(camera.quaternion);
    // The fill grows from the left edge.
    const visibleFraction = Math.max(0.001, progressFraction);
    fillMesh.scale.x = visibleFraction;
    fillMesh.position.x = (-barWidthInMetres + barWidthInMetres * visibleFraction) / 2;
  });

  // depthTest off + a high renderOrder keep the bar visible through furniture and walls.
  return (
    <group ref={barGroupRef} visible={false}>
      <mesh renderOrder={1000}>
        <planeGeometry args={[barWidthInMetres + borderThicknessInMetres * 2, barHeightInMetres + borderThicknessInMetres * 2]} />
        <meshBasicMaterial color="#15122a" depthTest={false} depthWrite={false} transparent toneMapped={false} />
      </mesh>
      <mesh renderOrder={1001}>
        <planeGeometry args={[barWidthInMetres, barHeightInMetres]} />
        <meshBasicMaterial color="#2a2450" depthTest={false} depthWrite={false} transparent toneMapped={false} />
      </mesh>
      <mesh ref={fillMeshRef} renderOrder={1002}>
        <planeGeometry args={[barWidthInMetres, barHeightInMetres]} />
        <meshBasicMaterial color={barFillColorByRole[role]} depthTest={false} depthWrite={false} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 0–1 while the parent is holding something, extrapolated a little past the last snapshot; null otherwise. */
export function getParentHoldProgressFraction(
  heldInteraction: HeldInteraction | null,
  millisecondsSinceSnapshotArrived: number,
): number | null {
  if (!heldInteraction || heldInteraction.millisecondsRequired <= 0) {
    return null;
  }
  const extrapolatedMillisecondsHeld =
    heldInteraction.millisecondsHeld + Math.min(millisecondsSinceSnapshotArrived, maximumExtrapolationInMilliseconds);
  return Math.min(1, extrapolatedMillisecondsHeld / heldInteraction.millisecondsRequired);
}

/** 0–1 for how far Cyrus has got escaping his current containment; null when he isn't contained. */
export function getCyrusEscapeProgressFraction(gameState: GameState): number | null {
  const containment = gameState.cyrusStatus.containment;
  if (!containment) {
    return null;
  }
  const pressesNeeded = pressesNeededToEscapeByContainmentKind[containment.containmentKind];
  return Math.min(1, Math.max(0, 1 - containment.escapePressesRemaining / pressesNeeded));
}
