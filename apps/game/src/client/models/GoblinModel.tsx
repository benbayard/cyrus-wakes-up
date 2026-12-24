import type { RefObject } from "react";
import type { Group } from "three";
import { type BodyProfile, LatheBodyPart, MittenHand, TaperedLimb } from "./character-shapes.tsx";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The goblin that keeps the apartment messy: a knee-high green imp with big pointed ears,
 * round yellow eyes, a cheeky grin, a lumpy sack of junk on its back, and a dented trash-can
 * lid worn as a hat (it lives in the kitchen trash can). It faces -z, like the players.
 *
 * Its legs and arms hang from pivot groups the scene swings as it scurries (see
 * GoblinInScene); everything else is fixed.
 */

const goblinColors = {
  skin: "#7cad4f",
  skinShade: "#5f8f3a",
  tunic: "#8a5a3b",
  belt: "#4c3424",
  eyeWhite: "#ffe680",
  pupil: "#1d1a2b",
  mouth: "#3b1f2b",
  tooth: "#fffdf2",
  sack: "#b48a5a",
  sackTie: "#6d4c2f",
  lid: "#9aa3ad",
  lidDark: "#6f7882",
} as const;

/** Pear-shaped torso: wider at the tummy, narrow at the neck (radius, height), bottom to top. */
const goblinBodyProfile: BodyProfile = [
  [0.0, 0.12],
  [0.085, 0.13],
  [0.115, 0.18],
  [0.12, 0.24],
  [0.1, 0.31],
  [0.065, 0.36],
  [0.0, 0.375],
];

/** A ragged brown tunic over the lower half. */
const goblinTunicProfile: BodyProfile = [
  [0.0, 0.115],
  [0.095, 0.12],
  [0.124, 0.18],
  [0.124, 0.235],
  [0.0, 0.24],
];

export interface GoblinLimbPivots {
  readonly leftLeg: RefObject<Group | null>;
  readonly rightLeg: RefObject<Group | null>;
  readonly leftArm: RefObject<Group | null>;
  readonly rightArm: RefObject<Group | null>;
}

export function GoblinModel(props: { readonly limbPivots?: GoblinLimbPivots }) {
  const { limbPivots } = props;
  return (
    <group>
      {/* Legs: short and bandy, swinging from the hips. */}
      {([-1, 1] as const).map((sideSign) => (
        <group
          key={`leg${sideSign}`}
          ref={(sideSign === -1 ? limbPivots?.leftLeg : limbPivots?.rightLeg) ?? null}
          position={[sideSign * 0.055, 0.14, 0]}
        >
          <TaperedLimb topRadius={0.034} bottomRadius={0.026} length={0.11} color={goblinColors.skinShade} />
          {/* Big flat feet, toes pointing forward. */}
          <ToyBall radius={0.04} stretch={[1, 0.45, 1.5]} position={[0, -0.12, -0.02]} color={goblinColors.skin} castShadow />
        </group>
      ))}

      <LatheBodyPart shapeName="goblinBody" profile={goblinBodyProfile} color={goblinColors.skin} depthScale={0.85} />
      <LatheBodyPart
        shapeName="goblinTunic"
        profile={goblinTunicProfile}
        color={goblinColors.tunic}
        depthScale={0.88}
        castShadow={false}
      />
      <ToyCylinder radius={0.118} height={0.025} stretchAlongZ={0.88} position={[0, 0.215, 0]} color={goblinColors.belt} />

      {/* Arms: long and gangly for its size, swinging opposite the legs. */}
      {([-1, 1] as const).map((sideSign) => (
        <group
          key={`arm${sideSign}`}
          ref={(sideSign === -1 ? limbPivots?.leftArm : limbPivots?.rightArm) ?? null}
          position={[sideSign * 0.105, 0.33, 0]}
        >
          <group rotation={[0, 0, sideSign * 0.25]}>
            <TaperedLimb topRadius={0.026} bottomRadius={0.02} length={0.14} color={goblinColors.skin} />
            <MittenHand size={0.032} color={goblinColors.skin} position={[0, -0.16, 0]} thumbSide={sideSign === -1 ? 1 : -1} />
          </group>
        </group>
      ))}

      {/* The sack of junk on its back, tied at the top. */}
      <ToyBall radius={0.1} stretch={[1, 1.1, 0.85]} position={[0, 0.3, 0.13]} color={goblinColors.sack} castShadow />
      <ToyBall radius={0.035} stretch={[1, 0.6, 1]} position={[0, 0.41, 0.13]} color={goblinColors.sackTie} />

      {/* Head: big for its body, a little wider than tall. */}
      <group position={[0, 0.48, 0]}>
        <ToyBall radius={0.125} stretch={[1.12, 0.95, 1]} color={goblinColors.skin} castShadow />
        {/* Pointed ears sticking out sideways and a little up. */}
        {([-1, 1] as const).map((sideSign) => (
          <ToyCylinder
            key={`ear${sideSign}`}
            radius={0.045}
            topRadius={0.004}
            height={0.17}
            stretchAlongZ={0.45}
            position={[sideSign * 0.19, 0.035, 0.01]}
            rotation={[0, 0, sideSign * -1.25]}
            color={goblinColors.skin}
          />
        ))}
        {/* Round yellow eyes with big pupils, looking slightly up and sideways (up to something). */}
        {([-1, 1] as const).map((sideSign) => (
          <group key={`eye${sideSign}`} position={[sideSign * 0.052, 0.025, -0.105]}>
            <ToyBall radius={0.036} color={goblinColors.eyeWhite} />
            <ToyBall radius={0.018} position={[sideSign * 0.006, 0.006, -0.026]} color={goblinColors.pupil} isTiny />
          </group>
        ))}
        {/* A long pointy nose. */}
        <ToyBall radius={0.028} stretch={[0.8, 0.8, 1.6]} position={[0, -0.01, -0.13]} color={goblinColors.skinShade} />
        {/* A wide grin with two crooked teeth. */}
        <ToyBlock size={[0.1, 0.018, 0.02]} cornerRadius={0.008} position={[0, -0.058, -0.112]} color={goblinColors.mouth} />
        <ToyBlock size={[0.018, 0.02, 0.01]} position={[-0.02, -0.066, -0.122]} color={goblinColors.tooth} />
        <ToyBlock size={[0.016, 0.017, 0.01]} position={[0.024, -0.065, -0.122]} color={goblinColors.tooth} />
        {/* Its hat: a dented trash-can lid, worn at a jaunty angle, with its handle on top. */}
        <group position={[0.015, 0.105, 0]} rotation={[0.12, 0, -0.18]}>
          <ToyCylinder
            radius={0.12}
            topRadius={0.09}
            height={0.035}
            color={goblinColors.lid}
            metalness={0.4}
            roughness={0.45}
            castShadow
          />
          <ToyBlock size={[0.07, 0.022, 0.022]} cornerRadius={0.008} position={[0, 0.03, 0]} color={goblinColors.lidDark} />
        </group>
      </group>
    </group>
  );
}
