import { CabinetPanel } from "./FixtureDetails.tsx";
import {
  gameplayHighlightColors,
  type OpenableModelProps,
  requireOpenableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The cupboard under the kitchen sink (openable; the dish sponge is hidden in it).
 * Drawn around its footprint centre: two doors filling the 0.8 m width, from just above
 * the toe kick up to the openable height (0.55 m). The cupboard's hollow inside is part
 * of the counter model; this model adds the doors, a cleaning bottle and a bucket.
 *
 * Closed: two panelled doors with brass knobs.
 * Open: both doors swung wide (≈110°) into the room with warm orange inner faces, and an
 * orange glow on the cupboard floor, so the parent spots the open cupboard from afar.
 */
const sinkCabinetDefinition = requireOpenableDefinition("kitchenSinkCabinet");
const cabinetWidthInMetres = sinkCabinetDefinition.footprint.widthAlongX;
const doorTopHeightInMetres = sinkCabinetDefinition.heightInMetres;
const doorBottomHeightInMetres = 0.1;
const doorThicknessInMetres = 0.025;
/** Hinge line = the back face of the doors, at the back of this footprint strip (the counter front). */
const hingeLineZ = -sinkCabinetDefinition.footprint.depthAlongZ / 2 - 0.02;
const openDoorSwingInRadians = 1.9;

export function SinkCabinetModel({ isOpen }: OpenableModelProps) {
  const doorWidthInMetres = cabinetWidthInMetres / 2 - 0.008;
  const doorHeightInMetres = doorTopHeightInMetres - doorBottomHeightInMetres;
  const doorCentreY = (doorTopHeightInMetres + doorBottomHeightInMetres) / 2;
  return (
    <group>
      {[
        { hingeSideSign: -1, swingAngle: -openDoorSwingInRadians },
        { hingeSideSign: 1, swingAngle: openDoorSwingInRadians },
      ].map(({ hingeSideSign, swingAngle }) => (
        <group
          key={hingeSideSign}
          position={[(hingeSideSign * cabinetWidthInMetres) / 2, 0, hingeLineZ]}
          rotation={[0, isOpen ? swingAngle : 0, 0]}
        >
          {/* The door reaches from its hinge towards the middle of the cupboard. */}
          <CabinetPanel
            width={doorWidthInMetres}
            height={doorHeightInMetres}
            position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, doorThicknessInMetres]}
            handle={hingeSideSign < 0 ? "right" : "left"}
            castShadow={isOpen}
          />
          {isOpen && (
            <ToyBlock
              size={[doorWidthInMetres - 0.04, doorHeightInMetres - 0.04, 0.004]}
              position={[(-hingeSideSign * doorWidthInMetres) / 2, doorCentreY, -0.002]}
              color={gameplayHighlightColors.openedByCyrus}
              glowColor={gameplayHighlightColors.openedByCyrus}
              glowStrength={gameplayHighlightColors.openedByCyrusGlowStrength}
            />
          )}
        </group>
      ))}
      {isOpen && (
        <ToyBlock
          size={[cabinetWidthInMetres - 0.04, 0.006, 0.5]}
          position={[0, doorBottomHeightInMetres + 0.013, hingeLineZ - 0.26]}
          color={gameplayHighlightColors.openedByCyrus}
          glowColor={gameplayHighlightColors.openedByCyrus}
          glowStrength={gameplayHighlightColors.openedByCyrusGlowStrength}
        />
      )}
      {/* Things living in the cupboard (visible once the doors open). */}
      <group position={[-0.2, doorBottomHeightInMetres, hingeLineZ - 0.25]}>
        <ToyCylinder radius={0.045} height={0.2} position={[0, 0.1, 0]} stretchAlongZ={0.7} color={toyPalette.partyBlue} />
        <ToyCylinder radius={0.015} height={0.05} position={[0, 0.225, 0]} color={toyPalette.white} />
        <ToyBlock size={[0.02, 0.025, 0.05]} position={[0, 0.25, 0.02]} color={toyPalette.white} />
      </group>
      <ToyCylinder
        radius={0.11}
        topRadius={0.13}
        height={0.2}
        radialSegments={14}
        position={[0.15, doorBottomHeightInMetres + 0.1, hingeLineZ - 0.25]}
        color="#df694a"
      />
      <ToyCylinder
        radius={0.134}
        height={0.022}
        position={[0.15, doorBottomHeightInMetres + 0.2, hingeLineZ - 0.25]}
        color="#e99068"
      />
      <ToyCylinder
        radius={0.119}
        height={0.003}
        position={[0.15, doorBottomHeightInMetres + 0.211, hingeLineZ - 0.25]}
        color="#a33930"
      />
    </group>
  );
}
