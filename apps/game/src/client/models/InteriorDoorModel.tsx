import type { DoorObjectDefinition } from "@cyrus/shared/apartment";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BoxGeometry, CylinderGeometry, type Group, MeshStandardMaterial, SphereGeometry } from "three";
import { easeMaterialsTowardsFade, isInTheWayOfThisPhonesCamera } from "../scene/fade-when-in-the-way.ts";

/**
 * A full-size door between rooms, drawn around its doorway's centre: a white frame (a post
 * at each side and a beam across the top), and a door slab hanging on hinges at one end.
 * It swings a quarter turn into the room on its `swingsTowards` side, easing there over a
 * moment so both players see it open or shut.
 *
 * Doors are taller than the cut-down walls, so when one stands between your camera and you
 * it fades to see-through (see fade-when-in-the-way.ts). That's why it has its own
 * materials rather than the shared toy ones.
 *
 * The slab is built sticking out along +x from the hinge, then turned so it lies across the
 * doorway when shut.
 */

/** Gap left at each end of the doorway so the slab doesn't scrape the frame. */
const gapAtEachEndInMetres = 0.015;
const slabThicknessInMetres = 0.045;
const frameSizeInMetres = 0.08;
const swingEasingRatePerSecond = 9;
const sharedUnitBox = new BoxGeometry(1, 1, 1);
const sharedKnobGeometry = new SphereGeometry(1, 14, 10);
const sharedHingeGeometry = new CylinderGeometry(1, 1, 1, 10);

type CompassDirection = "north" | "south" | "east" | "west";

/** The y-rotation that points a model's +x axis in a compass direction (north is -z, as on the floor plan). */
const rotationToPointAlongPlusX: Readonly<Record<CompassDirection, number>> = {
  east: 0,
  north: Math.PI / 2,
  west: Math.PI,
  south: -Math.PI / 2,
};

const oppositeDirection: Readonly<Record<CompassDirection, CompassDirection>> = {
  east: "west",
  west: "east",
  north: "south",
  south: "north",
};

/** Where the hinges are (relative to the doorway centre), how long the slab is, and its shut and open angles. */
function describeDoorSwing(door: DoorObjectDefinition) {
  const { widthAlongX, depthAlongZ } = door.footprint;
  const doorwayLength = Math.max(widthAlongX, depthAlongZ);
  const hingeOffsets: Readonly<Record<CompassDirection, [number, number, number]>> = {
    west: [-widthAlongX / 2, 0, 0],
    east: [widthAlongX / 2, 0, 0],
    north: [0, 0, -depthAlongZ / 2],
    south: [0, 0, depthAlongZ / 2],
  };
  // Shut, the slab points from the hinge to the far end of the doorway.
  const shutAngle = rotationToPointAlongPlusX[oppositeDirection[door.hingeEnd]];
  const openTargetAngle = rotationToPointAlongPlusX[door.swingsTowards];
  // A quarter turn either way: take the short way round.
  let swingAngle = openTargetAngle - shutAngle;
  while (swingAngle > Math.PI) {
    swingAngle -= Math.PI * 2;
  }
  while (swingAngle <= -Math.PI) {
    swingAngle += Math.PI * 2;
  }
  return {
    doorwayLength,
    wallRunsAlongX: widthAlongX > depthAlongZ,
    hingePosition: hingeOffsets[door.hingeEnd],
    slabLength: doorwayLength - gapAtEachEndInMetres * 2,
    shutAngle,
    openAngle: shutAngle + swingAngle,
  };
}

