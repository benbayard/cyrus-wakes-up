import { type ApartmentRoomArea, apartmentOuterBounds, apartmentRoomAreas } from "@cyrus/shared/apartment";
import { toyPalette } from "./model-palette-and-definitions.ts";
import { buildMergedColouredGeometry, type ColouredPieceDescription, MergedColouredMesh, ToyBlock } from "./toy-primitives.tsx";

/**
 * The apartment itself: floors, walls, low interior wall stubs with door frames, and
 * windows. None of it affects gameplay (the rules only know the outer bounds and the
 * furniture footprints), so it's all baked into two merged meshes (floors, walls) plus
 * three window panes: a handful of draw calls for the whole building.
 *
 * Camera rules this has to respect:
 * - The follow cameras sit south of the player (often outside the south wall) looking
 *   north, so the south wall stays a 0.25 m "dollhouse cutaway" baseboard.
 * - Interior walls are only 0.45 m stubs at the room edges plus thin 0.9 m door posts,
 *   leaving wide openings on the natural walking routes; you can see over them from both
 *   cameras, and there are no collisions with them, so they mustn't sit where people walk.
 */

const { minimumCorner: apartmentMinimumCorner, maximumCorner: apartmentMaximumCorner } = apartmentOuterBounds;
const outerWallHeightInMetres = 1.2;
const outerWallThicknessInMetres = 0.15;
const cutawayWallHeightInMetres = 0.25;
const interiorStubHeightInMetres = 0.45;
const interiorStubThicknessInMetres = 0.1;
const doorFramePostSizeInMetres = 0.08;
const doorFramePostHeightInMetres = 0.9;
const wallColor = "#f6efe6";
const trimColor = "#ffffff";

// ── Floors ───────────────────────────────────────────────────────────────────

/** Grout and plank-gap lines float this far above the floor quads (enough to never flicker). */
const floorLineHeightInMetres = 0.0015;
const plankGapColor = "#8a6440";

interface RoomFloorStyle {
  readonly pattern: "planksAlongX" | "checkerTiles" | "carpet";
  readonly colors: readonly string[];
  /** Plank width or tile size in metres. */
  readonly patternSizeInMetres: number;
  readonly groutColor?: string;
}

/** Wood in the living room and hallway, tiles in the kitchen and bathroom, soft carpet in the nursery. */
const floorStylesByRoom: Readonly<Record<ApartmentRoomArea["roomIdentifier"], RoomFloorStyle>> = {
  livingRoom: { pattern: "planksAlongX", colors: ["#e0b98a", "#d6ad7c", "#e8c597"], patternSizeInMetres: 0.25 },
  hallway: { pattern: "planksAlongX", colors: ["#c39566", "#b98a5e", "#cb9f70"], patternSizeInMetres: 0.2 },
  kitchen: { pattern: "checkerTiles", colors: ["#fdfaf3", "#cfe6dc"], patternSizeInMetres: 0.5, groutColor: "#b9c4bf" },
  bathroom: { pattern: "checkerTiles", colors: ["#ffffff", "#bfe6f2"], patternSizeInMetres: 0.33, groutColor: "#a9c2ca" },
  nursery: { pattern: "carpet", colors: ["#efcde3", "#f7e1ef"], patternSizeInMetres: 0.6 },
};

