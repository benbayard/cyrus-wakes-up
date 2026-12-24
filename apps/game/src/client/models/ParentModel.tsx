import type { ParentHeldActivity, ParentQuickAction } from "@cyrus/shared/hud-view";
import { createPortal, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";

import {
  blendTowards,
  type CharacterActionState,
  getParentHeldActivityPose,
  getParentQuickActionPose,
  getQuickActionProgress,
  getQuickActionStrength,
  type ParentActionPose,
} from "./action-poses.ts";
import { CharacterHead } from "./CharacterHead.tsx";
import { advanceStridePhase, type CharacterMotion, clampToUnitRange, easeTowards } from "./character-motion.ts";
import { createCharacterRig } from "./character-rig.ts";
import { createParentGait } from "./parent-gait.ts";

/** Walking: metres covered by one left step plus one right step, and how far the arms swing at full stride. */
const metresPerWalkCycle = 1.25;
const fullStrideArmSwingInRadians = 0.5;
/** At this speed the arms reach their full swing. */
const fullStrideSpeedInMetresPerSecond = 1.8;

export function ParentModel({
  isCarryingCyrus = false,
  isHoldingItem = false,
  isFrazzled = false,
  motion,
  actions,
}: {
  /** Cradle Cyrus on one hip. Loose items alone are held in the centre. */
  readonly isCarryingCyrus?: boolean;
  readonly isHoldingItem?: boolean;
  readonly isFrazzled?: boolean;
  /** How fast the parent is moving; without it they stand still. */
  readonly motion?: CharacterMotion;
  /** What they're doing with their hands (chopping, soothing, picking something up…). */
  readonly actions?: CharacterActionState;
}) {
  const rig = useMemo(() => createCharacterRig("adult"), []);
  useEffect(() => () => rig.mesh.skeleton.dispose(), [rig]);
  const poseLegs = useMemo(() => createParentGait(rig), [rig]);
  // Each copy breathes at its own phase so two parents (gallery, replays) don't move in lockstep.
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);
  // Blended amounts (0…1) and the stride clock, kept between frames.
  const blendState = useRef({
    walkAmount: 0,
    frazzledAmount: 0,
    carryAmount: isCarryingCyrus || isHoldingItem ? 1 : 0,
    cradleAmount: isCarryingCyrus ? 1 : 0,
    stridePhaseInRadians: 0,
    heldActivityAmount: 0,
    // Kept after the hold ends, so the pose can ease out instead of snapping back.
    lastHeldActivity: null as ParentHeldActivity | null,
  });

  useFrame((frameState, secondsSinceLastFrame) => {
    const secondsElapsed = Math.min(secondsSinceLastFrame, 0.1);
    const animationTimeInSeconds = frameState.clock.elapsedTime + animationPhaseOffset;
    const blend = blendState.current;
    const speedInMetresPerSecond = motion?.speedInMetresPerSecond ?? 0;

    blend.walkAmount = easeTowards(
      blend.walkAmount,
      clampToUnitRange(speedInMetresPerSecond / fullStrideSpeedInMetresPerSecond),
      10,
      secondsElapsed,
    );
    blend.frazzledAmount = easeTowards(blend.frazzledAmount, isFrazzled ? 1 : 0, 3, secondsElapsed);
    blend.carryAmount = easeTowards(blend.carryAmount, isCarryingCyrus || isHoldingItem ? 1 : 0, 8, secondsElapsed);
    blend.cradleAmount = easeTowards(blend.cradleAmount, isCarryingCyrus ? 1 : 0, 8, secondsElapsed);
    // Carrying (and frazzled shuffling) takes shorter, quicker steps.
    const cycleLength = metresPerWalkCycle * (1 - blend.carryAmount * 0.25 - blend.frazzledAmount * 0.15);
    // Start each walk with both feet under the hips. A stopped phase at full
    // extension would otherwise pull the feet apart on the next joystick touch.
    if (speedInMetresPerSecond < 0.005 && blend.walkAmount < 0.015) {
      blend.stridePhaseInRadians = 0;
    }
    blend.stridePhaseInRadians = advanceStridePhase(
      blend.stridePhaseInRadians,
      speedInMetresPerSecond,
      cycleLength,
      secondsElapsed,
    );

    const { walkAmount, frazzledAmount, carryAmount, cradleAmount } = blend;
    const strideWave = Math.sin(blend.stridePhaseInRadians);
    const strideAmplitude = walkAmount * (1 - carryAmount * 0.35 - frazzledAmount * 0.3);

    // ── Actions: a held loop (chopping, soothing…) and/or a quick move (crouch and pick up…) ──
    const nowInSeconds = performance.now() / 1000;
    const heldActivity = (actions?.heldActivity ?? null) as ParentHeldActivity | null;
    if (heldActivity) {
      blend.lastHeldActivity = heldActivity;
    }
    blend.heldActivityAmount = easeTowards(blend.heldActivityAmount, heldActivity ? 1 : 0, 9, secondsElapsed);
    const heldPose = blend.lastHeldActivity ? getParentHeldActivityPose(blend.lastHeldActivity, animationTimeInSeconds) : null;
    const heldStrength = heldPose ? blend.heldActivityAmount : 0;
    const quickAction = actions?.quickAction ?? null;
    const quickStrength = getQuickActionStrength(quickAction, nowInSeconds);
    const quickPose =
      quickAction && quickStrength > 0
        ? getParentQuickActionPose(quickAction.action as ParentQuickAction, getQuickActionProgress(quickAction, nowInSeconds))
        : null;
    /** Mixes a pose value in: the held loop first, then the quick move on top of that. */
    const withActions = (baseValue: number, pick: (pose: ParentActionPose) => number): number => {
      const withHeld = heldPose ? blendTowards(baseValue, pick(heldPose), heldStrength) : baseValue;
      return quickPose ? blendTowards(withHeld, pick(quickPose), quickStrength) : withHeld;
    };
    const crouch = withActions(0, (pose) => pose.crouch);
    const upperBodyLean = withActions(0, (pose) => pose.upperBodyLean);

    // Opposite shoulder and hip lead each step. Rotate from the waist, so a
    // reach over the counter does not move the feet or pull the torso off the jeans.
    const { pelvis, spine, neck } = rig;
    const strideDirection = Math.cos(blend.stridePhaseInRadians);
    const breathing = Math.sin(animationTimeInSeconds * (2.1 + frazzledAmount * 1.2));
    const sway = withActions(0, (pose) => pose.sideSway);
    // Keep the cradle steady as the hips move underneath it.
    const shoulderMotion = 1 - 0.8 * cradleAmount;
    const lean = upperBodyLean + (0.12 * frazzledAmount + 0.085 * walkAmount) * shoulderMotion;
    // Let the trailing foot settle as speed falls, without waiting for the
    // upper-body motion to ease all the way to rest.
    const stepAmount = Math.min(walkAmount, speedInMetresPerSecond / fullStrideSpeedInMetresPerSecond);
    poseLegs(blend.stridePhaseInRadians, cycleLength, stepAmount, strideAmplitude, crouch);
    const hipTilt = pelvis.rotation.x;
    spine.position.y = 0.005 * breathing - 0.018 * frazzledAmount;
    spine.rotation.set(
      -lean - hipTilt,
      0.18 * strideWave * strideAmplitude * shoulderMotion,
      sway - 0.04 * strideDirection * strideAmplitude,
    );
    neck.rotation.set(
      0.03 - 0.25 * frazzledAmount + 0.43 * upperBodyLean - 0.17 * carryAmount + 0.024 * breathing,
      0.1 * Math.sin(animationTimeInSeconds * 0.7) * (1 - walkAmount) + 0.12 * cradleAmount,
      0.03 * Math.sin(animationTimeInSeconds * 0.8) + withActions(0, (pose) => pose.headTilt) - 0.13 * cradleAmount,
    );

    for (const { side, shoulder, elbow, wrist } of [rig.left, rig.right]) {
      const swing = -side * strideWave;
      const wave = side * 0.05 * Math.sin(animationTimeInSeconds * 1.35) * (1 - walkAmount);
      const relaxed = wave - swing * fullStrideArmSwingInRadians * strideAmplitude;
      const forward = withActions(relaxed, (pose) => (side === -1 ? pose.leftArmForward : pose.rightArmForward));
      const out = withActions(0.15, (pose) => (side === -1 ? pose.leftArmOut : pose.rightArmOut));
      const bend = 0.26 + 0.36 * walkAmount + 0.15 * frazzledAmount + 0.26 * blend.heldActivityAmount;
      // Elbows point down while carrying. The forearms wrap forwards and
      // inwards, leaving a cradle between the wrists and the chest.
      const extraReach = side === 1 ? 0.21 * cradleAmount : 0;
      shoulder.rotation.set(
        blendTowards(forward - 0.47 * bend, 0.28, carryAmount) + extraReach,
        side * 0.12,
        side * blendTowards(out, 0.055, carryAmount) - 0.215 * cradleAmount,
      );
      elbow.rotation.set(blendTowards(bend, 1.22, carryAmount) - extraReach, 0, -side * blendTowards(0.12, 0.21, carryAmount));
      wrist.rotation.set(0.07, 0, -side * carryAmount * 0.36);
    }
  });
  return (
    <>
      <primitive object={rig.mesh} dispose={null} />
      {createPortal(
        <group position={[0, rig.size.head / 1000, -0.012]}>
          <CharacterHead age="adult" actions={actions} carrying={isCarryingCyrus} mood={isFrazzled ? "tired" : "neutral"} />
        </group>,
        rig.neck,
      )}
    </>
  );
}
