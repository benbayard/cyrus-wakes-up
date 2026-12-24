import {
  apartmentRoomAreas,
  interiorWallHeightInMetres as height,
  type InteriorWallSegment,
  interiorWallSegments,
  interiorWallThicknessInMetres as thickness,
} from "@cyrus/shared/apartment";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { MeshStandardMaterial, type Vector3Tuple } from "three";
import { easeMaterialsTowardsFade, isInTheWayOfThisPhonesCamera } from "../scene/fade-when-in-the-way.ts";
import { buildMergedColouredGeometry, type ColouredPieceDescription } from "./toy-primitives.tsx";

const ivory = "#fff3d9";
const brass = "#d79e59";
const teal = "#79afa7";

// Everything faces +z in the plane of the wall. The thin artwork sits just above
// the surface so it can fade out with its own stretch of wall.
function mural(pieces: ColouredPieceDescription[], center: number) {
  function dot(x: number, y: number, radius: number, color: string, z = 0.064) {
    pieces.push({ shape: "sphere", centre: [center + x, y, z], size: [radius * 2, radius * 2, 0.009], color });
  }
  // Lay each colour on flat quads following the arc. Offsetting adjacent bands by a
  // hair keeps their edges from fighting at the bends.
  for (const [band, color] of ["#ce6050", "#f4904f", "#fbc257", "#7eb49b", "#5c8eaa"].entries()) {
    const radius = 0.56 - band * 0.063;
    for (let step = 0; step < 20; step++) {
      const angle = (Math.PI * (step + 0.5)) / 20;
      pieces.push({
        shape: "floorQuad",
        centre: [center + Math.cos(angle) * radius, 0.54 + Math.sin(angle) * radius, 0.055 + band * 0.001],
        size: [0.066, 0, ((radius + 0.035) * Math.PI) / 20],
        rotation: [Math.PI / 2, angle, 0],
        color,
      });
    }
  }
  for (const side of [-1, 1]) {
    dot(side * 0.47, 0.56, 0.127, ivory);
    dot(side * 0.61, 0.54, 0.09, ivory, 0.066);
    dot(side * 0.32, 0.535, 0.078, ivory, 0.065);
    dot(side * 0.8, 0.94, 0.055, "#ecad49");
  }
}

function towelRail(pieces: ColouredPieceDescription[], center: number) {
  pieces.push({
    shape: "cylinder",
    centre: [center, 0.985, 0.152],
    size: [0.029, 1.14, 0.029],
    rotation: [0, 0, Math.PI / 2],
    color: brass,
  });
  for (const side of [-1, 1]) {
    pieces.push(
      {
        shape: "cylinder",
        centre: [center + side * 0.566, 0.985, 0.102],
        size: [0.042, 0.116, 0.042],
        rotation: [Math.PI / 2, 0, 0],
        color: brass,
      },
      { shape: "sphere", centre: [center + side * 0.566, 0.985, 0.151], size: [0.06, 0.06, 0.06], color: brass },
    );
    const x = center + side * 0.24;
    const color = side < 0 ? "#54829a" : "#de795c";
    const length = side < 0 ? 0.64 : 0.5;
    pieces.push(
      { shape: "cylinder", centre: [x, 0.984, 0.152], size: [0.076, 0.407, 0.076], rotation: [0, 0, Math.PI / 2], color },
      { shape: "box", centre: [x, 0.985 - length / 2, 0.15], size: [0.407, length, 0.078], color },
    );
    for (const stripe of [0.06, 0.099]) {
      pieces.push({ shape: "box", centre: [x, 0.985 - length + stripe, 0.191], size: [0.407, 0.017, 0.005], color: ivory });
    }
  }
}

