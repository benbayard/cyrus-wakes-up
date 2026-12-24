import type { CyrusHeldActivity, CyrusQuickAction } from "@cyrus/shared/hud-view";
import { createPortal, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { type Group, MathUtils, Vector3 } from "three";
import {
  blendTowards,
  type CharacterActionState,
  type CyrusActionPose,
  getCyrusHeldActivityPose,
  getCyrusQuickActionPose,
  getQuickActionProgress,
  getQuickActionStrength,
} from "./action-poses.ts";
import { CharacterHead } from "./CharacterHead.tsx";
import { advanceStridePhase, type CharacterMotion, clampToUnitRange, easeTowards } from "./character-motion.ts";
import { createCharacterRig } from "./character-rig.ts";

import { ToyBall } from "./toy-primitives.tsx";
/** Extra states from the game worth showing on the character (all optional, all cheap). */
export interface CyrusMood {
  /** Squeezed-shut eyes, open crying mouth and tears. */
  readonly isCrying: boolean;
  /** A little green stink cloud drifting around his bottom. */
  readonly hasDirtyDiaper: boolean;
  /** "Gremlin roar": huge open mouth, both arms thrown up in the air. */
  readonly isRoaring: boolean;
  readonly isSleeping?: boolean;
}

const calmMood: CyrusMood = { isCrying: false, hasDirtyDiaper: false, isRoaring: false };
const crawlingTorsoTiltInRadians = 1.466;
const shoulderOffset = new Vector3();

/** The pelvis first rises onto the heels, dips as the shins sweep outwards,
 * then rises again as the knees tuck underneath. Heights are in metres. */
function pelvisHeight(crawl: number) {
  const ontoHeels = MathUtils.smoothstep(crawl, 0.123, 0.315);
  const folding = MathUtils.smoothstep(crawl, 0.35, 0.47);
  const ontoKnees = MathUtils.smoothstep(crawl, 0.47, 0.98);
  return 0.082 + 0.042 * ontoHeels - 0.005 * folding + 0.066 * ontoKnees;
}

/** One crawl cycle (both hands, both knees) covers this much floor. Babies take tiny "steps". */
const metresPerCrawlCycle = 0.51;
/** Speed at which he's fully in crawling pose; slower shuffles blend between sitting and crawling. */
const fullCrawlSpeedInMetresPerSecond = 0.45;

export function CyrusModel({
  mood = calmMood,
  motion,
  isBeingCarried = false,
  actions,
}: {
  readonly mood?: CyrusMood;
  /** How fast he's moving; without it he sits still. */
  readonly motion?: CharacterMotion;
  /** In the parent's arms: no crawling, legs dangle. */
  readonly isBeingCarried?: boolean;
  /** What he's doing with his hands (reaching, chewing, yanking the vase down…). */
  readonly actions?: CharacterActionState;
}) {
  const rig = useMemo(() => createCharacterRig("baby"), []);
  const stinkCloudRef = useRef<Group>(null);
  useEffect(() => () => rig.mesh.skeleton.dispose(), [rig]);
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);
  const blendState = useRef({
    crawlAmount: 0,
    napAmount: mood.isSleeping ? 1 : 0,
    carriedAmount: isBeingCarried ? 1 : 0,
    crawlPhaseInRadians: 0,
    heldActivityAmount: 0,
    // Kept after the activity ends, so the pose eases out instead of snapping back.
    lastHeldActivity: null as CyrusHeldActivity | null,
  });

  useFrame((frameState, secondsSinceLastFrame) => {
    const secondsElapsed = Math.min(secondsSinceLastFrame, 0.1);
    const animationTimeInSeconds = frameState.clock.elapsedTime + animationPhaseOffset;
    const blend = blendState.current;
    const speedInMetresPerSecond = isBeingCarried ? 0 : (motion?.speedInMetresPerSecond ?? 0);

    // Roll up from a nap before pivoting onto the hands and knees.
    const wakingSpeed = speedInMetresPerSecond > 0 ? 4 : 1.45;
    blend.napAmount = clampToUnitRange(blend.napAmount + secondsElapsed * (mood.isSleeping ? 1.2 : -wakingSpeed));
    const nap = MathUtils.smoothstep(blend.napAmount, 0, 1);
    // Leave enough time for the knees to tuck even on an abrupt direction change.
    const targetCrawl = mood.isRoaring
      ? 0
      : (1 - nap) * clampToUnitRange(speedInMetresPerSecond / fullCrawlSpeedInMetresPerSecond);
    const maxChange = secondsElapsed * 4.8;
    blend.crawlAmount += MathUtils.clamp(
      easeTowards(0, targetCrawl - blend.crawlAmount, 11, secondsElapsed),
      -maxChange,
      maxChange,
    );
    blend.carriedAmount = easeTowards(blend.carriedAmount, isBeingCarried ? 1 : 0, 8, secondsElapsed);
    blend.crawlPhaseInRadians = advanceStridePhase(
      blend.crawlPhaseInRadians,
      speedInMetresPerSecond,
      metresPerCrawlCycle,
      secondsElapsed,
    );
    const { crawlAmount, carriedAmount } = blend;
    const sitAmount = 1 - crawlAmount;
    const crawlWave = Math.sin(blend.crawlPhaseInRadians);
    const transfer = Math.cos(blend.crawlPhaseInRadians);
    const stepping = MathUtils.smoothstep(crawlAmount, 0.68, 1);
    const tuck = Math.sin(crawlAmount * Math.PI) * (1 - carriedAmount);
    const torsoTiltInRadians = crawlingTorsoTiltInRadians * crawlAmount + 0.16 * tuck;

    // ── Actions: a held loop (chewing, struggling…) and/or a quick move (reach, yank…) on top ──
    const nowInSeconds = performance.now() / 1000;
    const heldActivity = (actions?.heldActivity ?? null) as CyrusHeldActivity | null;
    if (heldActivity) {
      blend.lastHeldActivity = heldActivity;
    }
    blend.heldActivityAmount = easeTowards(blend.heldActivityAmount, heldActivity ? 1 : 0, 9, secondsElapsed);
    const heldPose = blend.lastHeldActivity ? getCyrusHeldActivityPose(blend.lastHeldActivity, animationTimeInSeconds) : null;
    const heldStrength = heldPose ? blend.heldActivityAmount : 0;
    const quickAction = actions?.quickAction ?? null;
    const quickStrength = getQuickActionStrength(quickAction, nowInSeconds);
    const quickPose =
      quickAction && quickStrength > 0
        ? getCyrusQuickActionPose(quickAction.action as CyrusQuickAction, getQuickActionProgress(quickAction, nowInSeconds))
        : null;
    /** Mixes a pose value in: the held loop first, then the quick move on top of that. */
    const withActions = (baseValue: number, pick: (pose: CyrusActionPose) => number): number => {
      const withHeld = heldPose ? blendTowards(baseValue, pick(heldPose), heldStrength) : baseValue;
      return quickPose ? blendTowards(withHeld, pick(quickPose), quickStrength) : withHeld;
    };

    // The pelvis rolls between the planted knee and hand. Bend the spine around
    // the hips while counter-rotating the neck so he can still see ahead.
    const { pelvis, spine, neck } = rig;
    const seated = sitAmount * (1 - carriedAmount);
    const tilt = torsoTiltInRadians + withActions(0, (pose) => pose.torsoLean) * (1 - 0.74 * crawlAmount) - 1.57 * nap;
    const hipRoll = 0.51 * seated - 0.49 * crawlAmount + 1.06 * nap;
    const wiggle = Math.sin(animationTimeInSeconds * 1.7);
    const shake = withActions(0, (pose) => pose.shake);
    const hop = withActions(0, (pose) => pose.hop);
    // Settle on one side of the parent's chest with a little room to look around.
    pelvis.position.x = -0.078 * carriedAmount;
    pelvis.position.y =
      pelvisHeight(crawlAmount) +
      0.01 * carriedAmount +
      0.011 * transfer * transfer * stepping +
      0.11 * Math.abs(shake) +
      hop +
      0.043 * nap;
    pelvis.rotation.set(hipRoll, 0, 0.027 * wiggle * seated * (1 - nap) + 0.095 * transfer * stepping + shake);
    spine.rotation.set(
      -tilt - hipRoll,
      0.065 * crawlWave * stepping,
      0.034 * wiggle * seated - 0.1 * transfer * stepping + 0.075 * carriedAmount,
    );
    spine.position.y = 0.004 * Math.sin(animationTimeInSeconds * 3.4) * seated * (1 - nap);
    spine.position.z = 0.004 * Math.sin(animationTimeInSeconds * 2.7) * nap;
    neck.rotation.set(
      (0.115 + 0.05 * Math.sin(animationTimeInSeconds * 1.7)) * (1 - nap) +
        0.85 * torsoTiltInRadians +
        withActions(0, (pose) => pose.headNod),
      0.13 * Math.sin(animationTimeInSeconds * 0.86) * sitAmount * (1 - nap) - 0.24 * carriedAmount + 0.28 * nap,
      0.06 * Math.sin(animationTimeInSeconds * 1.6 + 0.8) * sitAmount,
    );

    const flap = Math.sin(animationTimeInSeconds * (mood.isRoaring ? 14 : mood.isCrying ? 7 : 3.7));
    const grasp = blend.lastHeldActivity === "chewing" || blend.lastHeldActivity === "grabbing" ? blend.heldActivityAmount : 0;
    // The hands land a little wider than the shoulders. Project the reach onto the sagittal plane.
    const armLength = (rig.size.arm + rig.size.forearm) * 0.001 * Math.cos(0.15);
    for (const { side, shoulder, elbow, wrist, hip, knee, ankle } of [rig.left, rig.right]) {
      const stride = -side * crawlWave;
      const lift = Math.max(0, -side * transfer) * stepping;
      const armSwing = mood.isRoaring ? 2.63 + 0.16 * flap : blendTowards(1.02 - side * 0.17 * flap, -0.028, nap);
      const forward = (0.045 + 0.31 * stride) * stepping;
      const reach = withActions(armSwing * sitAmount + torsoTiltInRadians + forward, (pose) =>
        side === -1 ? pose.leftArmForward : pose.rightArmForward,
      );

      // Solve for elbow flexion from shoulder height. The upper and lower arms
      // are nearly equal, so half the bend on each side keeps the palm planted.
      const shoulderHeight =
        pelvis.position.y -
        hop +
        shoulderOffset
          .copy(shoulder.position)
          .applyQuaternion(spine.quaternion)
          .add(spine.position)
          .applyQuaternion(pelvis.quaternion).y;
      const wristHeight = 0.0225 + 0.034 * lift;
      const extension = clampToUnitRange((shoulderHeight - wristHeight) / (armLength * Math.cos(forward)));
      const idleBend = blendTowards(0.57 - 0.18 * side * flap, 0.4, nap) * sitAmount + 0.55 * crawlAmount;
      const bend = blendTowards(idleBend, 2 * Math.acos(extension), stepping) + 0.54 * grasp;
      shoulder.rotation.set(
        reach - bend * 0.49,
        side * 0.19 * grasp,
        side * (0.49 * sitAmount + 0.15 * crawlAmount - 0.45 * grasp),
      );
      elbow.rotation.set(bend, 0, -side * (0.17 * sitAmount + 0.35 * grasp));
      wrist.rotation.set(
        0.1 * sitAmount + (1.47 - forward - 0.51 * bend) * crawlAmount,
        side * 1.51 * crawlAmount,
        side * 0.22 * sitAmount,
      );

      // Roll the thighs outward before folding the legs under. In the crawl
      // the knee leads with the opposite hand, counter-rotating the shin level.
      const kick = side * 0.31 * Math.sin(animationTimeInSeconds * 5.8);
      const thighSwing = -0.3 * stride * stepping;
      const heelSweep = tuck * sitAmount ** 3;
      hip.rotation.set(
        1.6 * seated - 0.14 * nap + 0.59 * heelSweep + (0.48 + kick) * carriedAmount + thighSwing - hipRoll,
        side * (1.04 + 0.46 * sitAmount) * tuck,
        side * (0.34 * seated + 0.09 + 0.47 * tuck),
        "XZY",
      );
      knee.rotation.x =
        -0.28 * seated -
        0.25 * nap +
        (-0.51 - kick * 0.5) * carriedAmount -
        1.42 * crawlAmount -
        thighSwing -
        0.76 * tuck +
        1.77 * heelSweep;
      ankle.rotation.x = 0.22 * seated - 0.31 * carriedAmount - 1.28 * crawlAmount;
    }
    if (stinkCloudRef.current) {
      stinkCloudRef.current.rotation.y = animationTimeInSeconds * 0.8;
      stinkCloudRef.current.position.y = 0.17 + Math.sin(animationTimeInSeconds * 2) * 0.03;
    }
  });
  return (
    <group>
      <primitive object={rig.mesh} dispose={null} />
      {createPortal(
        <group position={[0, rig.size.head / 1000, -0.016]}>
          <CharacterHead
            age="baby"
            sleeping={mood.isSleeping ?? false}
            actions={actions}
            carrying={isBeingCarried}
            mood={mood.isCrying ? "crying" : mood.isRoaring ? "roaring" : "neutral"}
          />
        </group>,
        rig.neck,
      )}
      {mood.hasDirtyDiaper && (
        // Three wobbly see-through green puffs circling behind him: unmistakably "stinky".
        <group ref={stinkCloudRef} position={[0, 0.06, 0.1]}>
          {[0, 2.1, 4.2].map((puffAngle) => (
            <ToyBall
              key={puffAngle}
              radius={0.06}
              position={[Math.cos(puffAngle) * 0.12, Math.sin(puffAngle * 2) * 0.04, Math.sin(puffAngle) * 0.12]}
              color="#8fd14f"
              glowColor="#8fd14f"
              glowStrength={0.3}
              opacity={0.55}
            />
          ))}
        </group>
      )}
    </group>
  );
}
