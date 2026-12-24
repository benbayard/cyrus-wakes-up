import { apartmentOuterBounds } from "@cyrus/shared/apartment";
import { brass, CabinetPanel, InsetSink, PumpSoap, porcelain } from "./FixtureDetails.tsx";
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
 * Closed: two cornflower-blue doors. Open: both doors swung wide with orange-lit insides and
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
const gapBehindVanityToWallInMetres =
  apartmentOuterBounds.maximumCorner.x - (vanityDefinition.footprint.centre.x + vanityDefinition.footprint.widthAlongX / 2);
const vanityPaint = { frame: "#789eb7", inset: "#587f9a" };

function ToothbrushCup() {
  return (
    <group>
      <ToyCylinder radius={0.038} topRadius={0.05} height={0.112} position={[0, 0.056, 0]} color="#5c8da1" />
      <ToyCylinder radius={0.045} height={0.004} position={[0, 0.111, 0]} color="#285268" />
      {[-1, 1].map((side) => (
        <group key={side} rotation={[0, 0, side * 0.21]}>
          <ToyBlock size={[0.015, 0.206, 0.016]} position={[0, 0.113, 0]} color={side < 0 ? "#ec7259" : "#f5aa43"} />
          <ToyBlock size={[0.016, 0.044, 0.015]} position={[0, 0.191, 0.013]} color={porcelain} />
        </group>
      ))}
    </group>
  );
}

function WallMirror() {
  return (
    <group position={[0, 1.46, -vanityDepthInMetres / 2 - gapBehindVanityToWallInMetres + 0.045]}>
      <ToyCylinder radius={0.36} height={0.05} rotation={[Math.PI / 2, 0, 0]} radialSegments={36} {...brass} castShadow />
      <ToyCylinder
        radius={0.334}
        height={0.004}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.026]}
        radialSegments={36}
        color="#638caa"
      />
      <ToyCylinder
        radius={0.325}
        height={0.004}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0, 0.029]}
        radialSegments={36}
        color="#b9dbe6"
        roughness={0.28}
      />
      <group position={[0, 0, 0.032]} rotation={[0, 0, -0.54]}>
        <ToyBlock size={[0.061, 0.588, 0.002]} position={[-0.095, 0, 0]} color="#e4f2f3" />
        <ToyBlock size={[0.025, 0.636, 0.002]} position={[-0.021, 0, 0]} color="#e4f2f3" />
      </group>
    </group>
  );
}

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
          color={vanityPaint.frame}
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
      {/* The stone top extends back to the wall. */}
      <group position={[0, vanityTopHeightInMetres, -gapBehindVanityToWallInMetres / 2]}>
        <InsetSink
          width={vanityFrontWidthInMetres}
          depth={vanityDepthInMetres + gapBehindVanityToWallInMetres}
          surfaceColor={porcelain}
          bowlWidth={0.465}
          bowlDepth={0.346}
          tapScale={0.57}
        />
        <PumpSoap position={[0.337, 0, -0.132]} color="#cf7d6b" />
        <group position={[-0.327, 0, -0.132]}>
          <ToothbrushCup />
        </group>
      </group>
      <WallMirror />
      {isOpen && (
        <group position={[0, vanityTopHeightInMetres - 0.142, -0.033]}>
          <ToyCylinder radius={0.049} height={0.014} position={[0, 0, 0]} color="#c5d7d8" />
          <ToyCylinder radius={0.034} height={0.214} position={[0, -0.107, 0]} color="#bbbfc5" />
          <ToyCylinder
            radius={0.037}
            height={0.24}
            position={[0, -0.207, -0.092]}
            rotation={[Math.PI / 2, 0, 0]}
            color="#bbbfc5"
          />
        </group>
      )}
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
          <CabinetPanel
            width={doorWidthInMetres}
            height={doorHeightInMetres}
            paint={vanityPaint}
            position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, doorThicknessInMetres]}
            handle={hingeSideSign < 0 ? "right" : "left"}
            castShadow={isOpen}
          />
          {isOpen && (
            <ToyBlock
              size={[doorWidthInMetres - 0.04, doorHeightInMetres - 0.04, 0.004]}
              position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, -0.002]}
              {...openedLook}
            />
          )}
        </group>
      ))}
      {/* Inside: a stack of folded towels and a bottle of bubble bath. */}
      <ToyBlock
        size={[0.26, 0.06, 0.2]}
        cornerRadius={0.02}
        position={[-0.17, doorBottomHeightInMetres + 0.03, -0.05]}
        color="#efa787"
      />
      <ToyBlock
        size={[0.26, 0.06, 0.2]}
        cornerRadius={0.02}
        position={[-0.17, doorBottomHeightInMetres + 0.09, -0.05]}
        color="#90c5d1"
      />
      <ToyCylinder
        radius={0.04}
        height={0.2}
        position={[0.18, doorBottomHeightInMetres + 0.1, -0.05]}
        color={toyPalette.partyPurple}
      />
      <ToyCylinder radius={0.023} height={0.035} position={[0.18, doorBottomHeightInMetres + 0.216, -0.05]} color={porcelain} />
    </group>
  );
}
