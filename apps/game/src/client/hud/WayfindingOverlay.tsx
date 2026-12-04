import type { PlayerRole } from "@cyrus/shared/game-rules";
import { describeWayfindingTargets } from "@cyrus/shared/hud-view";
import { useEffect, useMemo, useRef } from "react";
import { characterHeadScreenPositions } from "../scene/ProgressBarAboveCharacter.tsx";
import { wayfindingScreenPositions } from "../scene/WayfindingInScene.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { WayfindingMarker } from "../ui/index.ts";

/**
 * "Go here, do this": a label over each wayfinding target (the station for the next chore
 * step, the home of what you're carrying, Cyrus when he's in danger). When the target is
 * off-screen, the label slides to the screen edge with an arrow pointing the way.
 * Positions come from the 3D scene every frame and are applied with transforms, so React
 * only re-renders when the targets themselves change.
 */

/**
 * Labels stay this far inside the screen: below the top bar (sanity, clock, boo-boos) and
 * above the joystick and buttons, so they're never hidden under the HUD.
 */
const edgeInsetInPixels = { horizontal: 80, top: 112, bottom: 96 };

export function WayfindingOverlay({ myRole }: { readonly myRole: PlayerRole }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  const wayfindingTargets = useMemo(
    () => (latestGameState ? describeWayfindingTargets(latestGameState, myRole) : []),
    [latestGameState, myRole],
  );
  const markerElementsByKey = useRef(new Map<string, HTMLDivElement>());
  const layerRef = useRef<HTMLDivElement>(null);
  // The animation loop reads the latest targets without restarting every snapshot.
  const wayfindingTargetsRef = useRef(wayfindingTargets);
  wayfindingTargetsRef.current = wayfindingTargets;

  useEffect(() => {
    let animationFrameHandle = 0;
    const positionMarkers = () => {
      const layerElement = layerRef.current;
      if (layerElement) {
        const screenWidth = layerElement.clientWidth;
        const screenHeight = layerElement.clientHeight;
        for (const wayfindingTarget of wayfindingTargetsRef.current) {
          const markerElement = markerElementsByKey.current.get(wayfindingTarget.targetKey);
          if (!markerElement) {
            continue;
          }
          const screenPosition =
            wayfindingTarget.target.kind === "character"
              ? {
                  ...characterHeadScreenPositions[wayfindingTarget.target.role],
                  // Characters are tracked a little above their head; the bar there covers it, so sit higher.
                  isInFrontOfCamera: true,
                }
              : wayfindingScreenPositions.get(wayfindingTarget.targetKey);
          if (!screenPosition) {
            markerElement.style.visibility = "hidden";
            continue;
          }
          placeMarker(markerElement, screenPosition, screenWidth, screenHeight, wayfindingTarget.target.kind === "character");
        }
      }
      animationFrameHandle = requestAnimationFrame(positionMarkers);
    };
    animationFrameHandle = requestAnimationFrame(positionMarkers);
    return () => cancelAnimationFrame(animationFrameHandle);
  }, []);

  return (
    <div ref={layerRef} className="ui-wayfinding-layer" data-testid="wayfinding-layer">
      {wayfindingTargets.map((wayfindingTarget) => (
        <WayfindingMarker
          key={wayfindingTarget.targetKey}
          label={wayfindingTarget.label}
          tone={wayfindingTarget.tone}
          markerRef={(markerElement) => {
            if (markerElement) {
              markerElementsByKey.current.set(wayfindingTarget.targetKey, markerElement);
            } else {
              markerElementsByKey.current.delete(wayfindingTarget.targetKey);
            }
          }}
        />
      ))}
    </div>
  );
}

function placeMarker(
  markerElement: HTMLDivElement,
  screenPosition: { readonly x: number; readonly y: number; readonly isInFrontOfCamera: boolean },
  screenWidth: number,
  screenHeight: number,
  isCharacterTarget: boolean,
) {
  const isOnScreen =
    screenPosition.isInFrontOfCamera &&
    screenPosition.x >= edgeInsetInPixels.horizontal &&
    screenPosition.x <= screenWidth - edgeInsetInPixels.horizontal &&
    screenPosition.y >= edgeInsetInPixels.top &&
    screenPosition.y <= screenHeight - edgeInsetInPixels.bottom;

  markerElement.style.visibility = "visible";
  if (isOnScreen) {
    // Characters already have a danger bar over their head when they're on screen; the edge arrow is what helps.
    if (isCharacterTarget) {
      markerElement.style.visibility = "hidden";
      return;
    }
    markerElement.dataset.offScreen = "false";
    markerElement.style.transform = `translate(${screenPosition.x}px, ${screenPosition.y}px) translate(-50%, -100%)`;
    return;
  }

  // Off-screen (or under the HUD): walk from the middle of the safe area towards the target until we hit its edge.
  const centreX = screenWidth / 2;
  const centreY = (edgeInsetInPixels.top + screenHeight - edgeInsetInPixels.bottom) / 2;
  // Behind the camera, the projection is mirrored; flip it so the arrow points the right way.
  const directionSign = screenPosition.isInFrontOfCamera ? 1 : -1;
  const directionX = (screenPosition.x - centreX) * directionSign;
  const directionY = (screenPosition.y - centreY) * directionSign;
  const halfInsetWidth = centreX - edgeInsetInPixels.horizontal;
  const halfInsetHeight = centreY - edgeInsetInPixels.top;
  const scaleToEdge = Math.min(
    directionX === 0 ? Number.POSITIVE_INFINITY : halfInsetWidth / Math.abs(directionX),
    directionY === 0 ? Number.POSITIVE_INFINITY : halfInsetHeight / Math.abs(directionY),
  );
  const edgeX = centreX + directionX * scaleToEdge;
  const edgeY = centreY + directionY * scaleToEdge;
  const angleTowardsTargetInDegrees = (Math.atan2(directionY, directionX) * 180) / Math.PI;
  markerElement.dataset.offScreen = "true";
  // The arrow points right at 0° and turns clockwise (screen y runs down), just like atan2 here.
  markerElement.style.setProperty("--ui-arrow-angle", `${angleTowardsTargetInDegrees}deg`);
  // Push it just past the chip, whichever way it faces: further for wide labels when pointing sideways.
  const halfChipWidth = markerElement.offsetWidth / 2;
  const halfChipHeight = markerElement.offsetHeight / 2;
  const angleInRadians = (angleTowardsTargetInDegrees * Math.PI) / 180;
  const distanceToChipEdge = Math.min(
    Math.abs(Math.cos(angleInRadians)) < 0.001 ? Number.POSITIVE_INFINITY : halfChipWidth / Math.abs(Math.cos(angleInRadians)),
    Math.abs(Math.sin(angleInRadians)) < 0.001 ? Number.POSITIVE_INFINITY : halfChipHeight / Math.abs(Math.sin(angleInRadians)),
  );
  markerElement.style.setProperty("--ui-arrow-distance", `${distanceToChipEdge + 4}px`);
  markerElement.style.transform = `translate(${edgeX}px, ${edgeY}px) translate(-50%, -50%)`;
}
