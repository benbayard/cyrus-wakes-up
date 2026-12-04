import type { PlayerRole } from "@cyrus/shared/game-rules";
import { describeWayfindingTargets, type WayfindingTargetView } from "@cyrus/shared/hud-view";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { Vector3 } from "three";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * The 3D half of wayfinding (the HUD's WayfindingOverlay is the other half): every frame,
 * where each destination is on screen, so the overlay can put a label over it (or an arrow
 * at the screen edge). The destination itself gets a mint outline (see HighlightOutline).
 * Characters as targets (Cyrus in danger) are tracked by TrackCharacterHeadOnScreen.
 */

export interface WayfindingScreenPosition {
  x: number;
  y: number;
  /** False when the spot is behind the camera (its projected x/y then point the wrong way). */
  isInFrontOfCamera: boolean;
}

/** Written by the scene every frame, read by the overlay every frame. Keyed by targetKey. */
export const wayfindingScreenPositions = new Map<string, WayfindingScreenPosition>();

/** How far above the spot (on top of the station or home) the label should sit. */
const labelHeightAboveObjectInMetres = 0.45;

export function WayfindingInScene({ myRole }: { readonly myRole: PlayerRole }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const floorSpotTargets = useMemo(
    () =>
      latestGameState
        ? describeWayfindingTargets(latestGameState, myRole).filter(
            (wayfindingTarget) => wayfindingTarget.target.kind === "floorSpot",
          )
        : [],
    [latestGameState, myRole],
  );
  return (
    <group>
      {floorSpotTargets.map((wayfindingTarget) => (
        <DestinationSpot key={wayfindingTarget.targetKey} wayfindingTarget={wayfindingTarget} />
      ))}
    </group>
  );
}

/** Draws nothing: tracks where one destination is on screen. */
function DestinationSpot({ wayfindingTarget }: { readonly wayfindingTarget: WayfindingTargetView }) {
  const { camera, size } = useThree();
  // Reused every frame rather than allocating a new vector 60 times a second.
  const projectedPoint = useMemo(() => new Vector3(), []);
  const { target, targetKey } = wayfindingTarget;

  useFrame(() => {
    if (target.kind !== "floorSpot") {
      return;
    }
    projectedPoint
      .set(target.position.x, target.heightInMetres + labelHeightAboveObjectInMetres, target.position.z)
      .project(camera);
    const screenPosition = wayfindingScreenPositions.get(targetKey) ?? { x: 0, y: 0, isInFrontOfCamera: false };
    // Normalised device coordinates (-1…1, y up) → CSS pixels (y down).
    screenPosition.x = ((projectedPoint.x + 1) / 2) * size.width;
    screenPosition.y = ((1 - projectedPoint.y) / 2) * size.height;
    screenPosition.isInFrontOfCamera = projectedPoint.z < 1;
    wayfindingScreenPositions.set(targetKey, screenPosition);
  });

  return null;
}
