import { SphereGeometry } from "three";
import { requireTippableDefinition, type TippableModelProps, toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  getCachedGeometry,
  getToyMaterial,
  MergedColouredMesh,
  ToyBall,
  ToyCylinder,
} from "./toy-primitives.tsx";

/**
 * The nursery night light (tippable, breaks when it falls): a glowing toadstool lamp.
 *
 * Upright: a warm yellow, self-lit mushroom cap with white spots on a little stem. It's
 * the brightest thing in the nursery on purpose, so it's easy to spot on the side table.
 * On the floor: the cap has shattered into dull (unlit) pieces around the fallen stem.
 *
 * The night light's resting height (0.6 m) has nothing under it in the shared object
 * list, so `NightLightSideTableModel` is a slim pedestal table to stand it on. It's only
 * decoration: its single post is thin enough that walking "through" it isn't noticeable.
 */
const nightLightDefinition = requireTippableDefinition("nurseryNightLight");
if (!nightLightDefinition.breaksWhenItFalls) {
  throw new Error("The night light model draws broken pieces on the floor; update it if it stops breaking");
}
const glowingCapColor = "#ffe27a";
const unlitCapColor = "#c9b56d";

const mushroomCapGeometry = getCachedGeometry(
  "mushroomCap",
  () => new SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
);

const brokenCapPiecesGeometry = (() => {
  const nextRandom = createDecorationRandom(17);
  return buildMergedColouredGeometry(
    Array.from({ length: 7 }, (_unused, pieceIndex): ColouredPieceDescription => {
      const scatterAngle = nextRandom() * Math.PI * 2;
      const scatterDistance = 0.05 + nextRandom() * 0.16;
      const pieceSize = 0.03 + nextRandom() * 0.035;
      return {
        shape: pieceIndex % 3 === 0 ? "sphere" : "box",
        size: [pieceSize, 0.016, pieceSize * 0.8],
        centre: [Math.cos(scatterAngle) * scatterDistance, 0.008, Math.sin(scatterAngle) * scatterDistance],
        rotation: [0, nextRandom() * Math.PI, nextRandom() * 0.3],
        color: pieceIndex % 3 === 0 ? toyPalette.white : unlitCapColor,
      };
    }),
  );
})();

const capSpotPositions: [number, number, number][] = [
  [0.035, 0.05, 0.045],
  [-0.05, 0.045, 0.03],
  [0.0, 0.075, -0.01],
  [-0.02, 0.04, -0.06],
  [0.06, 0.035, -0.03],
];

export function NightLightModel({ isKnockedOntoFloor }: TippableModelProps) {
  if (isKnockedOntoFloor) {
    return (
      <group>
        <MergedColouredMesh geometry={brokenCapPiecesGeometry} />
        <group position={[0, 0.03, 0]} rotation={[0, 0.7, Math.PI / 2]}>
          <ToyCylinder radius={0.028} topRadius={0.022} radialSegments={10} height={0.07} color={toyPalette.white} />
        </group>
      </group>
    );
  }
  return (
    <group>
      <ToyCylinder radius={0.05} height={0.015} position={[0, 0.0075, 0]} color="#d7c2ff" />
      <ToyCylinder
        radius={0.028}
        topRadius={0.022}
        radialSegments={10}
        height={0.07}
        position={[0, 0.05, 0]}
        color={toyPalette.white}
      />
      <mesh
        geometry={mushroomCapGeometry}
        material={getToyMaterial({ color: glowingCapColor, glowColor: glowingCapColor, glowStrength: 1.1 })}
        position={[0, 0.08, 0]}
        scale={[0.18, 0.15, 0.18]}
      />
      {capSpotPositions.map((spotPosition) => (
        <ToyBall
          key={spotPosition.join(",")}
          radius={0.012}
          isTiny
          stretch={[1, 0.5, 1]}
          position={[spotPosition[0], 0.08 + spotPosition[1], spotPosition[2]]}
          color={toyPalette.white}
        />
      ))}
    </group>
  );
}

/** Decorative pedestal table whose top is exactly at the night light's resting height. */
export function NightLightSideTableModel() {
  const tableTopHeightInMetres = nightLightDefinition.restingHeightInMetres;
  return (
    <group>
      <ToyCylinder radius={0.14} height={0.025} position={[0, 0.0125, 0]} color="#d7c2ff" />
      <ToyCylinder
        radius={0.03}
        height={tableTopHeightInMetres - 0.05}
        position={[0, tableTopHeightInMetres / 2, 0]}
        color={toyPalette.white}
        castShadow
      />
      <ToyCylinder radius={0.17} height={0.03} position={[0, tableTopHeightInMetres - 0.015, 0]} color="#d7c2ff" castShadow />
    </group>
  );
}
