import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The front door at the east end of the hallway (a station). It's set into the east
 * wall, so it faces west (-x): built facing +z like the other models, 0.8 m wide (the
 * footprint's z size) and turned a quarter turn. The door is the full station height
 * (2 m), taller than the 1.2 m dollhouse walls, so it stands proud of the wall like a
 * real front door. A coral door, white frame, brass knob, a balloon tied to the handle
 * for the party, and a welcome mat on the floor in front.
 */
const frontDoorDefinition = requireStationDefinition("hallwayFrontDoor");
const doorwayWidthInMetres = frontDoorDefinition.footprint.depthAlongZ;
const doorwayDepthInMetres = frontDoorDefinition.footprint.widthAlongX;
const doorHeightInMetres = frontDoorDefinition.heightInMetres;
const frameThicknessInMetres = 0.06;

export function FrontDoorModel() {
  const doorSlabWidth = doorwayWidthInMetres - frameThicknessInMetres * 2;
  const doorSlabHeight = doorHeightInMetres - frameThicknessInMetres;
  const doorFaceZ = -doorwayDepthInMetres / 2 + 0.1;
  return (
    // A quarter turn clockwise seen from above turns the +z front to face -x (into the hallway).
    <group rotation={[0, -Math.PI / 2, 0]}>
      {[-1, 1].map((sideSign) => (
        <ToyBlock
          key={sideSign}
          size={[frameThicknessInMetres, doorHeightInMetres, 0.12]}
          position={[
            sideSign * (doorwayWidthInMetres / 2 - frameThicknessInMetres / 2),
            doorHeightInMetres / 2,
            doorFaceZ - 0.02,
          ]}
          color={toyPalette.white}
          castShadow
        />
      ))}
      <ToyBlock
        size={[doorwayWidthInMetres, frameThicknessInMetres, 0.12]}
        position={[0, doorHeightInMetres - frameThicknessInMetres / 2, doorFaceZ - 0.02]}
        color={toyPalette.white}
      />
      <ToyBlock
        size={[doorSlabWidth, doorSlabHeight, 0.05]}
        cornerRadius={0.01}
        position={[0, doorSlabHeight / 2, doorFaceZ - 0.025]}
        color="#e8665a"
        castShadow
      />
      {/* Raised panels and a little round window. */}
      {[0.45, 1.15].map((panelCentreY) => (
        <ToyBlock
          key={panelCentreY}
          size={[doorSlabWidth - 0.2, 0.5, 0.012]}
          cornerRadius={0.004}
          position={[0, panelCentreY, doorFaceZ + 0.003]}
          color="#f07c6f"
        />
      ))}
      <ToyCylinder
        radius={0.11}
        height={0.015}
        position={[0, 1.65, doorFaceZ + 0.003]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#bfe6ff"
        glowColor="#bfe6ff"
        glowStrength={0.4}
      />
      <ToyBall
        radius={0.032}
        position={[doorSlabWidth / 2 - 0.08, 1.0, doorFaceZ + 0.03]}
        color={toyPalette.gold}
        metalness={0.6}
        roughness={0.25}
      />
      {/* A party balloon tied to the handle. */}
      <ToyCylinder
        radius={0.003}
        height={0.55}
        isTiny
        position={[doorSlabWidth / 2 - 0.08, 1.28, doorFaceZ + 0.05]}
        color={toyPalette.white}
      />
      <ToyBall
        radius={0.11}
        stretch={[1, 1.18, 1]}
        position={[doorSlabWidth / 2 - 0.08, 1.67, doorFaceZ + 0.06]}
        color={toyPalette.partyBlue}
        roughness={0.25}
      />
      {/* Welcome mat just inside, flat on the floor. */}
      <ToyBlock
        size={[doorSlabWidth, 0.012, 0.4]}
        cornerRadius={0.004}
        position={[0, 0.006, doorFaceZ + 0.28]}
        color="#c98b55"
        roughness={0.95}
      />
    </group>
  );
}
