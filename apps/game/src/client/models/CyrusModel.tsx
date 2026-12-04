import type { CyrusHeldActivity, CyrusQuickAction } from "@cyrus/shared/hud-view";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, TorusGeometry } from "three";
import {
  blendTowards,
  type CharacterActionState,
  type CyrusActionPose,
  getCyrusHeldActivityPose,
  getCyrusQuickActionPose,
  getQuickActionProgress,
  getQuickActionStrength,
} from "./action-poses.ts";
import { buildBlockLetterPieces } from "./block-letters.ts";
import { advanceStridePhase, type CharacterMotion, clampToUnitRange, easeTowards } from "./character-motion.ts";
import { LatheBodyPart, MittenHand, TaperedLimb } from "./character-shapes.tsx";
import { toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  getCachedGeometry,
  getToyMaterial,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCylinder,
} from "./toy-primitives.tsx";

/**
 * Cyrus, one year old: a chubby baby sitting up with his legs stuck out in front, in a
 * bright orange onesie with a big "1" on the tummy and a little party hat. He faces -z.
 *
 * Size: the head top is at ≈ 0.56 m (the hat adds ≈ 0.13 m), and the body is about
 * 0.36 m wide, inside the 0.28 m collision radius GameScene uses for him. The head is
 * deliberately huge (radius 0.135 m, a quarter of his height) because that's what makes
 * a toddler read as a toddler, even as a few dozen pixels on the parent's screen.
 *
 * Idle: a happy bounce, side-to-side wobble and arm flapping, all from one cheap useFrame.
 *
 * Crawling: he tips forward from the hips onto his hands and knees (shins flat on the floor
 * behind him, not up on his toes), lifts his bottom, and
 * moves opposite hand and knee together (left hand with right knee), with a bottom wiggle
 * and his head up to see where he's going. Like the parent's walk, the crawl cycles with
 * distance covered, so a gremlin sprint is a frantic scramble. Carried: legs dangle and kick.
 */

const onesieColor = "#ff7a3d";
const onesieTrimColor = "#ffd23f";
const babyHairColor = "#8a5a35";

/*
 * Side profiles ([distance from centre, height] from bottom to top) for his smooth body
 * parts (see character-shapes.tsx). The body's are relative to the torso pivot (his bottom),
 * the head's to the head's centre.
 */
const cyrusBodyProfile = [
  [0, -0.135],
  [0.09, -0.13],
  [0.145, -0.1],
  [0.168, -0.045],
  [0.165, 0.02],
  [0.155, 0.08],
  [0.14, 0.14],
  [0.12, 0.19],
  [0.09, 0.225],
  [0.05, 0.248],
  [0, 0.252],
] as const;
const cyrusCollarProfile = [
  [0, 0.222],
  [0.093, 0.222],
  [0.082, 0.245],
  [0, 0.245],
] as const;
const cyrusHeadProfile = [
  [0, -0.125],
  [0.06, -0.12],
  [0.105, -0.09],
  [0.132, -0.04],
  [0.138, 0.01],
  [0.134, 0.06],
  [0.115, 0.105],
  [0.075, 0.135],
  [0, 0.148],
] as const;

const babySmileGeometry = getCachedGeometry("babySmileArc", () => new TorusGeometry(0.5, 0.16, 4, 10, Math.PI));

/**
 * The tummy "1" faces -z (the way Cyrus looks). The letter builder writes for a +z
 * viewer, so mirror x and z to keep the 1 the right way round from the front.
 */
const tummyNumberOneGeometry = buildMergedColouredGeometry(
  buildBlockLetterPieces({
    character: "1",
    letterCentre: [0, 0, 0],
    pixelSizeInMetres: 0.028,
    pixelDepthInMetres: 0.02,
    color: onesieTrimColor,
  }).map((letterPiece) => ({
    ...letterPiece,
    centre: [-letterPiece.centre[0], letterPiece.centre[1], -letterPiece.centre[2]],
  })),
);

/** Extra states from the game worth showing on the character (all optional, all cheap). */
export interface CyrusMood {
  /** Squeezed-shut eyes, open crying mouth and tears. */
  readonly isCrying: boolean;
  /** A little green stink cloud drifting around his bottom. */
  readonly hasDirtyDiaper: boolean;
  /** "Gremlin roar": huge open mouth, both arms thrown up in the air. */
  readonly isRoaring: boolean;
}

const calmMood: CyrusMood = { isCrying: false, hasDirtyDiaper: false, isRoaring: false };
/** Arms rotated almost straight up (the arms hang down from the shoulder by default). */
const armsUpTiltInRadians = 2.7;

