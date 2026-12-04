import {
  gameplayHighlightColors,
  type OpenableModelProps,
  requireOpenableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The bathroom vanity cabinet (openable; the toothpaste hides in it). It stands against
 * the east wall, so its doors face west (-x). It's built facing +z like the other models
 * (0.9 m wide along its front, 0.5 m deep) and turned a quarter turn, which lines it up
 * with the 0.5 m (x) × 0.9 m (z) footprint. Worktop height is exactly the openable height
 * (0.8 m); the tap and mirror sit against the wall above it.
 *
 * Closed: two pale blue doors. Open: both doors swung wide with orange-lit insides and
 * an orange glow on the shelf, folded towels and a bottle inside.
 */
const vanityDefinition = requireOpenableDefinition("bathroomVanityCabinet");
const vanityFrontWidthInMetres = vanityDefinition.footprint.depthAlongZ;
const vanityDepthInMetres = vanityDefinition.footprint.widthAlongX;
const vanityTopHeightInMetres = vanityDefinition.heightInMetres;
const worktopThicknessInMetres = 0.04;
const toeKickHeightInMetres = 0.08;
const doorThicknessInMetres = 0.025;
const doorBottomHeightInMetres = 0.1;
const doorTopHeightInMetres = vanityTopHeightInMetres - worktopThicknessInMetres - 0.02;
const openDoorSwingInRadians = 1.9;
/** Distance from the vanity's back to the wall (footprint ends 0.15 m short of the east wall). */
const gapBehindVanityToWallInMetres = 12 - (vanityDefinition.footprint.centre.x + vanityDefinition.footprint.widthAlongX / 2);
const vanityDoorColor = "#a9d6f5";
const vanityCarcassColor = "#eef6fb";

export function BathroomVanityModel({ isOpen }: OpenableModelProps) {
  const halfFrontWidth = vanityFrontWidthInMetres / 2;
  const frontFaceZ = vanityDepthInMetres / 2 - doorThicknessInMetres;
  const carcassHeight = vanityTopHeightInMetres - worktopThicknessInMetres - toeKickHeightInMetres;
  const carcassCentreY = toeKickHeightInMetres + carcassHeight / 2;
  const doorWidthInMetres = halfFrontWidth - 0.008;
  const doorHeightInMetres = doorTopHeightInMetres - doorBottomHeightInMetres;
  const doorCentreY = (doorTopHeightInMetres + doorBottomHeightInMetres) / 2;
  const openedLook = {
    color: gameplayHighlightColors.openedByCyrus,
    glowColor: gameplayHighlightColors.openedByCyrus,
    glowStrength: gameplayHighlightColors.openedByCyrusGlowStrength,
  };
  return (
    // A quarter turn clockwise seen from above turns the +z front to face -x (west).
    <group rotation={[0, -Math.PI / 2, 0]}>
      <ToyBlock
        size={[vanityFrontWidthInMetres - 0.04, toeKickHeightInMetres, vanityDepthInMetres - 0.08]}
        position={[0, toeKickHeightInMetres / 2, -0.03]}
        color="#5b6b78"
      />
      {/* Hollow carcass: two sides, a back and a floor, so the inside shows when the doors open. */}
      {[-1, 1].map((sideSign) => (
        <ToyBlock
          key={sideSign}
          size={[0.03, carcassHeight, vanityDepthInMetres - doorThicknessInMetres]}
          position={[sideSign * (halfFrontWidth - 0.015), carcassCentreY, -doorThicknessInMetres / 2]}
          color={vanityCarcassColor}
          castShadow
        />
      ))}
      <ToyBlock
        size={[vanityFrontWidthInMetres - 0.06, carcassHeight, 0.02]}
        position={[0, carcassCentreY, -vanityDepthInMetres / 2 + 0.01]}
        color="#6e7d88"
      />
      <ToyBlock
        size={[vanityFrontWidthInMetres - 0.06, 0.02, vanityDepthInMetres - 0.05]}
        position={[0, toeKickHeightInMetres + 0.01, -0.0125]}
        {...(isOpen ? openedLook : { color: "#6e7d88" })}
      />
      {/* Worktop with an inset basin and a tap against the wall. */}
      <ToyBlock
        size={[vanityFrontWidthInMetres, worktopThicknessInMetres, vanityDepthInMetres]}
        cornerRadius={0.01}
        position={[0, vanityTopHeightInMetres - worktopThicknessInMetres / 2, 0]}
        color={toyPalette.white}
        castShadow
        receiveShadow
      />
      <ToyCylinder
        radius={0.17}
        height={0.004}
        stretchAlongZ={0.7}
        position={[0, vanityTopHeightInMetres + 0.002, 0.03]}
        color="#dfe7ee"
        roughness={0.2}
      />
      <ToyCylinder
        radius={0.13}
        height={0.004}
        stretchAlongZ={0.65}
        position={[0, vanityTopHeightInMetres + 0.004, 0.03]}
        color="#b8c7d4"
        roughness={0.2}
      />
      <ToyCylinder
        radius={0.015}
        height={0.16}
        position={[0, vanityTopHeightInMetres + 0.08, -vanityDepthInMetres / 2 + 0.06]}
        color={toyPalette.steel}
        metalness={0.6}
        roughness={0.25}
      />
      <ToyCylinder
        radius={0.012}
        height={0.09}
        position={[0, vanityTopHeightInMetres + 0.155, -vanityDepthInMetres / 2 + 0.1]}
        rotation={[Math.PI / 2, 0, 0]}
        color={toyPalette.steel}
        metalness={0.6}
        roughness={0.25}
      />
      {/* Round mirror on the wall above. */}
      <group position={[0, 1.0, -vanityDepthInMetres / 2 - gapBehindVanityToWallInMetres + 0.015]}>
        <ToyCylinder radius={0.2} height={0.02} rotation={[Math.PI / 2, 0, 0]} color={toyPalette.partyYellow} />
        <ToyCylinder
          radius={0.17}
          height={0.022}
          rotation={[Math.PI / 2, 0, 0]}
          color="#d6ecff"
          roughness={0.05}
          metalness={0.3}
        />
      </group>
      {/* Doors, hinged at the outer edges, swinging out into the room. */}
      {[
        { hingeSideSign: -1, swingAngle: -openDoorSwingInRadians },
        { hingeSideSign: 1, swingAngle: openDoorSwingInRadians },
      ].map(({ hingeSideSign, swingAngle }) => (
        <group
          key={hingeSideSign}
          position={[hingeSideSign * halfFrontWidth, 0, frontFaceZ]}
          rotation={[0, isOpen ? swingAngle : 0, 0]}
        >
          <ToyBlock
            size={[doorWidthInMetres, doorHeightInMetres, doorThicknessInMetres]}
            cornerRadius={0.012}
            position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, doorThicknessInMetres / 2]}
            color={vanityDoorColor}
            castShadow={isOpen}
          />
          {isOpen && (
            <ToyBlock
              size={[doorWidthInMetres - 0.04, doorHeightInMetres - 0.04, 0.004]}
              position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, -0.002]}
              {...openedLook}
            />
          )}
          <ToyBlock
            size={[0.018, 0.1, 0.018]}
            position={[-hingeSideSign * (doorWidthInMetres - 0.04), doorTopHeightInMetres - 0.1, doorThicknessInMetres + 0.01]}
            color={toyPalette.steel}
            metalness={0.4}
          />
        </group>
      ))}
      {/* Inside: a stack of folded towels and a bottle of bubble bath. */}
      <ToyBlock
        size={[0.26, 0.06, 0.2]}
        cornerRadius={0.02}
        position={[-0.17, doorBottomHeightInMetres + 0.03, -0.05]}
        color={toyPalette.partyPink}
      />
      <ToyBlock
        size={[0.26, 0.06, 0.2]}
        cornerRadius={0.02}
        position={[-0.17, doorBottomHeightInMetres + 0.09, -0.05]}
        color="#9fd8ff"
      />
      <ToyCylinder
        radius={0.04}
        height={0.2}
        position={[0.18, doorBottomHeightInMetres + 0.1, -0.05]}
        color={toyPalette.partyPurple}
      />
    </group>
  );
}
