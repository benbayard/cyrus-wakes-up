import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, TorusGeometry } from "three";
import { buildBlockLetterPieces } from "./block-letters.ts";
import { toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  getCachedGeometry,
  getToyMaterial,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCapsule,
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
 */

const onesieColor = "#ff7a3d";
const onesieTrimColor = "#ffd23f";
const babyHairColor = "#8a5a35";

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

export function CyrusModel({ mood = calmMood }: { readonly mood?: CyrusMood }) {
  const wholeBabyRef = useRef<Group>(null);
  const stinkCloudRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const leftArmPivotRef = useRef<Group>(null);
  const rightArmPivotRef = useRef<Group>(null);
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);

  useFrame((frameState) => {
    const animationTimeInSeconds = frameState.clock.elapsedTime + animationPhaseOffset;
    if (wholeBabyRef.current) {
      // A small bounce on his bottom, like a baby bopping to music.
      wholeBabyRef.current.position.y = Math.abs(Math.sin(animationTimeInSeconds * 3)) * 0.012;
      wholeBabyRef.current.rotation.z = Math.sin(animationTimeInSeconds * 1.6) * 0.06;
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(animationTimeInSeconds * 1.6 + 0.8) * 0.08;
      headRef.current.rotation.x = Math.sin(animationTimeInSeconds * 0.9) * 0.05;
    }
    // Roaring: arms shake up high, fast. Otherwise: happy (or upset) flapping in front of him.
    const armFlapInRadians = Math.sin(animationTimeInSeconds * (mood.isRoaring ? 14 : mood.isCrying ? 7 : 4)) * 0.25;
    const armRestingTiltInRadians = mood.isRoaring ? armsUpTiltInRadians : 0.9;
    if (leftArmPivotRef.current) {
      leftArmPivotRef.current.rotation.x = armRestingTiltInRadians + armFlapInRadians;
    }
    if (rightArmPivotRef.current) {
      rightArmPivotRef.current.rotation.x = armRestingTiltInRadians - armFlapInRadians;
    }
    if (stinkCloudRef.current) {
      stinkCloudRef.current.rotation.y = animationTimeInSeconds * 0.8;
      stinkCloudRef.current.position.y = 0.2 + Math.sin(animationTimeInSeconds * 2) * 0.03;
    }
  });

  return (
    <group ref={wholeBabyRef}>
      {/* Round nappy bottom and tummy: two overlapping balls make the classic baby pear shape. */}
      <ToyBall radius={0.165} stretch={[1.1, 0.85, 1.05]} position={[0, 0.14, 0.01]} color={onesieColor} castShadow />
      <ToyBall radius={0.135} stretch={[1, 1.05, 0.95]} position={[0, 0.27, -0.005]} color={onesieColor} castShadow />
      <MergedColouredMesh geometry={tummyNumberOneGeometry} position={[0, 0.26, -0.12]} />
      <ToyCylinder radius={0.075} height={0.03} position={[0, 0.375, 0]} color={onesieTrimColor} />

      {/* Legs stick straight out in front (-z), slightly splayed, with white socks. */}
      {[-1, 1].map((sideSign) => (
        <group key={sideSign} position={[sideSign * 0.085, 0.065, -0.06]} rotation={[0, sideSign * -0.3, 0]}>
          <ToyCapsule
            radius={0.058}
            length={0.12}
            position={[0, 0, -0.08]}
            rotation={[Math.PI / 2, 0, 0]}
            color={onesieColor}
            castShadow
          />
          <ToyBall radius={0.055} stretch={[1, 1.05, 1.3]} position={[0, 0.01, -0.2]} color={toyPalette.white} />
        </group>
      ))}

      {[
        { armPivotRef: leftArmPivotRef, sideSign: -1 },
        { armPivotRef: rightArmPivotRef, sideSign: 1 },
      ].map(({ armPivotRef, sideSign }) => (
        <group key={sideSign} ref={armPivotRef} position={[sideSign * 0.135, 0.33, -0.01]} rotation={[0.9, 0, sideSign * 0.35]}>
          <ToyCapsule radius={0.045} length={0.09} position={[0, -0.08, 0]} color={onesieColor} />
          <ToyBall radius={0.046} position={[0, -0.16, 0]} color={toyPalette.babySkin} />
        </group>
      ))}

      {mood.hasDirtyDiaper && (
        // Three wobbly see-through green puffs circling behind him: unmistakably "stinky".
        <group ref={stinkCloudRef} position={[0, 0.2, 0.12]}>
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
      <group ref={headRef} position={[0, 0.43, -0.01]}>
        <ToyBall radius={0.135} color={toyPalette.babySkin} castShadow />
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
  );
}
