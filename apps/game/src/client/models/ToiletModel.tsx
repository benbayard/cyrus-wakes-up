import { LatheGeometry, Vector2 } from "three";
import { gameplayHighlightColors, type OpenableModelProps, requireOpenableDefinition } from "./model-palette-and-definitions.ts";
import { getToyMaterial, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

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
const porcelainColor = "#f8f8ef";
const bowlTopHeightInMetres = seatTopHeightInMetres - 0.025;

// Revolve the porcelain profile from the foot, up over the rim and down to the water line.
const bowlGeometry = new LatheGeometry(
  [
    new Vector2(0.148, 0),
    new Vector2(0.148, 0.027),
    new Vector2(0.134, 0.041),
    new Vector2(0.112, 0.105),
    new Vector2(0.107, 0.17),
    new Vector2(0.123, 0.22),
    new Vector2(0.173, 0.27),
    new Vector2(0.196, 0.31),
    new Vector2(bowlRadiusInMetres, bowlTopHeightInMetres - 0.058),
    new Vector2(bowlRadiusInMetres, bowlTopHeightInMetres - 0.009),
    new Vector2(bowlRadiusInMetres - 0.009, bowlTopHeightInMetres),
    new Vector2(bowlRadiusInMetres - 0.038, bowlTopHeightInMetres),
    new Vector2(0.155, 0.375),
    new Vector2(0.12, 0.322),
    new Vector2(0.096, 0.298),
  ],
  24,
);
const seatGeometry = new LatheGeometry(
  [
    new Vector2(0.142, 0),
    new Vector2(0.196, 0),
    new Vector2(bowlRadiusInMetres, 0.007),
    new Vector2(bowlRadiusInMetres, 0.017),
    new Vector2(0.196, 0.025),
    new Vector2(0.142, 0.025),
    new Vector2(0.133, 0.018),
    new Vector2(0.133, 0.007),
    new Vector2(0.142, 0),
  ],
  24,
);

export function ToiletModel({ isOpen }: OpenableModelProps) {
  return (
    <group>
      <ToyBlock size={[0.228, 0.4, 0.313]} cornerRadius={0.038} position={[0, 0.2, 0.239]} color={porcelainColor} castShadow />
      <mesh
        geometry={bowlGeometry}
        material={getToyMaterial({ color: porcelainColor, roughness: 0.3 })}
        position={[0, 0, bowlCentreZ]}
        scale={[1, 1, bowlOvalStretch]}
        castShadow
      />
      <mesh
        geometry={seatGeometry}
        material={getToyMaterial({ color: "#c7d8df", roughness: 0.3 })}
        position={[0, bowlTopHeightInMetres, bowlCentreZ]}
        scale={[1, 1, bowlOvalStretch]}
      />
      <ToyCylinder
        radius={0.107}
        height={0.004}
        radialSegments={24}
        stretchAlongZ={bowlOvalStretch}
        position={[0, 0.302, bowlCentreZ]}
        color="#7cc8ff"
        roughness={0.1}
        {...(isOpen ? { glowColor: "#7cc8ff", glowStrength: 0.6 } : {})}
      />
      {/* Lid on a hinge at the back of the seat: it flips up and back against the cistern when open. */}
      <group position={[0, seatTopHeightInMetres, hingeLineZ]} rotation={[isOpen ? openLidTiltInRadians : 0, 0, 0]}>
        <ToyCylinder
          radius={bowlRadiusInMetres + 0.005}
          height={lidThicknessInMetres}
          radialSegments={24}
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
      <ToyCylinder radius={0.043} height={0.012} position={[0, 0.754, toiletDepthInMetres / 2 + 0.075]} color="#5e7685" />
      <ToyCylinder
        radius={0.033}
        height={0.016}
        position={[0, 0.755, toiletDepthInMetres / 2 + 0.075]}
        color="#cadce2"
        metalness={0.28}
        roughness={0.35}
      />
    </group>
  );
}
