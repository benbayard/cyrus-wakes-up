import type { ParentHeldActivity, ParentQuickAction } from "@cyrus/shared/hud-view";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, SphereGeometry, TorusGeometry } from "three";
import {
  blendTowards,
  type CharacterActionState,
  getParentHeldActivityPose,
  getParentQuickActionPose,
  getQuickActionProgress,
  getQuickActionStrength,
  type ParentActionPose,
} from "./action-poses.ts";
import { advanceStridePhase, type CharacterMotion, clampToUnitRange, easeTowards } from "./character-motion.ts";
import { toyPalette } from "./model-palette-and-definitions.ts";
import { getCachedGeometry, getToyMaterial, ToyBall, ToyBlock, ToyCapsule, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The parent: a friendly, slightly cartoonish adult about 1.7 m tall (head top ≈ 1.67 m,
 * party hat pokes up to ≈ 1.85 m), facing -z like every character. Proportions are a bit
 * chunky (big head, short neck) so they read well from the high follow camera on a small
 * phone screen. The collision radius in GameScene is 0.25 m, so the shoulders and the
 * swinging hands stay inside about that width.
 *
 * Idle: a slow breathing bob of the upper body and a little arm sway. When carrying
 * Cyrus, both arms reach forward to hold him (he is drawn 0.3 m in front, see PlayerAvatar).
 *
 * Walking: the legs swing from the hips and bend at the knees, the arms swing the other
 * way, and the body bobs and leans into the walk. The legs cycle with distance covered
 * (one full left-right cycle per stride), so the feet keep pace with the ground at any
 * speed. Carrying shortens the stride and keeps the arms locked forward. Frazzled (low
 * sanity) slumps the shoulders and droops the head.
 */

const sweaterColor = "#4f7cd6";
const jeansColor = "#34466e";
const shoeColor = "#ff6b6b";
const hairColor = "#5b3a24";

/** Upper part of a sphere, used as a hair cap that leaves the face uncovered once tilted back. */
const hairCapGeometry = getCachedGeometry(
  "parentHairCap",
  () => new SphereGeometry(0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
);
/** Half a ring, flipped upside down below, makes a smile. */
const smileGeometry = getCachedGeometry("smileArc", () => new TorusGeometry(0.5, 0.12, 4, 10, Math.PI));

const shoulderHeightInMetres = 1.33;
const shoulderHalfWidthInMetres = 0.255;
const armHangingLengthInMetres = 0.42;
/** How far the arms tilt forward when holding Cyrus: enough that the hands wrap around his body in front. */
const carryingArmForwardTiltInRadians = 1.0;

/** The leg joints: hips just under the belt, knees halfway down. Heights are from the floor. */
const hipHeightInMetres = 0.78;
const kneeHeightInMetres = 0.44;
const hipHalfWidthInMetres = 0.1;

/** Walking: metres covered by one left step plus one right step, and how far the legs and arms swing at full stride. */
const metresPerWalkCycle = 1.25;
const fullStrideHipSwingInRadians = 0.55;
const fullStrideArmSwingInRadians = 0.5;
/** At this speed and above the stride is at full length; slower walks take shorter steps. */
const fullStrideSpeedInMetresPerSecond = 1.8;

export function ParentModel({
  isCarryingCyrus = false,
  isFrazzled = false,
  motion,
  actions,
}: {
  /** Arms forward to hold something (Cyrus or a loose item). */
  readonly isCarryingCyrus?: boolean;
  readonly isFrazzled?: boolean;
  /** How fast the parent is moving; without it they stand still. */
  readonly motion?: CharacterMotion;
  /** What they're doing with their hands (chopping, soothing, picking something up…). */
  readonly actions?: CharacterActionState;
}) {
  const wholeBodyRef = useRef<Group>(null);
  const upperBodyRef = useRef<Group>(null);
  const leftArmPivotRef = useRef<Group>(null);
  const rightArmPivotRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const leftHipRef = useRef<Group>(null);
  const rightHipRef = useRef<Group>(null);
  const leftKneeRef = useRef<Group>(null);
  const rightKneeRef = useRef<Group>(null);
  // Each copy breathes at its own phase so two parents (gallery, replays) don't move in lockstep.
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);
  // Blended amounts (0…1) and the stride clock, kept between frames.
  const blendState = useRef({
    walkAmount: 0,
    frazzledAmount: 0,
    carryAmount: 0,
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
    blend.carryAmount = easeTowards(blend.carryAmount, isCarryingCyrus ? 1 : 0, 8, secondsElapsed);
    blend.stridePhaseInRadians = advanceStridePhase(
      blend.stridePhaseInRadians,
      speedInMetresPerSecond,
      // Carrying (and frazzled shuffling) takes shorter, quicker steps.
      metresPerWalkCycle * (1 - blend.carryAmount * 0.25 - blend.frazzledAmount * 0.15),
      secondsElapsed,
    );

    const { walkAmount, frazzledAmount, carryAmount } = blend;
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

    // Legs: the left leg swings forward as the right swings back. Positive x-rotation moves a foot forward (-z).
    // Crouching: thighs swing forward and knees fold back, lowering the hips (the feet stay put).
    const hipSwingInRadians = strideWave * fullStrideHipSwingInRadians * strideAmplitude;
    if (leftHipRef.current && rightHipRef.current) {
      leftHipRef.current.rotation.x = hipSwingInRadians + crouch * 0.95;
      rightHipRef.current.rotation.x = -hipSwingInRadians + crouch * 0.95;
    }
    // Knees bend most while a leg swings through (lifting the foot), and stay a little soft while walking.
    const strideSwingDirection = Math.cos(blend.stridePhaseInRadians);
    if (leftKneeRef.current && rightKneeRef.current) {
      leftKneeRef.current.rotation.x = -(0.12 + Math.max(0, strideSwingDirection) * 0.75) * strideAmplitude - crouch * 1.7;
      rightKneeRef.current.rotation.x = -(0.12 + Math.max(0, -strideSwingDirection) * 0.75) * strideAmplitude - crouch * 1.7;
    }

    // The whole body bobs up twice per cycle (once per step) and leans into the walk.
    if (wholeBodyRef.current) {
      wholeBodyRef.current.position.y = -(1 - Math.abs(strideSwingDirection)) * 0.035 * strideAmplitude - crouch * 0.25;
      wholeBodyRef.current.rotation.x = -0.07 * walkAmount + carryAmount * 0.04 * walkAmount;
      wholeBodyRef.current.rotation.y = strideWave * 0.06 * strideAmplitude;
      wholeBodyRef.current.rotation.z = withActions(0, (pose) => pose.sideSway);
    }

    const breathingWave = Math.sin(animationTimeInSeconds * (2.1 + frazzledAmount * 1.2));
    if (upperBodyRef.current) {
      upperBodyRef.current.position.y = breathingWave * 0.007 - frazzledAmount * 0.03;
      // Frazzled: shoulders round forward. Working: bending over the counter.
      upperBodyRef.current.rotation.x = -frazzledAmount * 0.12 - upperBodyLean;
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(animationTimeInSeconds * 0.8) * 0.05 + withActions(0, (pose) => pose.headTilt);
      // Frazzled: the head hangs; walking: a little nod with each step. Bending over: look up a bit at the work.
      headRef.current.rotation.x = -frazzledAmount * 0.35 + Math.abs(strideWave) * 0.04 * strideAmplitude + upperBodyLean * 0.4;
    }

    // Arms: a gentle idle sway, a swing opposite the legs when walking, locked forward when carrying.
    const idleArmSwayInRadians = Math.sin(animationTimeInSeconds * 1.3) * 0.05 * (1 - walkAmount);
    const walkingArmSwingInRadians = -strideWave * fullStrideArmSwingInRadians * walkAmount * (1 - frazzledAmount * 0.6);
    const looseArmTiltInRadians = idleArmSwayInRadians + walkingArmSwingInRadians;
    const carryingArmTiltInRadians = carryingArmForwardTiltInRadians + strideWave * 0.05 * walkAmount;
    const baseLeftArmForward = looseArmTiltInRadians * (1 - carryAmount) + carryingArmTiltInRadians * carryAmount;
    const baseRightArmForward = -looseArmTiltInRadians * (1 - carryAmount) + carryingArmTiltInRadians * carryAmount;
    const baseArmOut = 0.1 * (1 - carryAmount) - 0.2 * carryAmount;
    // Hands full of baby: actions only move the body, the arms keep holding him.
    const armActionShare = 1 - carryAmount;
    const armWithActions = (baseValue: number, pick: (pose: ParentActionPose) => number) =>
      blendTowards(baseValue, withActions(baseValue, pick), armActionShare);
    if (leftArmPivotRef.current) {
      leftArmPivotRef.current.rotation.x = armWithActions(baseLeftArmForward, (pose) => pose.leftArmForward);
      // The left arm's "out" is negative z (it's on the -x side).
      leftArmPivotRef.current.rotation.z = -armWithActions(baseArmOut, (pose) => pose.leftArmOut);
    }
    if (rightArmPivotRef.current) {
      rightArmPivotRef.current.rotation.x = armWithActions(baseRightArmForward, (pose) => pose.rightArmForward);
      rightArmPivotRef.current.rotation.z = armWithActions(baseArmOut, (pose) => pose.rightArmOut);
    }
  });

  return (
    <group ref={wholeBodyRef}>
      {/* Legs: thigh from the hip, then shin and sneaker from the knee (toes pointing forward, -z). */}
      {[
        { hipRef: leftHipRef, kneeRef: leftKneeRef, sideSign: -1 },
        { hipRef: rightHipRef, kneeRef: rightKneeRef, sideSign: 1 },
      ].map(({ hipRef, kneeRef, sideSign }) => (
        <group key={sideSign} ref={hipRef} position={[sideSign * hipHalfWidthInMetres, hipHeightInMetres, 0]}>
          <ToyCapsule
            radius={0.078}
            length={0.24}
            position={[0, -(hipHeightInMetres - kneeHeightInMetres) / 2, 0]}
            color={jeansColor}
            castShadow
          />
          <group ref={kneeRef} position={[0, -(hipHeightInMetres - kneeHeightInMetres), 0]}>
            <ToyCapsule radius={0.072} length={0.26} position={[0, -0.18, 0]} color={jeansColor} castShadow />
            <ToyBlock
              size={[0.12, 0.08, 0.26]}
              cornerRadius={0.035}
              position={[0, -(kneeHeightInMetres - 0.04), -0.04]}
              color={shoeColor}
              castShadow
            />
          </group>
        </group>
      ))}
      <ToyBlock size={[0.38, 0.18, 0.24]} cornerRadius={0.07} position={[0, 0.83, 0]} color={jeansColor} castShadow />

      <group ref={upperBodyRef}>
        <ToyBlock size={[0.44, 0.52, 0.26]} cornerRadius={0.11} position={[0, 1.11, 0]} color={sweaterColor} castShadow />
        {/* A white collar so the head doesn't merge into the sweater from above. */}
        <ToyCylinder radius={0.085} height={0.04} position={[0, 1.37, 0]} color={toyPalette.white} />
        <ToyCylinder radius={0.05} height={0.1} position={[0, 1.41, 0]} color={toyPalette.skin} />

        <group ref={headRef} position={[0, 1.53, 0]}>
          <ToyBall radius={0.135} color={toyPalette.skin} castShadow />
          <mesh
            geometry={hairCapGeometry}
            material={getToyMaterial({ color: hairColor, roughness: 0.9 })}
            position={[0, 0.012, 0.012]}
            rotation={[0.55, 0, 0]}
            scale={0.29}
          />
          {/* Face on the -z side. */}
          {[-0.047, 0.047].map((sideOffset) => (
            <ToyBall key={sideOffset} radius={0.019} isTiny position={[sideOffset, 0.01, -0.124]} color={toyPalette.eyeDark} />
          ))}
          {[-0.08, 0.08].map((sideOffset) => (
            <ToyBall
              key={sideOffset}
              radius={0.026}
              isTiny
              stretch={[1, 0.7, 0.5]}
              position={[sideOffset, -0.035, -0.112]}
              color={toyPalette.cheekBlush}
            />
          ))}
          <ToyBall radius={0.02} isTiny position={[0, -0.02, -0.137]} color="#e8a985" />
          <mesh
            geometry={smileGeometry}
            material={getToyMaterial({ color: "#8a3b3b" })}
            position={[0, -0.05, -0.126]}
            rotation={[0, Math.PI, Math.PI]}
            scale={0.06}
          />
          {/* Party hat: it's a first-birthday party, everyone wears one. */}
          <group position={[0.03, 0.15, 0.01]} rotation={[0.15, 0, -0.25]}>
            <ToyCylinder
              radius={0.07}
              topRadius={0.004}
              radialSegments={12}
              height={0.18}
              position={[0, 0.07, 0]}
              color={toyPalette.partyPink}
            />
            <ToyCylinder radius={0.072} height={0.025} position={[0, -0.01, 0]} color={toyPalette.partyYellow} />
            <ToyBall radius={0.028} isTiny position={[0, 0.165, 0]} color={toyPalette.partyYellow} />
          </group>
        </group>

        {[
          { armPivotRef: leftArmPivotRef, sideSign: -1 },
          { armPivotRef: rightArmPivotRef, sideSign: 1 },
        ].map(({ armPivotRef, sideSign }) => (
          <group key={sideSign} ref={armPivotRef} position={[sideSign * shoulderHalfWidthInMetres, shoulderHeightInMetres, 0]}>
            <ToyBall radius={0.07} position={[0, -0.02, 0]} color={sweaterColor} />
            <ToyCapsule
              radius={0.055}
              length={armHangingLengthInMetres - 0.11}
              position={[0, -armHangingLengthInMetres / 2, 0]}
              color={sweaterColor}
              castShadow
            />
            <ToyBall radius={0.058} position={[0, -armHangingLengthInMetres - 0.02, 0]} color={toyPalette.skin} />
          </group>
        ))}
      </group>
    </group>
  );
}
