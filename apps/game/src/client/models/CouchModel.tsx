import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  requireClimbableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The living-room couch (climbable). Drawn around its footprint centre, front facing +z
 * (the couch has its back against the north wall).
 *
 * Gameplay sizes: the seat cushions fill the 2.4 m × 0.9 m footprint and their tops are
 * exactly at the climbable height (0.45 m), because that's the height Cyrus is drawn at
 * while he's standing on the couch. The backrest and armrests sit just *outside* the
 * footprint (backrest in the 0.2 m gap to the wall, armrests 0.15 m beyond each end):
 * players are always kept at least their radius (≥ 0.25 m) away from a footprint edge,
 * so nobody can clip into them, and Cyrus walking around on the seat never sinks into
 * a backrest that would otherwise be taller than where he's drawn.
 *
 * While Cyrus is standing on it, the seat cushions glow yellow.
 */
const couchDefinition = requireClimbableDefinition("livingRoomCouch");
const couchWidthInMetres = couchDefinition.footprint.widthAlongX;
const couchDepthInMetres = couchDefinition.footprint.depthAlongZ;
const couchSeatTopHeightInMetres = couchDefinition.heightInMetres;

const couchLegHeightInMetres = 0.08;
const seatCushionThicknessInMetres = 0.15;
const seatCushionCount = 3;
const backrestThicknessInMetres = 0.2;
const backrestTopHeightInMetres = 0.85;
const armrestWidthInMetres = 0.15;
const armrestTopHeightInMetres = 0.6;

const couchFrameColor = "#5f7cc4";
const couchCushionColor = "#86a3e6";
/** Centre of each of the three cushions along x; also their stable React keys. */
const cushionCentresAlongX = Array.from(
  { length: seatCushionCount },
  (_unused, cushionIndex) => (cushionIndex - (seatCushionCount - 1) / 2) * (couchWidthInMetres / seatCushionCount),
);

export function CouchModel({ isCyrusClimbingOnIt }: ClimbableModelProps) {
  const seatCushionWidthInMetres = couchWidthInMetres / seatCushionCount - 0.02;
  const seatFrameTopHeightInMetres = couchSeatTopHeightInMetres - seatCushionThicknessInMetres;
  const backrestCentreZ = -couchDepthInMetres / 2 - backrestThicknessInMetres / 2;
  const armrestDepthInMetres = couchDepthInMetres + backrestThicknessInMetres;
  const armrestCentreZ = couchDepthInMetres / 2 - armrestDepthInMetres / 2;
  const cushionLook = isCyrusClimbingOnIt
    ? {
        color: gameplayHighlightColors.cyrusIsClimbingHere,
        glowColor: gameplayHighlightColors.cyrusIsClimbingHere,
        glowStrength: gameplayHighlightColors.cyrusIsClimbingHereGlowStrength,
      }
    : { color: couchCushionColor };

  return (
    <group>
      {/* Stubby wooden feet at the four corners. */}
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.035}
            topRadius={0.045}
            radialSegments={8}
            height={couchLegHeightInMetres}
            position={[
              sideAlongX * (couchWidthInMetres / 2 + armrestWidthInMetres - 0.08),
              couchLegHeightInMetres / 2,
              sideAlongZ === 1 ? couchDepthInMetres / 2 - 0.08 : -couchDepthInMetres / 2 - backrestThicknessInMetres + 0.08,
            ]}
            color={toyPalette.walnutWood}
          />
        )),
      )}
      {/* Seat base under the cushions. */}
      <ToyBlock
        size={[couchWidthInMetres, seatFrameTopHeightInMetres - couchLegHeightInMetres, couchDepthInMetres]}
        cornerRadius={0.04}
        position={[0, (seatFrameTopHeightInMetres + couchLegHeightInMetres) / 2, 0]}
        color={couchFrameColor}
        castShadow
        receiveShadow
      />
      {cushionCentresAlongX.map((cushionCentreAlongX) => (
        <ToyBlock
          key={cushionCentreAlongX}
          size={[seatCushionWidthInMetres, seatCushionThicknessInMetres, couchDepthInMetres - 0.02]}
          cornerRadius={0.06}
          position={[cushionCentreAlongX, couchSeatTopHeightInMetres - seatCushionThicknessInMetres / 2, 0.01]}
          {...cushionLook}
          receiveShadow
        />
      ))}
      {/* Backrest (outside the footprint, against the wall) with soft back cushions. */}
      <ToyBlock
        size={[
          couchWidthInMetres + armrestWidthInMetres * 2,
          backrestTopHeightInMetres - couchLegHeightInMetres,
          backrestThicknessInMetres,
        ]}
        cornerRadius={0.06}
        position={[0, (backrestTopHeightInMetres + couchLegHeightInMetres) / 2, backrestCentreZ]}
        color={couchFrameColor}
        castShadow
      />
      {cushionCentresAlongX.map((cushionCentreAlongX) => (
        <ToyBlock
          key={cushionCentreAlongX}
          size={[seatCushionWidthInMetres - 0.02, 0.32, 0.13]}
          cornerRadius={0.06}
          position={[cushionCentreAlongX, couchSeatTopHeightInMetres + 0.18, -couchDepthInMetres / 2 - 0.01]}
          rotation={[-0.18, 0, 0]}
          color={couchCushionColor}
        />
      ))}
      {[-1, 1].map((sideAlongX) => (
        <ToyBlock
          key={sideAlongX}
          size={[armrestWidthInMetres, armrestTopHeightInMetres - couchLegHeightInMetres, armrestDepthInMetres]}
          cornerRadius={0.06}
          position={[
            sideAlongX * (couchWidthInMetres / 2 + armrestWidthInMetres / 2),
            (armrestTopHeightInMetres + couchLegHeightInMetres) / 2,
            armrestCentreZ,
          ]}
          color={couchFrameColor}
          castShadow
        />
      ))}
      {/* Two throw pillows tucked into the corners. */}
      <ToyBlock
        size={[0.3, 0.28, 0.1]}
        cornerRadius={0.045}
        position={[-couchWidthInMetres / 2 + 0.22, couchSeatTopHeightInMetres + 0.13, -couchDepthInMetres / 2 + 0.12]}
        rotation={[-0.2, 0.3, 0.2]}
        color={toyPalette.partyYellow}
      />
      <ToyBlock
        size={[0.3, 0.28, 0.1]}
        cornerRadius={0.045}
        position={[couchWidthInMetres / 2 - 0.22, couchSeatTopHeightInMetres + 0.13, -couchDepthInMetres / 2 + 0.12]}
        rotation={[-0.2, -0.3, -0.2]}
        color={toyPalette.partyPink}
      />
    </group>
  );
}