export function InteriorDoorModel(props: { readonly door: DoorObjectDefinition; readonly isOpen: boolean }) {
  const { door, isOpen } = props;
  const { doorwayLength, wallRunsAlongX, hingePosition, slabLength, shutAngle, openAngle } = describeDoorSwing(door);
  const hingeGroupRef = useRef<Group>(null);
  // Start already where it should be (no swing when the scene first appears).
  const initialAngle = isOpen ? openAngle : shutAngle;
  const materials = useMemo(
    () => ({
      slab: new MeshStandardMaterial({ color: door.greyboxColor, roughness: 0.7 }),
      panel: new MeshStandardMaterial({ color: "#fbf8f2", roughness: 0.65 }),
      frame: new MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 }),
      brass: new MeshStandardMaterial({ color: "#e3b341", roughness: 0.35, metalness: 0.3 }),
      hinge: new MeshStandardMaterial({ color: "#b9b9b9", roughness: 0.4, metalness: 0.3 }),
    }),
    [door.greyboxColor],
  );
  const allMaterials = useMemo(() => Object.values(materials), [materials]);
  const { centre, widthAlongX, depthAlongZ } = door.footprint;

  useFrame((_frameState, secondsSinceLastFrame) => {
    const hingeGroup = hingeGroupRef.current;
    if (hingeGroup) {
      const targetAngle = isOpen ? openAngle : shutAngle;
      const easingFraction = 1 - Math.exp(-swingEasingRatePerSecond * Math.min(secondsSinceLastFrame, 0.1));
      hingeGroup.rotation.y += (targetAngle - hingeGroup.rotation.y) * easingFraction;
    }
    // An open door sticks out into the room it swings into, so count that too when deciding if it's in the way.
    const reachesSouthTo = centre.z + depthAlongZ / 2 + (isOpen && door.swingsTowards === "south" ? doorwayLength : 0);
    const isInTheWay = isInTheWayOfThisPhonesCamera(
      reachesSouthTo,
      centre.x - widthAlongX / 2 - (isOpen && door.swingsTowards === "west" ? doorwayLength : 0),
      centre.x + widthAlongX / 2 + (isOpen && door.swingsTowards === "east" ? doorwayLength : 0),
    );
    easeMaterialsTowardsFade(allMaterials, isInTheWay, secondsSinceLastFrame);
  });

  const doorHeight = door.heightInMetres;
  const slabHeight = doorHeight - 0.03;
  const panelInsetFromEdges = 0.1;
  const panelGap = 0.08;
  const panelHeight = (slabHeight - panelInsetFromEdges * 2 - panelGap) / 2;
  const panelWidth = slabLength - panelInsetFromEdges * 2;
  const slabMiddleAlongX = gapAtEachEndInMetres + slabLength / 2;
  const knobHeight = 0.95;
  return (
    <group>
      {/* The frame, built along x and turned for doors in north–south walls. */}
      <group rotation={[0, wallRunsAlongX ? 0 : Math.PI / 2, 0]}>
        {[-1, 1].map((sideSign) => (
          <mesh
            key={sideSign}
            geometry={sharedUnitBox}
            material={materials.frame}
            position={[sideSign * (doorwayLength / 2 + frameSizeInMetres / 2), (doorHeight + frameSizeInMetres) / 2, 0]}
            scale={[frameSizeInMetres, doorHeight + frameSizeInMetres, 0.14]}
            castShadow
          />
        ))}
        <mesh
          geometry={sharedUnitBox}
          material={materials.frame}
          position={[0, doorHeight + frameSizeInMetres / 2, 0]}
          scale={[doorwayLength + frameSizeInMetres * 2, frameSizeInMetres, 0.14]}
          castShadow
        />
      </group>

      <group position={hingePosition}>
        <group ref={hingeGroupRef} rotation={[0, initialAngle, 0]}>
          <mesh
            geometry={sharedUnitBox}
            material={materials.slab}
            position={[slabMiddleAlongX, slabHeight / 2 + 0.01, 0]}
            scale={[slabLength, slabHeight, slabThicknessInMetres]}
            castShadow
          />
          {[-1, 1].map((faceSign) => (
            <group key={faceSign}>
              {/* Two raised panels on each face, so it reads as a door and not a board. */}
              {[0, 1].map((panelIndex) => (
                <mesh
                  key={panelIndex}
                  geometry={sharedUnitBox}
                  material={materials.panel}
                  position={[
                    slabMiddleAlongX,
                    0.01 + panelInsetFromEdges + panelHeight / 2 + panelIndex * (panelHeight + panelGap),
                    faceSign * (slabThicknessInMetres / 2 + 0.005),
                  ]}
                  scale={[panelWidth, panelHeight, 0.01]}
                />
              ))}
              {/* A round brass knob near the free end, at grown-up hand height (well out of Cyrus's reach). */}
              <mesh
                geometry={sharedKnobGeometry}
                material={materials.brass}
                position={[gapAtEachEndInMetres + slabLength - 0.1, knobHeight, faceSign * (slabThicknessInMetres / 2 + 0.035)]}
                scale={0.032}
              />
            </group>
          ))}
          {/* Three hinges on the hinge edge. */}
          {[0.25, doorHeight / 2, doorHeight - 0.25].map((hingeHeight) => (
            <mesh
              key={hingeHeight}
              geometry={sharedHingeGeometry}
              material={materials.hinge}
              position={[0.01, hingeHeight, 0]}
              scale={[0.014, 0.09, 0.014]}
            />
          ))}
        </group>
      </group>
    </group>
  );
}