/** The torso tips forward around this point (his bottom) when he crawls. */
const torsoPivotPosition = [0, 0.14, 0.02] as const;
/** On hands and knees: how far forward the torso tips, and how much the bottom lifts. */
const crawlingTorsoTiltInRadians = 1.05;
const crawlingBottomLiftInMetres = 0.05;
/**
 * Legs: sitting, the whole leg points forward (both joints at 0). Crawling, the thigh points
 * straight down from the hip to a knee on the floor, and the shin lies flat behind it.
 */
const crawlingHipTiltInRadians = -Math.PI / 2;
const crawlingKneeBendInRadians = -Math.PI / 2;
/** Where the knee joint sits along the leg (forward of the hip, along -z when sitting). */
const thighLengthInMetres = 0.11;
/** One crawl cycle (both hands, both knees) covers this much floor. Babies take tiny "steps". */
const metresPerCrawlCycle = 0.42;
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
  const wholeBabyRef = useRef<Group>(null);
  const torsoPivotRef = useRef<Group>(null);
  const stinkCloudRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const leftArmPivotRef = useRef<Group>(null);
  const rightArmPivotRef = useRef<Group>(null);
  const leftLegPivotRef = useRef<Group>(null);
  const rightLegPivotRef = useRef<Group>(null);
  const leftKneeRef = useRef<Group>(null);
  const rightKneeRef = useRef<Group>(null);
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);
  const blendState = useRef({
    crawlAmount: 0,
    carriedAmount: 0,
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

    blend.crawlAmount = easeTowards(
      blend.crawlAmount,
      mood.isRoaring ? 0 : clampToUnitRange(speedInMetresPerSecond / fullCrawlSpeedInMetresPerSecond),
      9,
      secondsElapsed,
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
    const torsoTiltInRadians = crawlingTorsoTiltInRadians * crawlAmount;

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

    if (wholeBabyRef.current) {
      // Sitting: a small bounce on his bottom, like a baby bopping to music. Crawling: bottom up, a bob per step and a wiggle.
      const sittingBounce = Math.abs(Math.sin(animationTimeInSeconds * 3)) * 0.012 * sitAmount * (1 - carriedAmount);
      const crawlingBob = Math.abs(crawlWave) * 0.014 * crawlAmount;
      wholeBabyRef.current.position.y =
        sittingBounce + crawlingBottomLiftInMetres * crawlAmount + crawlingBob + withActions(0, (pose) => pose.hop);
      wholeBabyRef.current.rotation.z =
        Math.sin(animationTimeInSeconds * 1.6) * 0.06 * sitAmount +
        crawlWave * 0.08 * crawlAmount +
        withActions(0, (pose) => pose.shake);
    }
    if (torsoPivotRef.current) {
      torsoPivotRef.current.rotation.x = -torsoTiltInRadians - withActions(0, (pose) => pose.torsoLean);
      // The shoulders roll a little with each hand placed.
      torsoPivotRef.current.rotation.y = crawlWave * 0.1 * crawlAmount;
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(animationTimeInSeconds * 1.6 + 0.8) * 0.08 * sitAmount;
      // Crawling, the head tips back up against the torso's lean so he looks where he's going.
      headRef.current.rotation.x =
        Math.sin(animationTimeInSeconds * 0.9) * 0.05 * sitAmount +
        torsoTiltInRadians * 0.85 +
        Math.abs(crawlWave) * 0.05 * crawlAmount +
        withActions(0, (pose) => pose.headNod);
    }

    // Arms. Sitting: happy (or upset) flapping in front, or shaking up high while roaring.
    // Crawling: reaching down to the floor ahead, left and right taking turns.
    const armFlapInRadians = Math.sin(animationTimeInSeconds * (mood.isRoaring ? 14 : mood.isCrying ? 7 : 4)) * 0.25;
    const sittingArmTiltInRadians = mood.isRoaring ? armsUpTiltInRadians : 0.9;
    const crawlingArmTiltInRadians = crawlingTorsoTiltInRadians + 0.2;
    // Crawling, the arms stretch a little so the hands reach the floor (toy proportions: arms are short).
    const armStretch = 1 + 0.3 * crawlAmount;
    leftArmPivotRef.current?.scale.set(1, armStretch, 1);
    rightArmPivotRef.current?.scale.set(1, armStretch, 1);
    if (leftArmPivotRef.current) {
      leftArmPivotRef.current.rotation.x = withActions(
        (sittingArmTiltInRadians + armFlapInRadians) * sitAmount + (crawlingArmTiltInRadians + crawlWave * 0.45) * crawlAmount,
        (pose) => pose.leftArmForward,
      );
    }
    if (rightArmPivotRef.current) {
      rightArmPivotRef.current.rotation.x = withActions(
        (sittingArmTiltInRadians - armFlapInRadians) * sitAmount + (crawlingArmTiltInRadians - crawlWave * 0.45) * crawlAmount,
        (pose) => pose.rightArmForward,
      );
    }

    // Legs. Sitting: straight out in front. Crawling: down to the knees, each opposite its hand.
    // Carried: dangling, with happy little kicks.
    const danglingKickInRadians = Math.sin(animationTimeInSeconds * 6) * 0.3;
    for (const { legPivot, knee, sideSign } of [
      { legPivot: leftLegPivotRef.current, knee: leftKneeRef.current, sideSign: -1 },
      { legPivot: rightLegPivotRef.current, knee: rightKneeRef.current, sideSign: 1 },
    ]) {
      if (!legPivot || !knee) {
        continue;
      }
      // Each knee shuffles forward and back with the opposite hand; the shin lifts a touch as it comes forward.
      const crawlingLegSwingInRadians = -sideSign * crawlWave * 0.3;
      const shinLiftInRadians = Math.max(0, -sideSign * crawlWave) * 0.25;
      const notCarriedHipTilt = (crawlingHipTiltInRadians + crawlingLegSwingInRadians) * crawlAmount;
      const notCarriedKneeBend = (crawlingKneeBendInRadians - shinLiftInRadians) * crawlAmount;
      const carriedHipTilt = -1.15 + sideSign * danglingKickInRadians;
      const carriedKneeBend = -0.35 - sideSign * danglingKickInRadians * 0.5;
      legPivot.rotation.x = notCarriedHipTilt * (1 - carriedAmount) + carriedHipTilt * carriedAmount;
      knee.rotation.x = notCarriedKneeBend * (1 - carriedAmount) + carriedKneeBend * carriedAmount;
      legPivot.rotation.y = sideSign * -0.3 * (1 - crawlAmount * 0.7);
      // Crawling, the hips sit further back (behind the tipped-forward torso).
      legPivot.position.set(sideSign * (0.085 + 0.005 * crawlAmount), 0.065 + 0.06 * crawlAmount, -0.06 + 0.12 * crawlAmount);
    }

    if (stinkCloudRef.current) {
      stinkCloudRef.current.rotation.y = animationTimeInSeconds * 0.8;
      stinkCloudRef.current.position.y = 0.06 + Math.sin(animationTimeInSeconds * 2) * 0.03;
    }
  });

  const [torsoPivotX, torsoPivotY, torsoPivotZ] = torsoPivotPosition;
  return (
    <group ref={wholeBabyRef}>
      {/* Legs stick straight out in front (-z) when sitting, slightly splayed, with white socks. Thigh from the hip, shin from the knee. */}
      {[
        { legPivotRef: leftLegPivotRef, kneeRef: leftKneeRef, sideSign: -1 },
        { legPivotRef: rightLegPivotRef, kneeRef: rightKneeRef, sideSign: 1 },
      ].map(({ legPivotRef, kneeRef, sideSign }) => (
        <group key={sideSign} ref={legPivotRef} position={[sideSign * 0.085, 0.065, -0.06]} rotation={[0, sideSign * -0.3, 0]}>
          {/* Chubby tapered thigh and shin (limbs hang along -y, so turned to point forward along -z). */}
          <TaperedLimb
            topRadius={0.064}
            bottomRadius={0.056}
            length={thighLengthInMetres + 0.05}
            rotation={[Math.PI / 2, 0, 0]}
            color={onesieColor}
          />
          <group ref={kneeRef} position={[0, 0, -thighLengthInMetres]}>
            <TaperedLimb
              topRadius={0.056}
              bottomRadius={0.048}
              length={0.09}
              rotation={[Math.PI / 2, 0, 0]}
              color={onesieColor}
            />
            {/* A sock-covered foot, toes up. */}
            <ToyBall radius={0.05} stretch={[1, 1.1, 1.35]} position={[0, 0.012, -0.1]} color={toyPalette.white} />
          </group>
        </group>
      ))}

      {/* Everything above the legs tips forward around his bottom when he crawls. Positions are relative to that pivot. */}
      <group ref={torsoPivotRef} position={[torsoPivotX, torsoPivotY, torsoPivotZ]}>
        {/* One pear-shaped onesie: a wide nappy bottom, round tummy, little shoulders, up to the neck. */}
        <LatheBodyPart
          shapeName="cyrusBody"
          profile={cyrusBodyProfile}
          color={onesieColor}
          depthScale={0.9}
          position={[0, 0, -0.015]}
        />
        <MergedColouredMesh geometry={tummyNumberOneGeometry} position={[0, 0.12, -0.15]} />
        {/* Yellow trim round the neck of the onesie. */}
        <LatheBodyPart
          shapeName="cyrusCollar"
          profile={cyrusCollarProfile}
          color={onesieTrimColor}
          depthScale={0.9}
          position={[0, 0, -0.015]}
          castShadow={false}
        />

        {[
          { armPivotRef: leftArmPivotRef, sideSign: -1 as const },
          { armPivotRef: rightArmPivotRef, sideSign: 1 as const },
        ].map(({ armPivotRef, sideSign }) => (
          <group key={sideSign} ref={armPivotRef} position={[sideSign * 0.135, 0.19, -0.03]} rotation={[0.9, 0, sideSign * 0.35]}>
            {/* A short chubby sleeve and a mitten hand. */}
            <TaperedLimb topRadius={0.05} bottomRadius={0.042} length={0.13} color={onesieColor} />
            <MittenHand size={0.038} position={[0, -0.155, 0]} color={toyPalette.babySkin} thumbSide={sideSign === 1 ? -1 : 1} />
          </group>
        ))}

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
        <group ref={headRef} position={[0, 0.29, -0.03]}>
          {/* A big round baby head: full cheeks low down, a soft crown, a small chin. */}
          <LatheBodyPart shapeName="cyrusHead" profile={cyrusHeadProfile} color={toyPalette.babySkin} />
          {[-1, 1].map((sideSign) => (
            <ToyBall
              key={sideSign}
              radius={0.032}
              stretch={[0.6, 1, 0.9]}
              position={[sideSign * 0.132, 0, 0.01]}
              color={toyPalette.babySkin}
            />
          ))}
          {/* Big shiny eyes and rosy cheeks: the face is what sells "baby" at a distance. */}
          {[-1, 1].map((sideSign) => (
            <group key={sideSign}>
              {mood.isCrying ? (
                // Eyes squeezed shut, with a tear running down each cheek.
                <>
                  <ToyBlock
                    size={[0.04, 0.009, 0.01]}
                    position={[sideSign * 0.048, 0.015, -0.128]}
                    rotation={[0, 0, sideSign * 0.25]}
                    color={toyPalette.eyeDark}
                  />
                  <ToyBall
                    radius={0.014}
                    isTiny
                    stretch={[0.8, 1.4, 0.6]}
                    position={[sideSign * 0.06, -0.02, -0.122]}
                    color="#7cc8ff"
                    glowColor="#7cc8ff"
                    glowStrength={0.4}
                  />
                </>
              ) : (
                <>
                  <ToyBall radius={0.022} isTiny position={[sideSign * 0.048, 0.015, -0.12]} color={toyPalette.eyeDark} />
                  <ToyBall radius={0.007} isTiny position={[sideSign * 0.048 + 0.007, 0.024, -0.139]} color="#ffffff" />
                </>
              )}
              <ToyBall
                radius={0.03}
                isTiny
                stretch={[1, 0.75, 0.5]}
                position={[sideSign * 0.08, -0.03, -0.105]}
                color={toyPalette.cheekBlush}
              />
            </group>
          ))}
          {mood.isRoaring || mood.isCrying ? (
            // Wide open mouth: huge for the roar, a wailing oval for crying.
            <ToyBall
              radius={mood.isRoaring ? 0.045 : 0.03}
              stretch={mood.isRoaring ? [1.1, 1, 0.4] : [1, 0.8, 0.4]}
              position={[0, -0.055, -0.118]}
              color="#7a1f2b"
            />
          ) : (
            <mesh
              geometry={babySmileGeometry}
              material={getToyMaterial({ color: "#c2454f" })}
              position={[0, -0.045, -0.128]}
              rotation={[0, Math.PI, Math.PI]}
              scale={0.045}
            />
          )}
          {/* One curl of hair on top, a few more coming in. */}
          <ToyBall radius={0.03} isTiny position={[0, 0.13, -0.02]} color={babyHairColor} />
          <ToyBall radius={0.02} isTiny position={[0.025, 0.152, -0.04]} color={babyHairColor} />
          {/* Party hat, tilted at a jaunty angle. */}
          <group position={[-0.04, 0.12, 0.02]} rotation={[0.1, 0, 0.35]}>
            <ToyCylinder
              radius={0.058}
              topRadius={0.004}
              radialSegments={12}
              height={0.13}
              position={[0, 0.06, 0]}
              color={toyPalette.partyBlue}
            />
            <ToyCylinder radius={0.06} height={0.02} position={[0, -0.005, 0]} color={toyPalette.partyYellow} />
            <ToyBall radius={0.024} isTiny position={[0, 0.13, 0]} color={toyPalette.partyYellow} />
          </group>
        </group>
      </group>
    </group>
  );
}
