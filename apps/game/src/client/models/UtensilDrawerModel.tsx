import { BrassRail, kitchenPaint } from "./FixtureDetails.tsx";
import {
  gameplayHighlightColors,
  type OpenableModelProps,
  requireOpenableDefinition,
  requireStationDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCapsule } from "./toy-primitives.tsx";

/**
 * The kitchen utensil drawer (openable). Drawn around its footprint centre, which is the
 * 0.1 m strip just in front of the counter; its left edge clears the dishwasher and its top edge is at the openable height, 0.75 m.
 *
 * Closed: a painted drawer front with a brass bar handle, flush with the other doors.
 * Open: pulled 0.36 m out into the room, showing a drawer box lit warm orange inside
 * (the "Cyrus opened this" colour) with spoons and forks in it.
 */
const utensilDrawerDefinition = requireOpenableDefinition("kitchenUtensilDrawer");
// The gameplay area extends 10 cm over the dishwasher. Keep the physical drawer in its cabinet.
const dishwasher = requireStationDefinition("kitchenDishwasher").footprint;
const overlap = Math.max(
  0,
  dishwasher.centre.x +
    dishwasher.widthAlongX / 2 -
    (utensilDrawerDefinition.footprint.centre.x - utensilDrawerDefinition.footprint.widthAlongX / 2),
);
const drawerFrontWidthInMetres = utensilDrawerDefinition.footprint.widthAlongX - overlap - 0.01;
const drawerFrontTopHeightInMetres = utensilDrawerDefinition.heightInMetres;
const drawerFrontHeightInMetres = 0.13;
const drawerFrontThicknessInMetres = 0.025;
/** The counter's door fronts sit at the back of this footprint strip; so does the closed drawer. */
const drawerFrontCentreZ = -utensilDrawerDefinition.footprint.depthAlongZ / 2 - 0.02 + drawerFrontThicknessInMetres / 2;
const drawerBoxDepthInMetres = 0.4;
const openDrawerPullDistanceInMetres = 0.36;

export function UtensilDrawerModel({ isOpen }: OpenableModelProps) {
  const drawerFrontCentreY = drawerFrontTopHeightInMetres - drawerFrontHeightInMetres / 2;
  const drawerBoxFloorY = drawerFrontTopHeightInMetres - drawerFrontHeightInMetres + 0.01;
  const drawerBoxCentreZ = drawerFrontCentreZ - drawerFrontThicknessInMetres / 2 - drawerBoxDepthInMetres / 2;
  const insideHighlight = {
    color: gameplayHighlightColors.openedByCyrus,
    glowColor: gameplayHighlightColors.openedByCyrus,
    glowStrength: gameplayHighlightColors.openedByCyrusGlowStrength,
  };
  return (
    <group position={[overlap / 2, 0, isOpen ? openDrawerPullDistanceInMetres : 0]}>
      <ToyBlock
        size={[drawerFrontWidthInMetres, drawerFrontHeightInMetres, drawerFrontThicknessInMetres]}
        cornerRadius={0.012}
        position={[0, drawerFrontCentreY, drawerFrontCentreZ]}
        color={kitchenPaint.frame}
        castShadow={isOpen}
      />
      <BrassRail position={[0, drawerFrontCentreY, drawerFrontCentreZ + drawerFrontThicknessInMetres / 2]} length={0.24} />
      {isOpen && (
        <group>
          {/* Drawer box: orange-lit floor and walls so the open drawer pops out at a glance. */}
          <ToyBlock
            size={[drawerFrontWidthInMetres - 0.04, 0.012, drawerBoxDepthInMetres]}
            position={[0, drawerBoxFloorY, drawerBoxCentreZ]}
            {...insideHighlight}
          />
          {[-1, 1].map((sideSign) => (
            <ToyBlock
              key={sideSign}
              size={[0.015, 0.1, drawerBoxDepthInMetres]}
              position={[sideSign * (drawerFrontWidthInMetres / 2 - 0.028), drawerBoxFloorY + 0.05, drawerBoxCentreZ]}
              {...insideHighlight}
            />
          ))}
          <ToyBlock
            size={[drawerFrontWidthInMetres - 0.04, 0.1, 0.015]}
            position={[0, drawerBoxFloorY + 0.05, drawerBoxCentreZ - drawerBoxDepthInMetres / 2]}
            {...insideHighlight}
          />
          {/* Spoons and forks lying along the drawer. */}
          {[-0.16, -0.05, 0.06, 0.17].map((utensilOffsetX, utensilIndex) => (
            <group
              key={utensilOffsetX}
              position={[utensilOffsetX, drawerBoxFloorY + 0.014, drawerBoxCentreZ]}
              rotation={[Math.PI / 2, 0, 0.08]}
            >
              <ToyCapsule radius={0.007} length={0.18} color={toyPalette.steel} metalness={0.5} roughness={0.3} />
              {utensilIndex % 2 === 0 ? (
                <ToyBall
                  radius={0.025}
                  stretch={[1, 1.4, 0.3]}
                  position={[0, 0.12, 0]}
                  color={toyPalette.steel}
                  metalness={0.5}
                  roughness={0.3}
                />
              ) : (
                [-0.012, 0, 0.012].map((tineOffsetX) => (
                  <ToyBlock
                    key={tineOffsetX}
                    size={[0.005, 0.05, 0.004]}
                    position={[tineOffsetX, 0.12, 0]}
                    color={toyPalette.steel}
                  />
                ))
              )}
            </group>
          ))}
        </group>
      )}
    </group>
  );
}
