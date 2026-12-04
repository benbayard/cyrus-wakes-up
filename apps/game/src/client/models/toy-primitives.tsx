import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  FrontSide,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Vector3Tuple,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The tiny "construction kit" every model in this folder is built from.
 *
 * Why it exists: a phone has to draw the whole apartment at 60 fps, so geometry and
 * materials are created once and shared. A box of any size is the same 1 m unit box,
 * scaled; a material is looked up from a cache by its colour and glow, so two red
 * things share one material. Nothing here allocates while the game is running, only
 * the first time a new size or colour is asked for.
 */

// ── Shared geometry ───────────────────────────────────────────────────────────

const unitBoxGeometry = new BoxGeometry(1, 1, 1);
/*
 * Segment counts are deliberately low. Phones (and the software renderer the end-to-end
 * tests run on) pay per vertex as well as per pixel, and much of the apartment is drawn
 * twice (shadow map + screen), so a few hundred triangles saved per primitive adds up.
 */
/** 12 × 8 segments (~170 triangles): still reads as round for heads and balloons at game-camera distance. */
const unitSphereGeometry = new SphereGeometry(0.5, 12, 8);
/** For eyes, buttons and kibble, where nobody can see the facets anyway (~40 triangles). */
const unitTinySphereGeometry = new SphereGeometry(0.5, 7, 5);
const unitCylinderGeometry = new CylinderGeometry(0.5, 0.5, 1, 12);
const unitTinyCylinderGeometry = new CylinderGeometry(0.5, 0.5, 1, 6);

const cachedGeometriesByDescription = new Map<string, BufferGeometry>();

/** Builds a geometry the first time a description is seen, then hands back the same one forever. */
export function getCachedGeometry(geometryDescription: string, buildGeometry: () => BufferGeometry): BufferGeometry {
  let cachedGeometry = cachedGeometriesByDescription.get(geometryDescription);
  if (!cachedGeometry) {
    cachedGeometry = buildGeometry();
    cachedGeometriesByDescription.set(geometryDescription, cachedGeometry);
  }
  return cachedGeometry;
}

// ── Shared materials ──────────────────────────────────────────────────────────

export interface ToySurfaceLook {
  readonly color: string;
  /** 0 = glossy plastic, 1 = chalky. Most toy-like surfaces sit around 0.55–0.8. */
  readonly roughness?: number;
  readonly metalness?: number;
  /** A gentle self-lit tint, used for highlights (open drawers, glowing screens, the night light). */
  readonly glowColor?: string;
  readonly glowStrength?: number;
  readonly opacity?: number;
  /** For merged multi-colour geometry built with `buildMergedColouredGeometry`. */
  readonly usesVertexColors?: boolean;
  readonly isDoubleSided?: boolean;
}

const cachedMaterialsByLook = new Map<string, MeshStandardMaterial>();

export function getToyMaterial(look: ToySurfaceLook): MeshStandardMaterial {
  const {
    color,
    roughness = 0.7,
    metalness = 0,
    glowColor = "#000000",
    glowStrength = 0,
    opacity = 1,
    usesVertexColors = false,
    isDoubleSided = false,
  } = look;
  const lookDescription = `${color}|${roughness}|${metalness}|${glowColor}|${glowStrength}|${opacity}|${usesVertexColors}|${isDoubleSided}`;
  let cachedMaterial = cachedMaterialsByLook.get(lookDescription);
  if (!cachedMaterial) {
    cachedMaterial = new MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive: glowColor,
      emissiveIntensity: glowStrength,
      transparent: opacity < 1,
      opacity,
      vertexColors: usesVertexColors,
      side: isDoubleSided ? DoubleSide : FrontSide,
      // Transparent decals (puddles, glow rings) shouldn't hide what's under them.
      depthWrite: opacity >= 1,
    });
    cachedMaterialsByLook.set(lookDescription, cachedMaterial);
  }
  return cachedMaterial;
}

/** The one material all merged multi-colour meshes share (floors, books, crib slats, letters…). */
export const vertexColoredToyMaterial = getToyMaterial({ color: "#ffffff", usesVertexColors: true, roughness: 0.75 });

// ── Primitive components ──────────────────────────────────────────────────────

const noOffset: Vector3Tuple = [0, 0, 0];
const noRotation: Vector3Tuple = [0, 0, 0];
const unitScale: Vector3Tuple = [1, 1, 1];

