import { LatheGeometry, Vector2 } from "three";
import { type TippableModelProps, toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  getCachedGeometry,
  getToyMaterial,
  MergedColouredMesh,
  ToyCylinder,
} from "./toy-primitives.tsx";

/**
 * The flower vase on the bookshelf (tippable, breaks when it falls).
 *
 * Upright: a glossy teal vase about 0.25 m tall with three birthday-bright flowers.
 * On the floor: a puddle of water, teal shards (two-tone, glazed outside and pale inside
 * so they read as "broken pottery") and the flowers lying where they fell.
 * Origin is the shelf spot (upright) or the landing spot on the floor.
 */
const vaseGlazeColor = "#3cb7b0";
const vaseInsideColor = "#dff5f1";

/** Lathe outline (radius, height) of a round-bellied vase with a flared lip. */
const vaseBodyGeometry = getCachedGeometry(
  "vaseBody",
  () =>
    new LatheGeometry(
      [
        new Vector2(0, 0),
        new Vector2(0.045, 0),
        new Vector2(0.068, 0.05),
        new Vector2(0.072, 0.1),
        new Vector2(0.055, 0.17),
        new Vector2(0.03, 0.21),
        new Vector2(0.032, 0.235),
        new Vector2(0.045, 0.25),
      ],
      14,
    ),
);
const vaseHeightInMetres = 0.25;

/** Three flowers on stems, built standing up from y = 0 (the vase's neck). */
const flowerBouquetGeometry = buildMergedColouredGeometry(
  [
    { stemTilt: [0.15, 0, 0.25], stemLength: 0.17, petalColor: toyPalette.partyPink },
    { stemTilt: [-0.1, 0, -0.05], stemLength: 0.21, petalColor: toyPalette.partyYellow },
    { stemTilt: [0.05, 0, -0.35], stemLength: 0.16, petalColor: toyPalette.partyRed },
  ].flatMap(({ stemTilt, stemLength, petalColor }): ColouredPieceDescription[] => {
    // Where the stem's tip ends up after tilting around z, then x (three.js XYZ Euler order).
    const tipX = -Math.sin(stemTilt[2] ?? 0) * stemLength;
    const tipZ = Math.cos(stemTilt[2] ?? 0) * Math.sin(stemTilt[0] ?? 0) * stemLength;
    const tipY = stemLength * Math.cos(stemTilt[2] ?? 0) * Math.cos(stemTilt[0] ?? 0);
    const petalPieces = Array.from({ length: 5 }, (_unused, petalIndex): ColouredPieceDescription => {
      const petalAngle = (petalIndex / 5) * Math.PI * 2;
      return {
        shape: "sphere",
        size: [0.03, 0.022, 0.03],
        centre: [tipX + Math.cos(petalAngle) * 0.022, tipY, tipZ + Math.sin(petalAngle) * 0.022],
        color: petalColor,
      };
    });
    return [
      {
        shape: "cylinder",
        size: [0.008, stemLength, 0.008],
        centre: [tipX / 2, tipY / 2, tipZ / 2],
        rotation: [stemTilt[0] ?? 0, 0, stemTilt[2] ?? 0],
        color: "#3f9a4a",
      },
      ...petalPieces,
      { shape: "sphere", size: [0.024, 0.024, 0.024], centre: [tipX, tipY + 0.006, tipZ], color: "#fff3b0" },
    ];
  }),
);

/** Eight shards scattered within ~0.25 m: outside faces glazed teal, a few showing the pale inside. */
const brokenVaseShardsGeometry = (() => {
  const nextRandom = createDecorationRandom(42);
  return buildMergedColouredGeometry(
    Array.from({ length: 8 }, (_unused, shardIndex): ColouredPieceDescription => {
      const scatterAngle = nextRandom() * Math.PI * 2;
      const scatterDistance = 0.06 + nextRandom() * 0.2;
      const shardSize = 0.035 + nextRandom() * 0.04;
      return {
        shape: "box",
        size: [shardSize, 0.012, shardSize * 0.7],
        centre: [Math.cos(scatterAngle) * scatterDistance, 0.008, Math.sin(scatterAngle) * scatterDistance],
        rotation: [nextRandom() * 0.4, nextRandom() * Math.PI, nextRandom() * 0.4],
        color: shardIndex % 3 === 0 ? vaseInsideColor : vaseGlazeColor,
      };
    }),
  );
})();

export function VaseModel({ isKnockedOntoFloor }: TippableModelProps) {
  if (isKnockedOntoFloor) {
    return (
      <group>
        <ToyCylinder
          radius={0.2}
          height={0.004}
          stretchAlongZ={0.7}
          position={[0, 0.002, 0]}
          color="#8fd3ff"
          opacity={0.65}
          roughness={0.1}
        />
        <MergedColouredMesh geometry={brokenVaseShardsGeometry} />
        {/* Only the round bottom of the vase survived (the full shape, squashed to its lowest third). */}
        <mesh
          geometry={vaseBodyGeometry}
          material={getToyMaterial({ color: vaseGlazeColor, roughness: 0.3, isDoubleSided: true })}
          position={[-0.12, 0, 0.04]}
          scale={[1, 0.35, 1]}
        />
        <MergedColouredMesh geometry={flowerBouquetGeometry} position={[0.04, 0.03, 0.08]} rotation={[Math.PI / 2, 0, 0.6]} />
      </group>
    );
  }
  return (
    <group>
      <mesh
        geometry={vaseBodyGeometry}
        material={getToyMaterial({ color: vaseGlazeColor, roughness: 0.3, isDoubleSided: true })}
        castShadow
      />
      <MergedColouredMesh geometry={flowerBouquetGeometry} position={[0, vaseHeightInMetres - 0.04, 0]} />
    </group>
  );
}
