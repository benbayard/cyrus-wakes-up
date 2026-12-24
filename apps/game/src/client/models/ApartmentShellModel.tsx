import { type ApartmentRoomArea, apartmentOuterBounds, apartmentRoomAreas } from "@cyrus/shared/apartment";
import type { Vector3Tuple } from "three";
import { BakedStaticModel } from "./BakedStaticModel.tsx";
import { getFloorMap } from "./floor-finish.ts";
import { LivingRoomWallArt, RoofModel } from "./HouseDetails.tsx";
import { buildMergedColouredGeometry, type ColouredPieceDescription, MergedColouredMesh } from "./toy-primitives.tsx";
import { WindowFrame, type WindowOpening, WindowView } from "./WindowModel.tsx";

/** Full-height walls along the three sides the cameras look towards. Both cameras follow
 * from the south, where the cut stays low enough to see Cyrus even at the skirting board. */
const { x: width, z: depth } = apartmentOuterBounds.maximumCorner;
const height = 2.48;
const thickness = 0.17;
const cutawayHeight = 0.14;
const cream = "#fff2d9";
const timber = "#995c3e";
const paint: Record<ApartmentRoomArea["roomIdentifier"], string> = {
  livingRoom: "#f3c89f",
  kitchen: "#d2e6d5",
  nursery: "#f6d7b7",
  bathroom: "#bcdfe0",
};

interface Wall {
  readonly origin: Vector3Tuple;
  readonly rotation: number;
  readonly length: number;
  readonly room: ApartmentRoomArea["roomIdentifier"];
  readonly opening?: WindowOpening;
}

// Local x runs left to right when inside facing a wall. Local z measures into the room.
const walls: Wall[] = [];
for (const { minimumCorner: start, maximumCorner: end, roomIdentifier: room } of apartmentRoomAreas) {
  if (start.z === 0) {
    const opening =
      room === "kitchen"
        ? { middle: 8.6 - start.x, width: 1.38, bottom: 1.2, top: 2.08, view: 2 }
        : { middle: 3.93, width: 1.57, bottom: 0.74, top: 1.86, curtain: "#d76754", view: 1 };
    walls.push({ origin: [start.x, 0, 0], rotation: 0, length: end.x - start.x, room, opening });
  }
  if (start.x === 0) {
    const opening =
      room === "nursery"
        ? { middle: 2.43, width: 1.38, bottom: 0.75, top: 2.02, curtain: "#739c95", view: 2 }
        : { middle: 2.63, width: 1.86, bottom: 0.74, top: 2.02, curtain: "#d76754", view: 0 };
    walls.push({ origin: [0, 0, end.z], rotation: Math.PI / 2, length: end.z - start.z, room, opening });
  }
  if (end.x === width) {
    walls.push({ origin: [width, 0, start.z], rotation: -Math.PI / 2, length: end.z - start.z, room });
  }
}

function box(centre: Vector3Tuple, size: Vector3Tuple, color: string): ColouredPieceDescription {
  return { shape: "box", centre, size, color };
}

function buildWall({ length, room, opening }: Wall) {
  const pieces: ColouredPieceDescription[] = [];
  const board = (x1: number, x2: number, y1: number, y2: number) => {
    pieces.push(box([(x1 + x2) / 2, (y1 + y2) / 2, -thickness / 2], [x2 - x1, y2 - y1, thickness], paint[room]));
  };
  if (opening) {
    const left = opening.middle - opening.width / 2;
    const right = opening.middle + opening.width / 2;
    board(0, left, 0, height);
    board(right, length, 0, height);
    board(left, right, 0, opening.bottom);
    board(left, right, opening.top, height);
  } else {
    board(0, length, 0, height);
  }
  // Stepped cornice, oak cap and a moulded baseboard.
  pieces.push(
    box([length / 2, height - 0.055, 0.012], [length, 0.11, 0.03], cream),
    box([length / 2, height - 0.024, 0.033], [length, 0.048, 0.056], cream),
    box([length / 2, height + 0.025, -0.062], [length, 0.05, 0.25], timber),
    box([length / 2, 0.07, 0.019], [length, 0.14, 0.04], cream),
    box([length / 2, 0.125, 0.037], [length, 0.03, 0.024], "#f2dbb7"),
  );
  if (room === "nursery" || room === "livingRoom") {
    const panels = Math.round(length / 0.58);
    pieces.push(
      box([length / 2, 0.39, 0.006], [length, 0.52, 0.018], room === "nursery" ? "#87b9ad" : "#edd7b8"),
      box([length / 2, 0.65, 0.028], [length, 0.05, 0.06], cream),
      box([length / 2, 0.608, 0.016], [length, 0.03, 0.032], "#d7ae82"),
    );
    for (let i = 1; i < panels; i++) pieces.push(box([(i * length) / panels, 0.383, 0.022], [0.047, 0.485, 0.025], cream));
  }
  return buildMergedColouredGeometry(pieces);
}

const panels = walls.map((wall) => ({ ...wall, geometry: buildWall(wall) }));

const foundation = buildMergedColouredGeometry([
  box([width / 2, -0.11, depth / 2], [width + 0.38, 0.2, depth + 0.38], timber),
  box([width / 2, -0.05, depth / 2], [width + 0.46, 0.096, depth + 0.46], "#c69565"),
  box([width / 2, cutawayHeight / 2, depth + thickness / 2], [width, cutawayHeight, thickness], "#e8cca6"),
  box([width / 2, cutawayHeight + 0.02, depth + thickness / 2], [width, 0.04, 0.22], cream),
  ...[-thickness / 2, width + thickness / 2].flatMap((x) => [
    box([x, height / 2, -thickness / 2], [thickness, height, thickness], cream),
    box([x, height / 2, depth + thickness / 2], [thickness, height, thickness], cream),
    box([x, height + 0.025, depth + thickness / 2], [0.25, 0.05, 0.21], timber),
  ]),
]);

export function ApartmentShellModel() {
  return (
    <group>
      {/* Textured surfaces stay separate. The vertex-colour bake discards texture coordinates. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[width / 2, 0, depth / 2]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial map={getFloorMap()} roughness={0.84} />
      </mesh>
      {panels.map(
        ({ origin, rotation, opening }) =>
          opening && (
            <group key={origin.join()} position={origin} rotation={[0, rotation, 0]}>
              <WindowView opening={opening} />
            </group>
          ),
      )}
      <BakedStaticModel bakeKey="shell">
        <group position={[0, height + 0.025, 0]}>
          <RoofModel />
        </group>
        <LivingRoomWallArt />
        <MergedColouredMesh geometry={foundation} receiveShadow />
        {panels.map(({ origin, rotation, opening, geometry }) => (
          <group key={origin.join()} position={origin} rotation={[0, rotation, 0]}>
            <MergedColouredMesh geometry={geometry} castShadow receiveShadow />
            {opening && <WindowFrame opening={opening} />}
          </group>
        ))}
      </BakedStaticModel>
    </group>
  );
}