interface ToyPrimitiveProps {
  readonly position?: Vector3Tuple;
  /** Euler angles in radians, XYZ order (three.js default). */
  readonly rotation?: Vector3Tuple;
  readonly color: string;
  readonly roughness?: number;
  readonly metalness?: number;
  readonly glowColor?: string;
  readonly glowStrength?: number;
  readonly opacity?: number;
  /** Only big things cast shadows; small props skip it to keep the shadow pass cheap. */
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
}

function lookFromProps(props: ToyPrimitiveProps): ToySurfaceLook {
  return {
    color: props.color,
    ...(props.roughness === undefined ? {} : { roughness: props.roughness }),
    ...(props.metalness === undefined ? {} : { metalness: props.metalness }),
    ...(props.glowColor === undefined ? {} : { glowColor: props.glowColor }),
    ...(props.glowStrength === undefined ? {} : { glowStrength: props.glowStrength }),
    ...(props.opacity === undefined ? {} : { opacity: props.opacity }),
  };
}

/** A box, optionally with rounded edges (chunky toy look). Size is [width x, height y, depth z] in metres. */
export function ToyBlock(props: ToyPrimitiveProps & { readonly size: Vector3Tuple; readonly cornerRadius?: number }) {
  const { size, cornerRadius = 0 } = props;
  const isRounded = cornerRadius > 0;
  // Rounded boxes can't be scaled without squashing their corners, so each size gets its own (cached) geometry.
  // One bevel segment (~110 triangles) instead of two (~300): still soft-cornered and toy-like.
  const geometry = isRounded
    ? getCachedGeometry(
        `roundedBox|${size.join(",")}|${cornerRadius}`,
        () =>
          new RoundedBoxGeometry(size[0], size[1], size[2], 1, Math.min(cornerRadius, ...size.map((side) => side / 2 - 0.0005))),
      )
    : unitBoxGeometry;
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial(lookFromProps(props))}
      position={props.position ?? noOffset}
      rotation={props.rotation ?? noRotation}
      scale={isRounded ? unitScale : size}
      castShadow={props.castShadow ?? false}
      receiveShadow={props.receiveShadow ?? false}
    />
  );
}

/** A sphere; `stretch` squashes it into eggs, cushions and lumps. */
export function ToyBall(
  props: ToyPrimitiveProps & { readonly radius: number; readonly stretch?: Vector3Tuple; readonly isTiny?: boolean },
) {
  const { radius, stretch = unitScale, isTiny = false } = props;
  return (
    <mesh
      geometry={isTiny ? unitTinySphereGeometry : unitSphereGeometry}
      material={getToyMaterial(lookFromProps(props))}
      position={props.position ?? noOffset}
      rotation={props.rotation ?? noRotation}
      scale={[radius * 2 * stretch[0], radius * 2 * stretch[1], radius * 2 * stretch[2]]}
      castShadow={props.castShadow ?? false}
      receiveShadow={props.receiveShadow ?? false}
    />
  );
}

/**
 * An upright cylinder (along y). Give `topRadius` for a tapered one (cones, vases, legs).
 * `stretchAlongZ` flattens it into an oval (toilet bowl, toothpaste tube).
 */
export function ToyCylinder(
  props: ToyPrimitiveProps & {
    readonly radius: number;
    readonly height: number;
    readonly topRadius?: number;
    readonly radialSegments?: number;
    readonly stretchAlongZ?: number;
    readonly isTiny?: boolean;
  },
) {
  const { radius, height, topRadius = radius, radialSegments, stretchAlongZ = 1, isTiny = false } = props;
  const isPlainCylinder = topRadius === radius && radialSegments === undefined;
  const geometry = isPlainCylinder
    ? isTiny
      ? unitTinyCylinderGeometry
      : unitCylinderGeometry
    : getCachedGeometry(
        `taperedCylinder|${topRadius / radius}|${radialSegments ?? 16}`,
        () => new CylinderGeometry((0.5 * topRadius) / radius, 0.5, 1, radialSegments ?? 12),
      );
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial(lookFromProps(props))}
      position={props.position ?? noOffset}
      rotation={props.rotation ?? noRotation}
      scale={[radius * 2, height, radius * 2 * stretchAlongZ]}
      castShadow={props.castShadow ?? false}
      receiveShadow={props.receiveShadow ?? false}
    />
  );
}