function buildRoomFloorPieces(roomArea: ApartmentRoomArea): ColouredPieceDescription[] {
  const style = floorStylesByRoom[roomArea.roomIdentifier];
  const { minimumCorner, maximumCorner } = roomArea;
  const roomWidth = maximumCorner.x - minimumCorner.x;
  const roomDepth = maximumCorner.z - minimumCorner.z;
  const roomCentre: [number, number, number] = [minimumCorner.x + roomWidth / 2, 0, minimumCorner.z + roomDepth / 2];
  const pieceColor = (pieceIndex: number) => style.colors[pieceIndex % style.colors.length] ?? roomArea.greyboxFloorColor;
  const floorPieces: ColouredPieceDescription[] = [];

  if (style.pattern === "carpet") {
    // A plain carpet with a soft lighter dot every so often, like a printed nursery rug.
    floorPieces.push({
      shape: "floorQuad",
      size: [roomWidth, 0, roomDepth],
      centre: roomCentre,
      color: pieceColor(0),
    });
    for (
      let dotX = minimumCorner.x + style.patternSizeInMetres;
      dotX < maximumCorner.x - 0.2;
      dotX += style.patternSizeInMetres
    ) {
      for (
        let dotZ = minimumCorner.z + style.patternSizeInMetres / 2;
        dotZ < maximumCorner.z - 0.2;
        dotZ += style.patternSizeInMetres
      ) {
        floorPieces.push({
          shape: "floorQuad",
          size: [0.09, 0, 0.09],
          centre: [dotX, 0.001, dotZ],
          rotation: [0, Math.PI / 4, 0],
          color: pieceColor(1),
        });
      }
    }
    return floorPieces;
  }

  if (style.pattern === "checkerTiles") {
    const tileColumnCount = Math.round(roomWidth / style.patternSizeInMetres);
    const tileRowCount = Math.round(roomDepth / style.patternSizeInMetres);
    const tileWidth = roomWidth / tileColumnCount;
    const tileDepth = roomDepth / tileRowCount;
    for (let columnIndex = 0; columnIndex < tileColumnCount; columnIndex += 1) {
      for (let rowIndex = 0; rowIndex < tileRowCount; rowIndex += 1) {
        floorPieces.push({
          shape: "floorQuad",
          size: [tileWidth, 0, tileDepth],
          centre: [minimumCorner.x + (columnIndex + 0.5) * tileWidth, 0, minimumCorner.z + (rowIndex + 0.5) * tileDepth],
          color: pieceColor(columnIndex + rowIndex),
        });
      }
    }
    // Grout as thin strips along the tile edges.
    for (let columnIndex = 1; columnIndex < tileColumnCount; columnIndex += 1) {
      floorPieces.push({
        shape: "floorQuad",
        size: [0.012, 0, roomDepth],
        centre: [minimumCorner.x + columnIndex * tileWidth, floorLineHeightInMetres, roomCentre[2]],
        color: style.groutColor ?? "#999999",
      });
    }
    for (let rowIndex = 1; rowIndex < tileRowCount; rowIndex += 1) {
      floorPieces.push({
        shape: "floorQuad",
        size: [roomWidth, 0, 0.012],
        centre: [roomCentre[0], floorLineHeightInMetres, minimumCorner.z + rowIndex * tileDepth],
        color: style.groutColor ?? "#999999",
      });
    }
    return floorPieces;
  }

  // Planks run along x in rows; every other row's joints are offset half a plank, like real floorboards.
  const plankLengthInMetres = 1.5;
  const plankRowCount = Math.round(roomDepth / style.patternSizeInMetres);
  const plankRowDepth = roomDepth / plankRowCount;
  for (let rowIndex = 0; rowIndex < plankRowCount; rowIndex += 1) {
    const jointOffset = (rowIndex % 3) * (plankLengthInMetres / 3);
    let plankStartX = minimumCorner.x - jointOffset;
    let plankIndex = rowIndex;
    while (plankStartX < maximumCorner.x) {
      const visibleStartX = Math.max(plankStartX, minimumCorner.x);
      const visibleEndX = Math.min(plankStartX + plankLengthInMetres, maximumCorner.x);
      floorPieces.push({
        shape: "floorQuad",
        size: [visibleEndX - visibleStartX, 0, plankRowDepth],
        centre: [(visibleStartX + visibleEndX) / 2, 0, minimumCorner.z + (rowIndex + 0.5) * plankRowDepth],
        color: pieceColor(plankIndex),
      });
      if (plankStartX + plankLengthInMetres < maximumCorner.x) {
        floorPieces.push({
          shape: "floorQuad",
          size: [0.008, 0, plankRowDepth],
          centre: [
            plankStartX + plankLengthInMetres,
            floorLineHeightInMetres,
            minimumCorner.z + (rowIndex + 0.5) * plankRowDepth,
          ],
          color: plankGapColor,
        });
      }
      plankStartX += plankLengthInMetres;
      plankIndex += 1;
    }
  }
  // Dark lines between the plank rows (drawn as thin strips, not a second full floor underneath,
  // which would double the pixels the phone has to shade for the whole floor).
  for (let rowIndex = 1; rowIndex < plankRowCount; rowIndex += 1) {
    floorPieces.push({
      shape: "floorQuad",
      size: [roomWidth, 0, 0.008],
      centre: [roomCentre[0], floorLineHeightInMetres, minimumCorner.z + rowIndex * plankRowDepth],
      color: plankGapColor,
    });
  }
  return floorPieces;
}

