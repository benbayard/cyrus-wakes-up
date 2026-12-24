import { buildBlockWordPieces } from "./block-letters.ts";
import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  requireClimbableDefinition,
} from "./model-palette-and-definitions.ts";
import { buildMergedColouredGeometry, MergedColouredMesh, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The nursery toy chest (climbable): a sage green box filling the 0.9 m × 0.5 m footprint with
 * a maple lid whose top is exactly at the climbable height (0.5 m). "TOYS" in chunky block
 * letters on both long sides, because it stands with its back to the south wall and the
 * cameras look at that side, while someone in the nursery sees the other.
 * The lid glows yellow while Cyrus is standing on it.
 */
const toyBoxDefinition = requireClimbableDefinition("nurseryToyBox");
const toyBoxWidthInMetres = toyBoxDefinition.footprint.widthAlongX;
const toyBoxDepthInMetres = toyBoxDefinition.footprint.depthAlongZ;
const toyBoxTopHeightInMetres = toyBoxDefinition.heightInMetres;
const lidThicknessInMetres = 0.07;
const toyBoxBodyColor = "#79ac9a";
const toyBoxLidColor = "#d99257";

const toysLettersOnBothSidesGeometry = (() => {
  const letterPieces = buildBlockWordPieces({
    word: "TOYS",
    wordCentre: [0, 0.234, toyBoxDepthInMetres / 2 + 0.003],
    pixelSizeInMetres: 0.035,
    pixelDepthInMetres: 0.012,
    colors: ["#e6a032", "#d05e42", "#407a84", "#d77466"],
  });
  // The back copy is rotated half a turn around y so it reads correctly from behind.
  const backLetterPieces = letterPieces.map((letterPiece) => ({
    ...letterPiece,
    centre: [-letterPiece.centre[0], letterPiece.centre[1], -letterPiece.centre[2]] as [number, number, number],
  }));
  return buildMergedColouredGeometry([...letterPieces, ...backLetterPieces]);
})();

export function ToyBoxModel({ isCyrusClimbingOnIt }: ClimbableModelProps) {
  const bodyHeightInMetres = toyBoxTopHeightInMetres - lidThicknessInMetres;
  return (
    <group>
      <ToyBlock
        size={[toyBoxWidthInMetres - 0.032, bodyHeightInMetres - 0.075, toyBoxDepthInMetres - 0.034]}
        cornerRadius={0.03}
        position={[0, (bodyHeightInMetres + 0.065) / 2, 0]}
        color={toyBoxBodyColor}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[toyBoxWidthInMetres, lidThicknessInMetres, toyBoxDepthInMetres]}
        cornerRadius={0.03}
        position={[0, toyBoxTopHeightInMetres - lidThicknessInMetres / 2, 0]}
        color={isCyrusClimbingOnIt ? gameplayHighlightColors.cyrusIsClimbingHere : toyBoxLidColor}
        {...(isCyrusClimbingOnIt
          ? {
              glowColor: gameplayHighlightColors.cyrusIsClimbingHere,
              glowStrength: gameplayHighlightColors.cyrusIsClimbingHereGlowStrength,
            }
          : {})}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[toyBoxWidthInMetres - 0.054, 0.02, toyBoxDepthInMetres - 0.064]}
        position={[0, bodyHeightInMetres - 0.008, 0]}
        color="#885238"
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <ToyBlock
            size={[toyBoxWidthInMetres - 0.145, 0.239, 0.025]}
            cornerRadius={0.011}
            position={[0, 0.234, side * (toyBoxDepthInMetres / 2 - 0.011)]}
            color="#fff1cf"
          />
          {[-1, 1].map((end) => (
            <ToyCylinder
              key={end}
              radius={0.031}
              topRadius={0.046}
              height={0.078}
              position={[end * (toyBoxWidthInMetres / 2 - 0.087), 0.039, side * (toyBoxDepthInMetres / 2 - 0.087)]}
              color={toyBoxLidColor}
              isTiny
            />
          ))}
          <ToyBlock
            size={[0.025, 0.044, 0.137]}
            cornerRadius={0.012}
            position={[side * (toyBoxWidthInMetres / 2 - 0.019), 0.315, 0]}
            color="#346962"
          />
        </group>
      ))}
      <MergedColouredMesh geometry={toysLettersOnBothSidesGeometry} />
    </group>
  );
}
