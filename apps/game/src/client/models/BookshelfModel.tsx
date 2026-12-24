import { requireSolidFurnitureDefinition, requireTippableDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { PottedPlant } from "./PottedPlant.tsx";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
} from "./toy-primitives.tsx";

/**
 * The living-room bookshelf (solid furniture): 0.9 m wide, 0.4 m deep, 1.1 m tall,
 * open towards +z (into the room) with its back to the north wall.
 *
 * The middle shelf's top surface is exactly at the vase's resting height (0.55 m) and
 * the vase stands at the footprint centre, so that compartment keeps a clear gap in the
 * middle with books on either side. All the books are baked into one merged mesh (one
 * draw call for ~20 books).
 */
const bookshelfDefinition = requireSolidFurnitureDefinition("livingRoomBookshelf");
const vaseDefinition = requireTippableDefinition("livingRoomVase");

const shelfWidthInMetres = bookshelfDefinition.footprint.widthAlongX;
const shelfDepthInMetres = bookshelfDefinition.footprint.depthAlongZ;
const shelfHeightInMetres = bookshelfDefinition.heightInMetres;
const middleShelfTopHeightInMetres = vaseDefinition.restingHeightInMetres;
const vaseOffsetAlongX = vaseDefinition.position.x - bookshelfDefinition.footprint.centre.x;
const boardThicknessInMetres = 0.03;
const sidePanelThicknessInMetres = 0.04;
const bottomPlinthHeightInMetres = 0.06;
const innerWidthInMetres = shelfWidthInMetres - sidePanelThicknessInMetres * 2;

const shelfFrameColor = "#b87946";
const shelfBackPanelColor = "#865535";
const bookSpineColors = ["#ad4840", "#496891", "#d49337", "#568273", "#efae72", "#20646b", "#d57042", "#e2c9a4"];
/** Lines up upright books from `startX` to `endX` standing on `shelfTopHeight`. */
function buildUprightBookRow(options: {
  readonly startX: number;
  readonly endX: number;
  readonly shelfTopHeight: number;
  readonly maximumBookHeight: number;
  readonly randomSeed: number;
}): ColouredPieceDescription[] {
  const nextRandom = createDecorationRandom(options.randomSeed);
  const bookPieces: ColouredPieceDescription[] = [];
  let nextBookLeftEdge = options.startX;
  while (true) {
    const bookThickness = 0.038 + nextRandom() * 0.034;
    if (nextBookLeftEdge + bookThickness > options.endX) {
      break;
    }
    const bookHeight = options.maximumBookHeight * (0.7 + nextRandom() * 0.3);
    const bookDepth = 0.2 + nextRandom() * 0.08;

    const x = nextBookLeftEdge + bookThickness / 2;
    const y = options.shelfTopHeight;
    const z = shelfDepthInMetres / 2 - 0.038 + (bookHeight - 0.27) * 0.23;
    const spine = bookSpineColors[Math.floor(nextRandom() * bookSpineColors.length)]!;
    bookPieces.push({
      shape: "box",
      size: [bookThickness, bookHeight, bookDepth],
      centre: [x, y + bookHeight / 2, z - bookDepth / 2],
      color: spine,
    });
    // Recessed leaves between hard covers, with one foil band and a small paper label on the spine.
    bookPieces.push(
      {
        shape: "box",
        size: [bookThickness - 0.012, 0.005, bookDepth - 0.02],
        centre: [x, y + bookHeight, z - bookDepth / 2],
        color: "#f6e2bc",
      },
      {
        shape: "box",
        size: [bookThickness, 0.012, 0.004],
        centre: [x, y + 0.046, z],
        color: "#e8b86c",
      },
      {
        shape: "box",
        size: [bookThickness - 0.017, 0.043, 0.004],
        centre: [x, y + bookHeight - 0.064, z],
        color: spine === "#e2c9a4" ? "#934734" : "#f3d7a3",
      },
    );
    nextBookLeftEdge += bookThickness + 0.003;
  }
  return bookPieces;
}