const allFloorsGeometry = buildMergedColouredGeometry(apartmentRoomAreas.flatMap(buildRoomFloorPieces));

// ── Walls ────────────────────────────────────────────────────────────────────

/** Paint colour on the inside of the outer walls, per room, so each room has its own mood. */
const wallPaintByRoom: Readonly<Record<ApartmentRoomArea["roomIdentifier"], string>> = {
  livingRoom: "#fde3cf",
  kitchen: "#dff3ea",
  hallway: "#f3ead8",
  nursery: "#ebe0fb",
  bathroom: "#d9eef7",
};

function boxBetween(options: {
  readonly fromX: number;
  readonly toX: number;
  readonly fromY: number;
  readonly toY: number;
  readonly fromZ: number;
  readonly toZ: number;
  readonly color: string;
}): ColouredPieceDescription {
  return {
    shape: "box",
    size: [options.toX - options.fromX, options.toY - options.fromY, options.toZ - options.fromZ],
    centre: [(options.fromX + options.toX) / 2, (options.fromY + options.toY) / 2, (options.fromZ + options.toZ) / 2],
    color: options.color,
  };
}

/** Interior wall stubs, by the line they sit on. Gaps between them are the doorways. */
const interiorWallStubs: readonly {
  readonly alongAxis: "x" | "z";
  readonly fixedCoordinate: number;
  readonly from: number;
  readonly to: number;
}[] = [
  // Living room | kitchen (open plan): short stubs at each end.
  { alongAxis: "z", fixedCoordinate: 6, from: 0, to: 0.9 },
  { alongAxis: "z", fixedCoordinate: 6, from: 4.1, to: 5 },
  // Living room & kitchen | hallway.
  { alongAxis: "x", fixedCoordinate: 5, from: 0, to: 1.3 },
  { alongAxis: "x", fixedCoordinate: 5, from: 4.6, to: 7.6 },
  { alongAxis: "x", fixedCoordinate: 5, from: 10.2, to: 12 },
  // Hallway | nursery & bathroom.
  { alongAxis: "x", fixedCoordinate: 6, from: 0, to: 1.8 },
  { alongAxis: "x", fixedCoordinate: 6, from: 4.6, to: 7.8 },
  { alongAxis: "x", fixedCoordinate: 6, from: 10.4, to: 12 },
  // Nursery | bathroom.
  { alongAxis: "z", fixedCoordinate: 7, from: 6, to: 6.8 },
  { alongAxis: "z", fixedCoordinate: 7, from: 8.2, to: 9 },
];

/** Doorways marked with a white post on each side, so the openings read as doors. */
const framedDoorways: readonly { readonly zLine: number; readonly fromX: number; readonly toX: number }[] = [
  { zLine: 5, fromX: 1.3, toX: 4.6 },
  { zLine: 5, fromX: 7.6, toX: 10.2 },
  { zLine: 6, fromX: 1.8, toX: 4.6 },
  { zLine: 6, fromX: 7.8, toX: 10.4 },
];

/** Windows on the outer walls, as rectangles on the wall's inside face. */
interface WallWindow {
  readonly wall: "north" | "west";
  /** Along the wall: x for the north wall, z for the west wall. */
  readonly fromAlongWall: number;
  readonly toAlongWall: number;
  readonly bottomHeight: number;
  readonly topHeight: number;
  readonly hasCurtains: boolean;
}
const wallWindows: readonly WallWindow[] = [
  // Living room, between the couch and the bookshelf.
  { wall: "north", fromAlongWall: 3.3, toAlongWall: 4.7, bottomHeight: 0.4, topHeight: 1.08, hasCurtains: true },
  // Kitchen, a strip window over the sink.
  { wall: "north", fromAlongWall: 8.95, toAlongWall: 9.85, bottomHeight: 0.96, topHeight: 1.14, hasCurtains: false },
  // Nursery, beside the crib.
  { wall: "west", fromAlongWall: 6.25, toAlongWall: 7.2, bottomHeight: 0.45, topHeight: 1.05, hasCurtains: true },
];