function buildWall(segment: InteriorWallSegment) {
  const { from, to, fixedCoordinate } = segment;
  const middle = (from + to) / 2;
  const length = to - from;
  const runsAlongX = segment.runsAlongAxis === "x";
  const core = buildMergedColouredGeometry([
    { shape: "box", size: [length, height, thickness], centre: [middle, height / 2, 0], color: "#f6d8b3" },
    { shape: "box", size: [length + 0.01, 0.04, thickness + 0.02], centre: [middle, height + 0.02, 0], color: ivory },
  ]);
  const trim: ColouredPieceDescription[] = [];
  const board = (x: number, y: number, z: number, size: Vector3Tuple, color: string) => {
    trim.push({ shape: "box", centre: [x, y, z], size, color });
  };
  board(middle, 0.072, 0, [length, 0.144, thickness + 0.052], ivory);
  if (runsAlongX) {
    // One wall segment can span two rooms, so split the panelling at the room boundary.
    for (const room of apartmentRoomAreas) {
      if (room.minimumCorner.z !== fixedCoordinate) continue;
      const left = Math.max(from, room.minimumCorner.x);
      const right = Math.min(to, room.maximumCorner.x);
      if (right <= left) continue;
      const width = right - left;
      const center = (left + right) / 2;
      if (room.roomIdentifier === "nursery") {
        board(center, 0.275, 0.056, [width, 0.27, 0.017], teal);
        board(center, 0.41, 0.066, [width, 0.05, 0.03], ivory);
        const panels = Math.round(width / 0.58);
        for (let i = 1; i < panels; i++) board(left + (i * width) / panels, 0.26, 0.063, [0.042, 0.25, 0.018], ivory);
        if (width > 2 && from === 0) mural(trim, center);
        else if (width > 2) {
          // Three framed botanical studies.
          for (const side of [-1, 0, 1]) {
            const x = center + side * 0.59;
            board(x, 0.824, 0.069, [0.45, 0.535, 0.04], "#aa7048");
            board(x, 0.824, 0.089, [0.402, 0.487, 0.01], ivory);
            board(x, 0.786, 0.096, [0.013, 0.27, 0.004], "#548877");
            for (const sign of [-1, 1]) {
              trim.push({
                shape: "sphere",
                centre: [x + sign * 0.06, 0.787 + sign * 0.038, 0.098],
                size: [0.081, 0.138, 0.005],
                rotation: [0, 0, -sign * 0.95],
                color: teal,
              });
            }
            trim.push({
              shape: "sphere",
              centre: [x, 0.921, 0.105],
              size: [0.148, 0.153, 0.018],
              color: side === 0 ? "#e4ac45" : "#d98168",
            });
          }
        }
      } else {
        board(center, 0.656, 0.05, [width, 1.085, 0.011], "#b7d9d7");
        board(center, 0.716, 0.062, [width, 0.038, 0.02], ivory);
        for (let x = left + 0.215; x < right - 0.1; x += 0.215) board(x, 0.42, 0.056, [0.008, 0.56, 0.004], ivory);
        for (const y of [0.326, 0.512]) board(center, y, 0.057, [width, 0.008, 0.004], ivory);
        if (width > 1.65) towelRail(trim, center);
      }
    }
  }
  return { segment, core, trim: buildMergedColouredGeometry(trim) };
}

const walls = interiorWallSegments.map(buildWall);

function InteriorWallSegmentModel({ wall }: { readonly wall: ReturnType<typeof buildWall> }) {
  const { segment } = wall;
  const runsAlongX = segment.runsAlongAxis === "x";
  const materials = useMemo(
    () =>
      [
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      ] as const,
    [],
  );

  useFrame((_frameState, secondsSinceLastFrame) => {
    const isInTheWay =
      runsAlongX && isInTheWayOfThisPhonesCamera(segment.fixedCoordinate + thickness / 2, segment.from, segment.to);
    easeMaterialsTowardsFade(materials, isInTheWay, secondsSinceLastFrame);
    // Keep the original silhouette when faded. Several see-through layers of trim would
    // otherwise cover a character just when the player needs to see through this wall.
    materials[1].opacity = Math.max(0, (materials[0].opacity - 0.25) / 0.75);
    materials[1].visible = materials[1].opacity > 0;
  });

  return (
    <group
      position={runsAlongX ? [0, 0, segment.fixedCoordinate] : [segment.fixedCoordinate, 0, 0]}
      rotation={[0, runsAlongX ? 0 : -Math.PI / 2, 0]}
    >
      <mesh geometry={wall.core} material={materials[0]} castShadow receiveShadow />
      <mesh geometry={wall.trim} material={materials[1]} receiveShadow />
    </group>
  );
}

export function InteriorWallsModel() {
  return (
    <group>
      {walls.map((wall) => (
        <InteriorWallSegmentModel key={wall.core.uuid} wall={wall} />
      ))}
    </group>
  );
}
