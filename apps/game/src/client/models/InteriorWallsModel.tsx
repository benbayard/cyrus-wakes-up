import {
  type InteriorWallSegment,
  interiorWallHeightInMetres,
  interiorWallSegments,
  interiorWallThicknessInMetres,
} from "@cyrus/shared/apartment";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BoxGeometry, MeshStandardMaterial } from "three";
import { easeMaterialsTowardsFade, isInTheWayOfThisPhonesCamera } from "../scene/fade-when-in-the-way.ts";

/**
 * The walls between rooms, as tall as the outer walls, each with a white cap along its
 * top. Where they go comes from the shared layout (the rules use the same walls for
 * collisions). Unlike the rest of the building these aren't baked into one mesh: a wall
 * standing between your camera and you fades to see-through, so each one needs its own
 * material.
 */

const wallColor = "#f1e6d6";
const capColor = "#ffffff";
const capHeightInMetres = 0.03;
const sharedUnitBox = new BoxGeometry(1, 1, 1);

function InteriorWallSegmentModel({ segment }: { readonly segment: InteriorWallSegment }) {
  // Each wall has its own materials, so fading one doesn't fade the others.
  const materials = useMemo(
    () => ({
      wall: new MeshStandardMaterial({ color: wallColor, roughness: 0.9 }),
      cap: new MeshStandardMaterial({ color: capColor, roughness: 0.6 }),
    }),
    [],
  );
  const length = segment.to - segment.from;
  const middle = (segment.from + segment.to) / 2;
  const runsAlongX = segment.runsAlongAxis === "x";
  const centreX = runsAlongX ? middle : segment.fixedCoordinate;
  const centreZ = runsAlongX ? segment.fixedCoordinate : middle;
  const sizeAlongX = runsAlongX ? length : interiorWallThicknessInMetres;
  const sizeAlongZ = runsAlongX ? interiorWallThicknessInMetres : length;

  useFrame((_frameState, secondsSinceLastFrame) => {
    // Walls running north–south are side-on to the cameras, so only east–west walls can be in the way.
    const isInTheWay =
      runsAlongX &&
      isInTheWayOfThisPhonesCamera(segment.fixedCoordinate + interiorWallThicknessInMetres / 2, segment.from, segment.to);
    easeMaterialsTowardsFade([materials.wall, materials.cap], isInTheWay, secondsSinceLastFrame);
  });

  return (
    <group position={[centreX, 0, centreZ]}>
      <mesh
        geometry={sharedUnitBox}
        material={materials.wall}
        position={[0, interiorWallHeightInMetres / 2, 0]}
        scale={[sizeAlongX, interiorWallHeightInMetres, sizeAlongZ]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={sharedUnitBox}
        material={materials.cap}
        position={[0, interiorWallHeightInMetres + capHeightInMetres / 2, 0]}
        scale={[sizeAlongX + 0.02, capHeightInMetres, sizeAlongZ + 0.02]}
      />
    </group>
  );
}

export function InteriorWallsModel() {
  return (
    <group>
      {interiorWallSegments.map((segment) => (
        <InteriorWallSegmentModel key={`${segment.runsAlongAxis}|${segment.fixedCoordinate}|${segment.from}`} segment={segment} />
      ))}
    </group>
  );
}
