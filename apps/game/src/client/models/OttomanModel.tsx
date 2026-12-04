import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  requireClimbableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * A squashy square ottoman (climbable). The cushion top is exactly at the climbable
 * height (0.4 m) so Cyrus's feet land on it when he climbs up; the body fills the 0.7 m
 * square footprint. Tufted buttons make it read as soft furniture rather than a box.
 * The cushion glows yellow while Cyrus is standing on it.
 */
const ottomanDefinition = requireClimbableDefinition("livingRoomOttoman");
const ottomanWidthInMetres = ottomanDefinition.footprint.widthAlongX;
const ottomanDepthInMetres = ottomanDefinition.footprint.depthAlongZ;
const ottomanTopHeightInMetres = ottomanDefinition.heightInMetres;
const ottomanLegHeightInMetres = 0.06;
const ottomanCushionThicknessInMetres = 0.08;
const ottomanBodyColor = "#b56fa6";
const ottomanCushionColor = "#cf8cc0";

export function OttomanModel({ isCyrusClimbingOnIt }: ClimbableModelProps) {
  const bodyTopHeightInMetres = ottomanTopHeightInMetres - ottomanCushionThicknessInMetres + 0.02;
  const cushionColor = isCyrusClimbingOnIt ? gameplayHighlightColors.cyrusIsClimbingHere : ottomanCushionColor;
  return (
    <group>
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.03}
            topRadius={0.04}
            radialSegments={8}
            height={ottomanLegHeightInMetres}
            position={[
              sideAlongX * (ottomanWidthInMetres / 2 - 0.08),
              ottomanLegHeightInMetres / 2,
              sideAlongZ * (ottomanDepthInMetres / 2 - 0.08),
            ]}
            color={toyPalette.walnutWood}
          />
        )),
      )}
      <ToyBlock
        size={[ottomanWidthInMetres, bodyTopHeightInMetres - ottomanLegHeightInMetres, ottomanDepthInMetres]}
        cornerRadius={0.08}
        position={[0, (bodyTopHeightInMetres + ottomanLegHeightInMetres) / 2, 0]}
        color={ottomanBodyColor}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[ottomanWidthInMetres - 0.03, ottomanCushionThicknessInMetres, ottomanDepthInMetres - 0.03]}
        cornerRadius={0.035}
        position={[0, ottomanTopHeightInMetres - ottomanCushionThicknessInMetres / 2, 0]}
        color={cushionColor}
        {...(isCyrusClimbingOnIt
          ? {
              glowColor: gameplayHighlightColors.cyrusIsClimbingHere,
              glowStrength: gameplayHighlightColors.cyrusIsClimbingHereGlowStrength,
            }
          : {})}
        receiveShadow
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyBall
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.022}
            isTiny
            stretch={[1, 0.5, 1]}
            position={[sideAlongX * 0.15, ottomanTopHeightInMetres - 0.004, sideAlongZ * 0.15]}
            color={ottomanBodyColor}
          />
        )),
      )}
    </group>
  );
}