/** Converts "along the wall / height / out from the wall" into world x, y, z for a window's wall. */
function windowBox(
  wallWindow: WallWindow,
  along: [number, number],
  height: [number, number],
  outFromWall: [number, number],
  color: string,
) {
  return wallWindow.wall === "north"
    ? boxBetween({
        fromX: along[0],
        toX: along[1],
        fromY: height[0],
        toY: height[1],
        fromZ: outFromWall[0],
        toZ: outFromWall[1],
        color,
      })
    : boxBetween({
        fromX: outFromWall[0],
        toX: outFromWall[1],
        fromY: height[0],
        toY: height[1],
        fromZ: along[0],
        toZ: along[1],
        color,
      });
}

function buildWindowFramePieces(wallWindow: WallWindow): ColouredPieceDescription[] {
  const { fromAlongWall, toAlongWall, bottomHeight, topHeight } = wallWindow;
  const frameWidth = 0.05;
  const middleAlongWall = (fromAlongWall + toAlongWall) / 2;
  const middleHeight = (bottomHeight + topHeight) / 2;
  const framePieces = [
    windowBox(
      wallWindow,
      [fromAlongWall - frameWidth, toAlongWall + frameWidth],
      [topHeight, topHeight + frameWidth],
      [0, 0.04],
      trimColor,
    ),
    windowBox(wallWindow, [fromAlongWall - frameWidth, fromAlongWall], [bottomHeight, topHeight], [0, 0.04], trimColor),
    windowBox(wallWindow, [toAlongWall, toAlongWall + frameWidth], [bottomHeight, topHeight], [0, 0.04], trimColor),
    // Sill sticks out a bit further.
    windowBox(wallWindow, [fromAlongWall - 0.09, toAlongWall + 0.09], [bottomHeight - 0.04, bottomHeight], [0, 0.09], trimColor),
    // Glazing bars making four panes.
    windowBox(
      wallWindow,
      [middleAlongWall - 0.015, middleAlongWall + 0.015],
      [bottomHeight, topHeight],
      [0.008, 0.03],
      trimColor,
    ),
    windowBox(wallWindow, [fromAlongWall, toAlongWall], [middleHeight - 0.015, middleHeight + 0.015], [0.008, 0.03], trimColor),
  ];
  if (wallWindow.hasCurtains) {
    for (const [curtainFrom, curtainTo] of [
      [fromAlongWall - 0.22, fromAlongWall - 0.02],
      [toAlongWall + 0.02, toAlongWall + 0.22],
    ] as const) {
      framePieces.push(
        windowBox(wallWindow, [curtainFrom, curtainTo], [bottomHeight - 0.12, topHeight + 0.05], [0.02, 0.07], "#ff9fb2"),
      );
    }
    framePieces.push(
      windowBox(
        wallWindow,
        [fromAlongWall - 0.28, toAlongWall + 0.28],
        [topHeight + 0.07, topHeight + 0.095],
        [0.06, 0.085],
        toyPalette.walnutWood,
      ),
    );
  }
  return framePieces;
}

