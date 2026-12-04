import type { PlayerRole } from "@cyrus/shared/game-rules";
import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useMemo } from "react";
import { type Group, Vector3 } from "three";

/**
 * Where each character's head is on screen, in CSS pixels from the top-left of the game view.
 * The 3D scene writes it every frame; the HUD's labelled progress bars (drawn as ordinary UI,
 * so they match the rest of the HUD) read it to sit over the right character.
 */
export const characterHeadScreenPositions: Record<PlayerRole, { x: number; y: number; isOnScreen: boolean }> = {
  parent: { x: 0, y: 0, isOnScreen: false },
  cyrus: { x: 0, y: 0, isOnScreen: false },
};

/** How far above a character's feet (or above Cyrus's drawn height) the bar should float. */
const headHeightInMetres: Record<PlayerRole, number> = { parent: 2.15, cyrus: 1.05 };

/** Tracks one character's head position on screen for the HUD's progress bar. Draws nothing. */
export function TrackCharacterHeadOnScreen({
  role,
  followedAvatarRef,
}: {
  readonly role: PlayerRole;
  readonly followedAvatarRef: RefObject<Group | null>;
}) {
  const { camera, size } = useThree();
  // Reused every frame rather than allocating a new vector 60 times a second.
  const projectedPoint = useMemo(() => new Vector3(), []);

  useFrame(() => {
    const followedAvatar = followedAvatarRef.current;
    const screenPosition = characterHeadScreenPositions[role];
    if (!followedAvatar) {
      screenPosition.isOnScreen = false;
      return;
    }
    projectedPoint
      .set(followedAvatar.position.x, followedAvatar.position.y + headHeightInMetres[role], followedAvatar.position.z)
      .project(camera);
    // Normalised device coordinates (-1…1, y up) → CSS pixels (y down).
    screenPosition.x = ((projectedPoint.x + 1) / 2) * size.width;
    screenPosition.y = ((1 - projectedPoint.y) / 2) * size.height;
    screenPosition.isOnScreen = projectedPoint.z < 1 && Math.abs(projectedPoint.x) <= 1.1 && Math.abs(projectedPoint.y) <= 1.1;
  });

  return null;
}