const bottomShelfTopHeightInMetres = bottomPlinthHeightInMetres;
const allBooksGeometry = buildMergedColouredGeometry([
  ...buildUprightBookRow({
    startX: -innerWidthInMetres / 2 + 0.01,
    endX: innerWidthInMetres / 2 - 0.16,
    shelfTopHeight: bottomShelfTopHeightInMetres,
    maximumBookHeight: 0.34,
    randomSeed: 7,
  }),
  // Left of the vase on the middle shelf.
  ...buildUprightBookRow({
    startX: -innerWidthInMetres / 2 + 0.01,
    endX: vaseOffsetAlongX - 0.13,
    shelfTopHeight: middleShelfTopHeightInMetres,
    maximumBookHeight: 0.3,
    randomSeed: 21,
  }),
  // Right of the vase: a small stack lying flat.
  ...[0, 1, 2].map(
    (stackIndex): ColouredPieceDescription => ({
      shape: "box",
      size: [0.2 - stackIndex * 0.02, 0.035, 0.18],
      centre: [vaseOffsetAlongX + 0.24, middleShelfTopHeightInMetres + 0.0175 + stackIndex * 0.035, 0.01],
      rotation: [0, stackIndex * 0.12, 0],
      color: bookSpineColors[stackIndex + 3] ?? toyPalette.partyGreen,
    }),
  ),
]);

export function BookshelfModel() {
  return (
    <group>
      {[-1, 1].map((sideAlongX) => (
        <ToyBlock
          key={sideAlongX}
          size={[sidePanelThicknessInMetres, shelfHeightInMetres, shelfDepthInMetres]}
          position={[sideAlongX * (shelfWidthInMetres / 2 - sidePanelThicknessInMetres / 2), shelfHeightInMetres / 2, 0]}
          color={shelfFrameColor}
          castShadow
        />
      ))}
      <ToyBlock
        size={[innerWidthInMetres, shelfHeightInMetres, 0.02]}
        position={[0, shelfHeightInMetres / 2, -shelfDepthInMetres / 2 + 0.01]}
        color={shelfBackPanelColor}
        receiveShadow
      />
      <ToyBlock
        size={[innerWidthInMetres, bottomPlinthHeightInMetres, shelfDepthInMetres]}
        position={[0, bottomPlinthHeightInMetres / 2, 0]}
        color={shelfFrameColor}
      />
      <ToyBlock
        size={[innerWidthInMetres, boardThicknessInMetres, shelfDepthInMetres - 0.02]}
        position={[0, middleShelfTopHeightInMetres - boardThicknessInMetres / 2, 0.01]}
        color={shelfFrameColor}
        receiveShadow
      />
      <ToyBlock
        size={[shelfWidthInMetres + 0.038, boardThicknessInMetres, shelfDepthInMetres + 0.038]}
        cornerRadius={0.01}
        position={[0, shelfHeightInMetres - boardThicknessInMetres / 2, 0]}
        color={shelfFrameColor}
        castShadow
      />
      {[bottomShelfTopHeightInMetres, middleShelfTopHeightInMetres, shelfHeightInMetres].map((height) => (
        <ToyBlock
          key={height}
          size={[shelfWidthInMetres, 0.018, 0.021]}
          position={[0, height - 0.011, shelfDepthInMetres / 2]}
          color="#da9e61"
        />
      ))}
      <group position={[0.211, shelfHeightInMetres, 0]}>
        <PottedPlant />
      </group>
      <MergedColouredMesh geometry={allBooksGeometry} />
      {/* A little teddy keeping the bottom shelf company. */}
      <group position={[innerWidthInMetres / 2 - 0.08, bottomShelfTopHeightInMetres, 0.02]}>
        <ToyBall radius={0.06} stretch={[1, 1.1, 0.9]} position={[0, 0.06, 0]} color="#c98b55" />
        <ToyBall radius={0.045} position={[0, 0.16, 0]} color="#c98b55" />
        <ToyBall radius={0.022} isTiny position={[0, 0.152, 0.042]} color="#f1c479" />
        <ToyBall radius={0.01} isTiny position={[0, 0.159, 0.06]} color={toyPalette.eyeDark} />
        {[-1, 1].map((side) => (
          <ToyBall key={side} radius={0.006} isTiny position={[side * 0.02, 0.17, 0.04]} color={toyPalette.eyeDark} />
        ))}
        {[-1, 1].map((sideSign) => (
          <ToyBall key={sideSign} radius={0.017} isTiny position={[sideSign * 0.035, 0.2, 0]} color="#a86e3e" />
        ))}
      </group>
    </group>
  );
}