/** A pill shape along y: limbs, fingers, sock tubes. `length` is the straight middle part, not counting the round ends. */
export function ToyCapsule(props: ToyPrimitiveProps & { readonly radius: number; readonly length: number }) {
  const { radius, length } = props;
  const geometry = getCachedGeometry(`capsule|${radius}|${length}`, () => new CapsuleGeometry(radius, length, 3, 8));
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial(lookFromProps(props))}
      position={props.position ?? noOffset}
      rotation={props.rotation ?? noRotation}
      castShadow={props.castShadow ?? false}
      receiveShadow={props.receiveShadow ?? false}
    />
  );
}

// ── Merging many small coloured pieces into one mesh ─────────────────────────

/**
 * "triangle" is a 3-sided prism: a flat triangle (pointing towards +z) extruded along y, rotate it to taste.
 * "floorQuad" is one upward-facing rectangle (2 triangles; size y is ignored), for floors only ever seen from above.
 */
export type ColouredPieceShape = "box" | "sphere" | "cylinder" | "triangle" | "floorQuad";

export interface ColouredPieceDescription {
  readonly shape: ColouredPieceShape;
  /** Full size along x, y, z in metres (for spheres and cylinders: the bounding box). */
  readonly size: Vector3Tuple;
  readonly centre: Vector3Tuple;
  readonly color: string;
  readonly rotation?: Vector3Tuple;
}

const reusableColour = new Color();

/**
 * Bakes lots of little pieces (floor planks, books, crib slats, banner letters…) into a
 * single geometry with a colour per piece, so the whole group is one draw call instead
 * of dozens. Only call this at module load or inside useMemo; it allocates.
 */
export function buildMergedColouredGeometry(pieces: readonly ColouredPieceDescription[]): BufferGeometry {
  const placedPieceGeometries = pieces.map((piece) => {
    const pieceGeometry = (
      piece.shape === "box"
        ? new BoxGeometry(1, 1, 1)
        : piece.shape === "sphere"
          ? new SphereGeometry(0.5, 7, 5)
          : piece.shape === "triangle"
            ? new CylinderGeometry(0.5, 0.5, 1, 3)
            : piece.shape === "floorQuad"
              ? new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
              : new CylinderGeometry(0.5, 0.5, 1, 8)
    ).toNonIndexed();
    const placementMatrix = new Matrix4().compose(
      new Vector3(...piece.centre),
      new Quaternion().setFromEuler(new Euler(...(piece.rotation ?? noRotation))),
      // Flat floor quads ignore size y; scaling y by 0 would make their normals NaN (and the floor black).
      new Vector3(piece.size[0], piece.shape === "floorQuad" ? 1 : piece.size[1], piece.size[2]),
    );
    pieceGeometry.applyMatrix4(placementMatrix);
    // Colours are stored linear in three.js; Color.set converts from the sRGB hex we write here.
    reusableColour.set(piece.color);
    const vertexCount = pieceGeometry.getAttribute("position").count;
    const colourComponents = new Float32Array(vertexCount * 3);
    for (let vertexIndex = 0; vertexIndex < vertexCount; vertexIndex += 1) {
      colourComponents[vertexIndex * 3] = reusableColour.r;
      colourComponents[vertexIndex * 3 + 1] = reusableColour.g;
      colourComponents[vertexIndex * 3 + 2] = reusableColour.b;
    }
    pieceGeometry.setAttribute("color", new Float32BufferAttribute(colourComponents, 3));
    return pieceGeometry;
  });
  const mergedGeometry = mergeGeometries(placedPieceGeometries, false);
  for (const pieceGeometry of placedPieceGeometries) {
    pieceGeometry.dispose();
  }
  if (!mergedGeometry) {
    throw new Error("Couldn't merge model pieces (they must all have the same attributes)");
  }
  return mergedGeometry;
}

/** Draws a geometry made by `buildMergedColouredGeometry`. */
export function MergedColouredMesh(props: {
  readonly geometry: BufferGeometry;
  readonly position?: Vector3Tuple;
  readonly rotation?: Vector3Tuple;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
}) {
  return (
    <mesh
      geometry={props.geometry}
      material={vertexColoredToyMaterial}
      position={props.position ?? noOffset}
      rotation={props.rotation ?? noRotation}
      castShadow={props.castShadow ?? false}
      receiveShadow={props.receiveShadow ?? false}
    />
  );
}

/** A small seeded random generator so "scattered" things (kibble, shards) look the same every time and on both phones. */
export function createDecorationRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
