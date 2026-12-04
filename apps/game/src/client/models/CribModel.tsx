import { requireSolidFurnitureDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
} from "./toy-primitives.tsx";

/**
 * Cyrus's crib in the nursery (solid furniture): exactly the 1.4 m × 0.8 m footprint and
 * 0.9 m tall to the top rail, so nothing pokes out of what the parent bumps into.
 * Rainbow pastel slats (all ~40 of them baked into one merged mesh), a sky-blue
 * mattress, a pillow, a pink blanket and a teddy bear waiting for nap time.
 */
const cribDefinition = requireSolidFurnitureDefinition("nurseryCrib");
const cribWidthInMetres = cribDefinition.footprint.widthAlongX;
const cribDepthInMetres = cribDefinition.footprint.depthAlongZ;
const cribHeightInMetres = cribDefinition.heightInMetres;
const cornerPostSizeInMetres = 0.06;
const railThicknessInMetres = 0.04;
const lowerRailHeightInMetres = 0.22;
const slatSpacingInMetres = 0.1;
const cribWoodColor = "#fbf4e6";
const pastelSlatColors = ["#ffb3ba", "#ffdfba", "#fff6ba", "#baffc9", "#bae1ff", "#d7c2ff"];

const halfInnerWidth = cribWidthInMetres / 2 - cornerPostSizeInMetres / 2;
const halfInnerDepth = cribDepthInMetres / 2 - cornerPostSizeInMetres / 2;

/** All slats and rails as one mesh: they're static and many, a perfect case for merging. */
const cribSlatsAndRailsGeometry = (() => {
  const slatHeight = cribHeightInMetres - railThicknessInMetres - lowerRailHeightInMetres;
  const slatCentreY = lowerRailHeightInMetres + slatHeight / 2;
  const pieces: ColouredPieceDescription[] = [];
  let slatColourIndex = 0;
  for (const sideAlongZ of [-1, 1]) {
    for (let slatX = -halfInnerWidth + slatSpacingInMetres; slatX < halfInnerWidth - 0.02; slatX += slatSpacingInMetres) {
      pieces.push({
        shape: "box",
        size: [0.028, slatHeight, 0.028],
        centre: [slatX, slatCentreY, sideAlongZ * halfInnerDepth],
        color: pastelSlatColors[slatColourIndex++ % pastelSlatColors.length] ?? cribWoodColor,
      });
    }
  }
  for (const sideAlongX of [-1, 1]) {
    for (let slatZ = -halfInnerDepth + slatSpacingInMetres; slatZ < halfInnerDepth - 0.02; slatZ += slatSpacingInMetres) {
      pieces.push({
        shape: "box",
        size: [0.028, slatHeight, 0.028],
        centre: [sideAlongX * halfInnerWidth, slatCentreY, slatZ],
        color: pastelSlatColors[slatColourIndex++ % pastelSlatColors.length] ?? cribWoodColor,
      });
    }
  }
  for (const railCentreY of [
    lowerRailHeightInMetres - railThicknessInMetres / 2,
    cribHeightInMetres - railThicknessInMetres / 2,
  ]) {
    for (const sideSign of [-1, 1]) {
      pieces.push({
        shape: "box",
        size: [cribWidthInMetres - cornerPostSizeInMetres, railThicknessInMetres, railThicknessInMetres],
        centre: [0, railCentreY, sideSign * halfInnerDepth],
        color: cribWoodColor,
      });
      pieces.push({
        shape: "box",
        size: [railThicknessInMetres, railThicknessInMetres, cribDepthInMetres - cornerPostSizeInMetres],
        centre: [sideSign * halfInnerWidth, railCentreY, 0],
        color: cribWoodColor,
      });
    }
  }
  return buildMergedColouredGeometry(pieces);
})();

export function CribModel() {
  return (
    <group>
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyBlock
            key={`${sideAlongX},${sideAlongZ}`}
            size={[cornerPostSizeInMetres, cribHeightInMetres, cornerPostSizeInMetres]}
            cornerRadius={0.02}
            position={[sideAlongX * halfInnerWidth, cribHeightInMetres / 2, sideAlongZ * halfInnerDepth]}
            color={cribWoodColor}
            castShadow
          />
        )),
      )}
      <MergedColouredMesh geometry={cribSlatsAndRailsGeometry} castShadow />
      <ToyBlock
        size={[cribWidthInMetres - 0.1, 0.11, cribDepthInMetres - 0.1]}
        cornerRadius={0.04}
        position={[0, lowerRailHeightInMetres + 0.06, 0]}
        color="#bfe3ff"
        receiveShadow
      />
      <ToyBlock
        size={[0.3, 0.07, 0.42]}
        cornerRadius={0.03}
        position={[-cribWidthInMetres / 2 + 0.25, lowerRailHeightInMetres + 0.15, 0]}
        color={toyPalette.white}
      />
      <ToyBlock
        size={[0.55, 0.04, 0.6]}
        cornerRadius={0.02}
        position={[0.25, lowerRailHeightInMetres + 0.135, 0]}
        color="#ffb3cf"
      />
      {/* Teddy bear sitting at the foot of the crib, facing the room. */}
      <group position={[0.4, lowerRailHeightInMetres + 0.115, 0.05]}>
        <ToyBall radius={0.08} stretch={[1, 1.1, 0.9]} position={[0, 0.08, 0]} color="#c98b55" />
        <ToyBall radius={0.065} position={[0, 0.21, 0]} color="#c98b55" />
        <ToyBall radius={0.028} isTiny position={[0, 0.2, 0.06]} color="#e9c39b" />
        {[-1, 1].map((sideSign) => (
          <group key={sideSign}>
            <ToyBall radius={0.025} isTiny position={[sideSign * 0.05, 0.27, 0]} color="#a86e3e" />
            <ToyBall radius={0.009} isTiny position={[sideSign * 0.025, 0.225, 0.058]} color={toyPalette.eyeDark} />
            <ToyBall radius={0.03} isTiny position={[sideSign * 0.075, 0.1, 0.02]} color="#c98b55" />
          </group>
        ))}
      </group>
    </group>
  );
}