const allWallsGeometry = (() => {
  const minX = apartmentMinimumCorner.x;
  const maxX = apartmentMaximumCorner.x;
  const minZ = apartmentMinimumCorner.z;
  const maxZ = apartmentMaximumCorner.z;
  const thickness = outerWallThicknessInMetres;
  // The outer walls are built per room below, in that room's paint colour, so no extra
  // paint layer is drawn over them (overdraw is expensive on phones). Only the corners are separate.
  const wallPieces: ColouredPieceDescription[] = [
    ...[
      [minX - thickness, minZ - thickness],
      [maxX, minZ - thickness],
      [minX - thickness, maxZ],
      [maxX, maxZ],
    ].map(([cornerX = 0, cornerZ = 0]) =>
      boxBetween({
        fromX: cornerX,
        toX: cornerX + thickness,
        fromY: 0,
        toY: cornerZ === maxZ ? cutawayWallHeightInMetres : outerWallHeightInMetres,
        fromZ: cornerZ,
        toZ: cornerZ + thickness,
        color: wallColor,
      }),
    ),
    // White caps along the top of the outer walls, so their cut edge reads as "dollhouse".
    boxBetween({
      fromX: minX - thickness - 0.01,
      toX: maxX + thickness + 0.01,
      fromY: outerWallHeightInMetres,
      toY: outerWallHeightInMetres + 0.03,
      fromZ: minZ - thickness - 0.01,
      toZ: minZ + 0.01,
      color: trimColor,
    }),
    boxBetween({
      fromX: minX - thickness - 0.01,
      toX: minX + 0.01,
      fromY: outerWallHeightInMetres,
      toY: outerWallHeightInMetres + 0.03,
      fromZ: minZ,
      toZ: maxZ,
      color: trimColor,
    }),
    boxBetween({
      fromX: maxX - 0.01,
      toX: maxX + thickness + 0.01,
      fromY: outerWallHeightInMetres,
      toY: outerWallHeightInMetres + 0.03,
      fromZ: minZ,
      toZ: maxZ,
      color: trimColor,
    }),
    boxBetween({
      fromX: minX - thickness - 0.01,
      toX: maxX + thickness + 0.01,
      fromY: cutawayWallHeightInMetres,
      toY: cutawayWallHeightInMetres + 0.03,
      fromZ: maxZ - 0.01,
      toZ: maxZ + thickness + 0.01,
      color: trimColor,
    }),
  ];

  // Each room's stretch of outer wall, in its paint colour, plus a white skirting board.
  for (const roomArea of apartmentRoomAreas) {
    const paint = wallPaintByRoom[roomArea.roomIdentifier];
    const { minimumCorner, maximumCorner } = roomArea;
    if (minimumCorner.z === minZ) {
      wallPieces.push(
        boxBetween({
          fromX: minimumCorner.x,
          toX: maximumCorner.x,
          fromY: 0,
          toY: outerWallHeightInMetres,
          fromZ: minZ - thickness,
          toZ: minZ,
          color: paint,
        }),
      );
      wallPieces.push(
        boxBetween({
          fromX: minimumCorner.x,
          toX: maximumCorner.x,
          fromY: 0,
          toY: 0.08,
          fromZ: minZ,
          toZ: minZ + 0.018,
          color: trimColor,
        }),
      );
    }
    if (minimumCorner.x === minX) {
      wallPieces.push(
        boxBetween({
          fromX: minX - thickness,
          toX: minX,
          fromY: 0,
          toY: outerWallHeightInMetres,
          fromZ: minimumCorner.z,
          toZ: maximumCorner.z,
          color: paint,
        }),
      );
      wallPieces.push(
        boxBetween({
          fromX: minX,
          toX: minX + 0.018,
          fromY: 0,
          toY: 0.08,
          fromZ: minimumCorner.z,
          toZ: maximumCorner.z,
          color: trimColor,
        }),
      );
    }
    if (maximumCorner.x === maxX) {
      wallPieces.push(
        boxBetween({
          fromX: maxX,
          toX: maxX + thickness,
          fromY: 0,
          toY: outerWallHeightInMetres,
          fromZ: minimumCorner.z,
          toZ: maximumCorner.z,
          color: paint,
        }),
      );
      wallPieces.push(
        boxBetween({
          fromX: maxX - 0.018,
          toX: maxX,
          fromY: 0,
          toY: 0.08,
          fromZ: minimumCorner.z,
          toZ: maximumCorner.z,
          color: trimColor,
        }),
      );
    }
    if (maximumCorner.z === maxZ) {
      wallPieces.push(
        boxBetween({
          fromX: minimumCorner.x,
          toX: maximumCorner.x,
          fromY: 0,
          toY: cutawayWallHeightInMetres,
          fromZ: maxZ,
          toZ: maxZ + thickness,
          color: paint,
        }),
      );
    }
  }

  const halfStubThickness = interiorStubThicknessInMetres / 2;
  for (const wallStub of interiorWallStubs) {
    const stubColor = "#f1e6d6";
    if (wallStub.alongAxis === "x") {
      wallPieces.push(
        boxBetween({
          fromX: wallStub.from,
          toX: wallStub.to,
          fromY: 0,
          toY: interiorStubHeightInMetres,
          fromZ: wallStub.fixedCoordinate - halfStubThickness,
          toZ: wallStub.fixedCoordinate + halfStubThickness,
          color: stubColor,
        }),
      );
      wallPieces.push(
        boxBetween({
          fromX: wallStub.from,
          toX: wallStub.to,
          fromY: interiorStubHeightInMetres,
          toY: interiorStubHeightInMetres + 0.025,
          fromZ: wallStub.fixedCoordinate - halfStubThickness - 0.01,
          toZ: wallStub.fixedCoordinate + halfStubThickness + 0.01,
          color: trimColor,
        }),
      );
    } else {
      wallPieces.push(
        boxBetween({
          fromX: wallStub.fixedCoordinate - halfStubThickness,
          toX: wallStub.fixedCoordinate + halfStubThickness,
          fromY: 0,
          toY: interiorStubHeightInMetres,
          fromZ: wallStub.from,
          toZ: wallStub.to,
          color: stubColor,
        }),
      );
      wallPieces.push(
        boxBetween({
          fromX: wallStub.fixedCoordinate - halfStubThickness - 0.01,
          toX: wallStub.fixedCoordinate + halfStubThickness + 0.01,
          fromY: interiorStubHeightInMetres,
          toY: interiorStubHeightInMetres + 0.025,
          fromZ: wallStub.from,
          toZ: wallStub.to,
          color: trimColor,
        }),
      );
    }
  }

  // Door frames are just two posts, with no lintel: a beam across the doorway at 1.2 m cut
  // straight through the low follow camera's view of the next room.
  const halfPost = doorFramePostSizeInMetres / 2;
  for (const doorway of framedDoorways) {
    for (const postX of [doorway.fromX + halfPost, doorway.toX - halfPost]) {
      wallPieces.push(
        boxBetween({
          fromX: postX - halfPost,
          toX: postX + halfPost,
          fromY: 0,
          toY: doorFramePostHeightInMetres,
          fromZ: doorway.zLine - halfPost,
          toZ: doorway.zLine + halfPost,
          color: trimColor,
        }),
      );
    }
  }

  for (const wallWindow of wallWindows) {
    wallPieces.push(...buildWindowFramePieces(wallWindow));
  }
  return buildMergedColouredGeometry(wallPieces);
})();

