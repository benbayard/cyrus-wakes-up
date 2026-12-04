import {
  gameplayHighlightColors,
  type OpenableModelProps,
  requireOpenableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCapsule } from "./toy-primitives.tsx";

/**
 * The kitchen utensil drawer (openable). Drawn around its footprint centre, which is the
 * 0.1 m strip just in front of the counter; the drawer front is 0.6 m wide (the footprint
 * width) and its top edge is at the openable height, 0.75 m.
 *
 * Closed: just a mint drawer front with a steel bar handle, flush with the other doors.
 * Open: pulled 0.36 m out into the room, showing a drawer box lit warm orange inside
 * (the "Cyrus opened this" colour) with spoons and forks in it.
 */
const utensilDrawerDefinition = requireOpenableDefinition("kitchenUtensilDrawer");
const drawerFrontWidthInMetres = utensilDrawerDefinition.footprint.widthAlongX - 0.02;
const drawerFrontTopHeightInMetres = utensilDrawerDefinition.heightInMetres;
const drawerFrontHeightInMetres = 0.13;
const drawerFrontThicknessInMetres = 0.03;
/** The counter's door fronts sit at the back of this footprint strip; so does the closed drawer. */
const drawerFrontCentreZ = -utensilDrawerDefinition.footprint.depthAlongZ / 2 + drawerFrontThicknessInMetres / 2;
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
    <group position={[0, 0, isOpen ? openDrawerPullDistanceInMetres : 0]}>
      <ToyBlock
        size={[drawerFrontWidthInMetres, drawerFrontHeightInMetres, drawerFrontThicknessInMetres]}
        cornerRadius={0.012}
        position={[0, drawerFrontCentreY, drawerFrontCentreZ]}
        color="#7cc6b6"
        castShadow={isOpen}
      />
      <ToyBlock
        size={[0.22, 0.022, 0.022]}
        cornerRadius={0.008}
        position={[0, drawerFrontCentreY, drawerFrontCentreZ + drawerFrontThicknessInMetres / 2 + 0.02]}
        color={toyPalette.steel}
        metalness={0.4}
        roughness={0.35}
      />
      {[-1, 1].map((sideSign) => (
        <ToyBlock
          key={sideSign}
          size={[0.018, 0.018, 0.022]}
          position={[sideSign * 0.1, drawerFrontCentreY, drawerFrontCentreZ + drawerFrontThicknessInMetres / 2 + 0.01]}
          color={toyPalette.steel}
        />
      ))}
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
