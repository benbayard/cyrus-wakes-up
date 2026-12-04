import { buildBlockWordPieces } from "./block-letters.ts";
import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  requireClimbableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { buildMergedColouredGeometry, MergedColouredMesh, ToyBlock } from "./toy-primitives.tsx";

/**
 * The nursery toy chest (climbable): a green box filling the 0.9 m × 0.5 m footprint with
 * a red lid whose top is exactly at the climbable height (0.5 m). "TOYS" in chunky block
 * letters on both long sides, because it stands with its back to the south wall and the
 * cameras look at that side, while someone in the nursery sees the other.
 * The lid glows yellow while Cyrus is standing on it.
 */
const toyBoxDefinition = requireClimbableDefinition("nurseryToyBox");
const toyBoxWidthInMetres = toyBoxDefinition.footprint.widthAlongX;
const toyBoxDepthInMetres = toyBoxDefinition.footprint.depthAlongZ;
const toyBoxTopHeightInMetres = toyBoxDefinition.heightInMetres;
const lidThicknessInMetres = 0.07;
const toyBoxBodyColor = "#4cc277";
const toyBoxLidColor = "#ff6b6b";

const toysLettersOnBothSidesGeometry = (() => {
  const letterPieces = buildBlockWordPieces({
    word: "TOYS",
    wordCentre: [0, 0.22, toyBoxDepthInMetres / 2],
    pixelSizeInMetres: 0.035,
    pixelDepthInMetres: 0.012,
    colors: [toyPalette.partyYellow, toyPalette.white, toyPalette.partyBlue, toyPalette.partyPink],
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
        size={[toyBoxWidthInMetres - 0.02, bodyHeightInMetres, toyBoxDepthInMetres - 0.02]}
        cornerRadius={0.03}
        position={[0, bodyHeightInMetres / 2, 0]}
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
      <MergedColouredMesh geometry={toysLettersOnBothSidesGeometry} />
    </group>
  );
}
