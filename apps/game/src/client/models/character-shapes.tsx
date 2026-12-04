import { type BufferGeometry, LatheGeometry, Vector2, type Vector3Tuple } from "three";
import { getCachedGeometry, getToyMaterial } from "./toy-primitives.tsx";

const atTheOrigin: Vector3Tuple = [0, 0, 0];
const notRotated: Vector3Tuple = [0, 0, 0];

/**
 * Smooth, single-piece body shapes for the characters.
 *
 * The furniture is happy being built from blocks and balls, but people built that way look
 * like bubble wrap (a ball at every joint, a ball for a hand). These shapes are each one
 * continuous surface: a torso turned on a lathe from a side profile (hips, waist, chest,
 * sloping shoulders, neck), limbs that taper from shoulder to wrist with rounded ends that
 * tuck into the body, mitten hands, and heads with a jaw and a crown instead of a sphere.
 *
 * Everything is cached by its measurements, like the rest of the toy kit, so two copies of
 * a character share their geometry.
 */

/** A side profile: [distance from the centre line, height] pairs from bottom to top. */
export type BodyProfile = readonly (readonly [number, number])[];

/**
 * Around the body: enough segments that the silhouette reads as smooth at game-camera
 * distance, few enough to stay cheap (the end-to-end tests render in software, where every
 * vertex counts, and characters are drawn twice: shadow map and screen).
 */
const aroundTheBodySegments = 14;

function buildLatheShape(profile: BodyProfile): BufferGeometry {
  const latheGeometry = new LatheGeometry(
    profile.map(([radius, height]) => new Vector2(radius, height)),
    aroundTheBodySegments,
  );
  latheGeometry.computeVertexNormals();
  return latheGeometry;
}

/**
 * A body part turned from a side profile (torso, hips, head). `depthScale` squashes it
 * front-to-back, because people are wider than they are deep.
 */
export function LatheBodyPart({
  shapeName,
  profile,
  color,
  depthScale = 1,
  position = atTheOrigin,
  castShadow = true,
}: {
  /** A unique name for this profile, used to share the geometry between copies. */
  readonly shapeName: string;
  readonly profile: BodyProfile;
  readonly color: string;
  readonly depthScale?: number;
  readonly position?: Vector3Tuple;
  readonly castShadow?: boolean;
}) {
  const geometry = getCachedGeometry(`lathe:${shapeName}`, () => buildLatheShape(profile));
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial({ color, roughness: 0.75 })}
      position={position}
      scale={[1, 1, depthScale]}
      castShadow={castShadow}
      receiveShadow
    />
  );
}

/** How many points describe each rounded end of a limb. */
const limbEndSegments = 3;

/**
 * The side profile of a limb hanging straight down from y = 0 to y = -length: a rounded
 * top of `topRadius`, a straight taper, and a rounded bottom of `bottomRadius`.
 */
function buildTaperedLimbProfile(topRadius: number, bottomRadius: number, length: number): BodyProfile {
  const profile: [number, number][] = [];
  const bottomCentreHeight = -length + bottomRadius;
  const topCentreHeight = -topRadius;
  // Bottom end: from the very tip, round up to the widest point.
  for (let step = 0; step <= limbEndSegments; step += 1) {
    const angle = (step / limbEndSegments) * (Math.PI / 2);
    profile.push([Math.sin(angle) * bottomRadius, bottomCentreHeight - Math.cos(angle) * bottomRadius]);
  }
  // Top end: from the widest point, round over to the top.
  for (let step = 0; step <= limbEndSegments; step += 1) {
    const angle = (step / limbEndSegments) * (Math.PI / 2);
    profile.push([Math.cos(angle) * topRadius, topCentreHeight + Math.sin(angle) * topRadius]);
  }
  return profile;
}

/**
 * An arm or leg segment hanging down (-y) from its joint at the group's origin, thicker
 * at the top. One smooth piece, so there's no ball showing at the shoulder or knee.
 */
export function TaperedLimb({
  topRadius,
  bottomRadius,
  length,
  color,
  position = atTheOrigin,
  rotation = notRotated,
  castShadow = true,
}: {
  readonly topRadius: number;
  readonly bottomRadius: number;
  readonly length: number;
  readonly color: string;
  readonly position?: Vector3Tuple;
  readonly rotation?: Vector3Tuple;
  readonly castShadow?: boolean;
}) {
  const geometry = getCachedGeometry(`taperedLimb:${topRadius}|${bottomRadius}|${length}`, () =>
    buildLatheShape(buildTaperedLimbProfile(topRadius, bottomRadius, length)),
  );
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial({ color, roughness: 0.75 })}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow
    />
  );
}

/**
 * A mitten-shaped hand (flat, longer than wide) with a little thumb, centred on the
 * group's origin and hanging down. Reads as a hand rather than a ball.
 */
export function MittenHand({
  size,
  color,
  position = atTheOrigin,
  thumbSide = 1,
}: {
  /** Roughly the hand's half-length. */
  readonly size: number;
  readonly color: string;
  readonly position?: Vector3Tuple;
  /** Which way the thumb points along x (+1 or -1), so left and right hands mirror. */
  readonly thumbSide?: 1 | -1;
}) {
  const roundGeometry = getCachedGeometry("mittenHandRound", () => buildLatheShape(buildTaperedLimbProfile(0.75, 0.6, 2.4)));
  const material = getToyMaterial({ color, roughness: 0.7 });
  return (
    <group position={position}>
      {/* Palm and fingers in one piece: flattened front to back. */}
      <mesh
        geometry={roundGeometry}
        material={material}
        position={[0, size * 0.9, 0]}
        scale={[size * 0.95, size * 0.75, size * 0.55]}
      />
      {/* Thumb, angled in towards the body's front. */}
      <mesh
        geometry={roundGeometry}
        material={material}
        position={[thumbSide * size * 0.55, size * 0.25, -size * 0.2]}
        rotation={[0, 0, thumbSide * 0.6]}
        scale={[size * 0.4, size * 0.35, size * 0.4]}
      />
    </group>
  );
}
