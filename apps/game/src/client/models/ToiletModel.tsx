import {
  gameplayHighlightColors,
  type OpenableModelProps,
  requireOpenableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The toilet (the openable is its lid). Faces -z, with its back to the south wall.
 *
 * Sizes: the bowl fits the 0.45 m × 0.6 m footprint and the closed lid's top is exactly
 * at the openable height (0.45 m). The slim cistern stands in the 0.15 m strip between
 * the footprint and the wall, outside where anyone can walk, so it can be taller.
 *
 * Closed: a plain white lid. Open: the lid flips up against the cistern and turns
 * orange, and the water in the bowl glows blue: "Cyrus is about to splash in the toilet".
 */
const toiletLidDefinition = requireOpenableDefinition("bathroomToiletLid");
const toiletWidthInMetres = toiletLidDefinition.footprint.widthAlongX;
const toiletDepthInMetres = toiletLidDefinition.footprint.depthAlongZ;
const closedLidTopHeightInMetres = toiletLidDefinition.heightInMetres;
const lidThicknessInMetres = 0.016;
const seatTopHeightInMetres = closedLidTopHeightInMetres - lidThicknessInMetres;
const bowlRadiusInMetres = toiletWidthInMetres / 2 - 0.02;
/** Bowl is an oval: its depth (z) is this many times its width. */
const bowlOvalStretch = 1.3;
const bowlCentreZ = -0.03;
const hingeLineZ = bowlCentreZ + bowlRadiusInMetres * bowlOvalStretch - 0.02;
const openLidTiltInRadians = 1.72;
const porcelainColor = "#fbfbfb";

export function ToiletModel({ isOpen }: OpenableModelProps) {
  const bowlTopHeightInMetres = seatTopHeightInMetres - 0.025;
  return (
    <group>
      <ToyCylinder
        radius={0.12}
        topRadius={0.14}
        height={0.2}
        stretchAlongZ={1.35}
        position={[0, 0.1, bowlCentreZ + 0.03]}
        color={porcelainColor}
        roughness={0.3}
        castShadow
      />
      <ToyCylinder
        radius={bowlRadiusInMetres * 0.82}
        topRadius={bowlRadiusInMetres}
        height={bowlTopHeightInMetres - 0.18}
        stretchAlongZ={bowlOvalStretch}
        position={[0, (bowlTopHeightInMetres + 0.18) / 2, bowlCentreZ]}
        color={porcelainColor}
        roughness={0.3}
        castShadow
      />
      {/* Seat ring and the water you can see through it when the lid is up. */}
      <ToyCylinder
        radius={bowlRadiusInMetres}
        height={0.025}
        stretchAlongZ={bowlOvalStretch}
        position={[0, seatTopHeightInMetres - 0.0125, bowlCentreZ]}
        color={toyPalette.white}
        roughness={0.4}
      />
      <ToyCylinder
        radius={bowlRadiusInMetres - 0.05}
        height={0.004}
        stretchAlongZ={bowlOvalStretch}
        position={[0, seatTopHeightInMetres + 0.001, bowlCentreZ]}
        color="#7cc8ff"
        roughness={0.1}
        {...(isOpen ? { glowColor: "#7cc8ff", glowStrength: 0.6 } : {})}
      />
      {/* Lid on a hinge at the back of the seat: it flips up and back against the cistern when open. */}
      <group position={[0, seatTopHeightInMetres, hingeLineZ]} rotation={[isOpen ? openLidTiltInRadians : 0, 0, 0]}>
        <ToyCylinder
          radius={bowlRadiusInMetres + 0.005}
          height={lidThicknessInMetres}
          stretchAlongZ={bowlOvalStretch}
          position={[0, lidThicknessInMetres / 2, -(bowlRadiusInMetres + 0.005) * bowlOvalStretch + 0.02]}
          color={isOpen ? gameplayHighlightColors.openedByCyrus : porcelainColor}
          roughness={0.35}
          {...(isOpen
            ? {
                glowColor: gameplayHighlightColors.openedByCyrus,
                glowStrength: gameplayHighlightColors.openedByCyrusGlowStrength,
              }
            : {})}
          castShadow
        />
      </group>
      {/* Slim cistern against the wall, behind the footprint, with a flush button. */}
      <ToyBlock
        size={[toiletWidthInMetres - 0.06, 0.32, 0.15]}
        cornerRadius={0.03}
        position={[0, 0.56, toiletDepthInMetres / 2 + 0.075]}
        color={porcelainColor}
        roughness={0.3}
        castShadow
      />
      <ToyBlock
        size={[toiletWidthInMetres - 0.04, 0.03, 0.17]}
        cornerRadius={0.012}
        position={[0, 0.735, toiletDepthInMetres / 2 + 0.075]}
        color={porcelainColor}
        roughness={0.3}
      />
      <ToyCylinder
        radius={0.025}
        height={0.012}
        position={[0, 0.755, toiletDepthInMetres / 2 + 0.075]}
        color={toyPalette.steel}
        metalness={0.5}
      />
    </group>
  );
}
