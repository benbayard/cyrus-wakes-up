import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, SphereGeometry, TorusGeometry } from "three";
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

export function ParentModel({ isCarryingCyrus = false }: { readonly isCarryingCyrus?: boolean }) {
  const upperBodyRef = useRef<Group>(null);
  const leftArmPivotRef = useRef<Group>(null);
  const rightArmPivotRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  // Each copy breathes at its own phase so two parents (gallery, replays) don't move in lockstep.
  const animationPhaseOffset = useMemo(() => Math.random() * 10, []);

  useFrame((frameState) => {
    const animationTimeInSeconds = frameState.clock.elapsedTime + animationPhaseOffset;
    const breathingWave = Math.sin(animationTimeInSeconds * 2.1);
    if (upperBodyRef.current) {
      upperBodyRef.current.position.y = breathingWave * 0.007;
    }
    if (headRef.current) {
      headRef.current.rotation.z = Math.sin(animationTimeInSeconds * 0.8) * 0.05;
    }
    const armSwayInRadians = Math.sin(animationTimeInSeconds * 1.3) * 0.05;
    const armForwardTiltInRadians = isCarryingCyrus ? carryingArmForwardTiltInRadians : armSwayInRadians;
    if (leftArmPivotRef.current) {
      leftArmPivotRef.current.rotation.x = armForwardTiltInRadians;
      leftArmPivotRef.current.rotation.z = isCarryingCyrus ? 0.2 : -0.1;
    }
    if (rightArmPivotRef.current) {
      rightArmPivotRef.current.rotation.x = isCarryingCyrus ? armForwardTiltInRadians : -armSwayInRadians;
      rightArmPivotRef.current.rotation.z = isCarryingCyrus ? -0.2 : 0.1;
    }
  });

  return (
    <group>
      {/* Sneakers, toes pointing forward (-z). */}
      {[-0.1, 0.1].map((sideOffset) => (
        <ToyBlock
          key={sideOffset}
          size={[0.12, 0.08, 0.26]}
          cornerRadius={0.035}
          position={[sideOffset, 0.04, -0.04]}
          color={shoeColor}
          castShadow
        />
      ))}
      {[-0.1, 0.1].map((sideOffset) => (
        <ToyCapsule key={sideOffset} radius={0.075} length={0.6} position={[sideOffset, 0.45, 0]} color={jeansColor} castShadow />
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