export function ApartmentShellModel() {
  return (
    <group>
      <MergedColouredMesh geometry={allFloorsGeometry} receiveShadow />
      <MergedColouredMesh geometry={allWallsGeometry} castShadow receiveShadow />
      {/* Window panes: pale sky, slightly self-lit so they read as daylight outside. */}
      {wallWindows.map((wallWindow) => {
        const alongCentre = (wallWindow.fromAlongWall + wallWindow.toAlongWall) / 2;
        const alongLength = wallWindow.toAlongWall - wallWindow.fromAlongWall;
        const paneHeight = wallWindow.topHeight - wallWindow.bottomHeight;
        const paneCentreY = (wallWindow.bottomHeight + wallWindow.topHeight) / 2;
        return (
          <ToyBlock
            key={`${wallWindow.wall}-${wallWindow.fromAlongWall}`}
            size={wallWindow.wall === "north" ? [alongLength, paneHeight, 0.01] : [0.01, paneHeight, alongLength]}
            position={wallWindow.wall === "north" ? [alongCentre, paneCentreY, 0.007] : [0.007, paneCentreY, alongCentre]}
            color="#bfe6ff"
            glowColor="#bfe6ff"
            glowStrength={0.55}
            roughness={0.1}
          />
        );
      })}
    </group>
  );
}
