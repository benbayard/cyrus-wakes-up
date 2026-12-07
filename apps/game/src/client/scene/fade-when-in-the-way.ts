import type { Material } from "three";
import { liveMovementState } from "../state/game-client-store.ts";

/**
 * Tall things between your camera and your character (an interior wall, a full-size door)
 * fade to see-through, so you never lose sight of yourself behind them.
 *
 * Both follow cameras sit south of the player (larger z) looking north, so anything whose
 * south edge is south of the player, and roughly in line with them, is in the way.
 */

/** Faded walls and doors keep this much opacity: enough to still see where they are. */
const fadedOpacity = 0.22;
/** How quickly the fade eases in and out (per second). */
const fadeEasingRatePerSecond = 10;
/** Only things within this many metres east or west of the player can be in the camera's way. */
const sidewaysReachOfTheViewInMetres = 4.5;

/** Whether something whose south edge is at `southEdgeZ`, spanning `fromX`–`toX`, is between this phone's camera and its player. */
export function isInTheWayOfThisPhonesCamera(southEdgeZ: number, fromX: number, toX: number): boolean {
  const playerPosition = liveMovementState.localPlayerPosition;
  const isSouthOfThePlayer = southEdgeZ > playerPosition.z + 0.2;
  const sidewaysGap = Math.max(0, fromX - playerPosition.x, playerPosition.x - toX);
  return isSouthOfThePlayer && sidewaysGap < sidewaysReachOfTheViewInMetres;
}

/**
 * Eases a set of materials towards see-through (or back to solid). They must be this
 * object's own materials, not shared ones, or everything using them would fade too.
 */
export function easeMaterialsTowardsFade(
  materials: readonly Material[],
  shouldBeSeeThrough: boolean,
  secondsSinceLastFrame: number,
): void {
  const targetOpacity = shouldBeSeeThrough ? fadedOpacity : 1;
  const easingFraction = 1 - Math.exp(-fadeEasingRatePerSecond * Math.min(secondsSinceLastFrame, 0.1));
  for (const material of materials) {
    const nextOpacity = material.opacity + (targetOpacity - material.opacity) * easingFraction;
    material.opacity = Math.abs(nextOpacity - targetOpacity) < 0.01 ? targetOpacity : nextOpacity;
    // Fully solid things write depth as normal; see-through ones mustn't hide what's behind them.
    const isSolid = material.opacity >= 0.999;
    if (material.transparent === isSolid) {
      material.transparent = !isSolid;
      material.depthWrite = isSolid;
      material.needsUpdate = true;
    }
  }
}
