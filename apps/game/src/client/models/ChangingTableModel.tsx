import { buildBlockWordPieces } from "./block-letters.ts";
import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { buildMergedColouredGeometry, MergedColouredMesh, ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The nursery changing table (a station: the parent holds the button here to change a
 * dirty nappy). It stands with its back to the south wall, so its drawers face north
 * into the nursery while both follow cameras look at it from the south, over its back.
 * That's why it's built to read from above and from behind:
 *
 * - Body: a chunky lilac dresser filling the 1.0 m × 0.5 m footprint, with three drawers
 *   (round knobs) on the room side.
 * - Top: a big, bright mint changing pad whose top is exactly the station height (0.9 m),
 *   with a raised rim, a stack of nappies and a box of wipes on top, so from above it's
 *   unmistakably "where nappies get changed".
 * - A backboard in the 0.15 m gap behind the footprint (outside where anyone walks) rising
 *   to 1.2 m, well clear of the 0.25 m cutaway wall. It's kept fairly low so it doesn't hide
 *   the pad from the high cameras, and its camera-facing (south) side says "BABY" in big
 *   pastel block letters; the room side has a moon and stars.
 */
const changingTableDefinition = requireStationDefinition("nurseryChangingTable");
const tableWidthInMetres = changingTableDefinition.footprint.widthAlongX;
const tableDepthInMetres = changingTableDefinition.footprint.depthAlongZ;
const padTopHeightInMetres = changingTableDefinition.heightInMetres;
const padThicknessInMetres = 0.05;
const rimHeightAbovePadInMetres = 0.06;
const bodyTopHeightInMetres = padTopHeightInMetres - padThicknessInMetres;
const feetHeightInMetres = 0.05;
const drawerCount = 3;
const backboardTopHeightInMetres = 1.2;
const backboardThicknessInMetres = 0.04;
/** The backboard sits just behind the footprint, against the wall. */
const backboardCentreZ = tableDepthInMetres / 2 + backboardThicknessInMetres / 2 + 0.01;

const dresserColor = "#c9b3ec";
const drawerFrontColor = "#e2d4fb";
const padColor = "#6fe0bd";
const rimColor = "#4fcfa8";
const backboardColor = "#fbf4e6";

/** "BABY" across the south (camera-facing) side of the backboard, one merged mesh. */
const backboardLettersGeometry = buildMergedColouredGeometry(
  buildBlockWordPieces({
    word: "BABY",
    wordCentre: [
      0,
      (bodyTopHeightInMetres + backboardTopHeightInMetres) / 2 + 0.02,
      backboardCentreZ + backboardThicknessInMetres / 2,
    ],
    pixelSizeInMetres: 0.042,
    pixelDepthInMetres: 0.012,
    colors: [toyPalette.partyPink, toyPalette.partyBlue, toyPalette.partyYellow, toyPalette.partyGreen],
  }),
);

export function ChangingTableModel() {
  const bodyHeight = bodyTopHeightInMetres - feetHeightInMetres;
  const drawerHeight = (bodyHeight - 0.08) / drawerCount;
  const drawerFaceZ = -tableDepthInMetres / 2;
  const drawerCentreHeights = Array.from(
    { length: drawerCount },
    (_unused, drawerIndex) => feetHeightInMetres + 0.04 + drawerHeight * (drawerIndex + 0.5),
  );
  const nappyStackHeights = [0, 1, 2, 3].map((nappyLevel) => padTopHeightInMetres + 0.025 + nappyLevel * 0.045);
  return (
    <group>
      {/* Chunky dresser body on little round feet. */}
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.035}
            height={feetHeightInMetres}
            position={[
              sideAlongX * (tableWidthInMetres / 2 - 0.06),
              feetHeightInMetres / 2,
              sideAlongZ * (tableDepthInMetres / 2 - 0.06),
            ]}
            color={toyPalette.walnutWood}
          />
        )),
      )}
      <ToyBlock
        size={[tableWidthInMetres, bodyHeight, tableDepthInMetres]}
        cornerRadius={0.04}
        position={[0, feetHeightInMetres + bodyHeight / 2, 0]}
        color={dresserColor}
        castShadow
        receiveShadow
      />
      {drawerCentreHeights.map((drawerCentreHeight) => (
        <group key={drawerCentreHeight}>
          <ToyBlock
            size={[tableWidthInMetres - 0.1, drawerHeight - 0.03, 0.03]}
            cornerRadius={0.012}
            position={[0, drawerCentreHeight, drawerFaceZ - 0.005]}
            color={drawerFrontColor}
          />
          {[-1, 1].map((sideSign) => (
            <ToyBall
              key={sideSign}
              radius={0.026}
              position={[sideSign * 0.22, drawerCentreHeight, drawerFaceZ - 0.03]}
              color={toyPalette.partyYellow}
            />
          ))}
        </group>
      ))}

      {/* The changing pad: top exactly at the station height, raised rim on the sides and back. */}
      <ToyBlock
        size={[tableWidthInMetres - 0.04, padThicknessInMetres, tableDepthInMetres - 0.04]}
        cornerRadius={0.02}
        position={[0, padTopHeightInMetres - padThicknessInMetres / 2, 0]}
        color={padColor}
        receiveShadow
      />
      {[-1, 1].map((sideAlongX) => (
        <ToyBlock
          key={sideAlongX}
          size={[0.06, padThicknessInMetres + rimHeightAbovePadInMetres, tableDepthInMetres - 0.04]}
          cornerRadius={0.028}
          position={[
            sideAlongX * (tableWidthInMetres / 2 - 0.05),
            padTopHeightInMetres - (padThicknessInMetres - rimHeightAbovePadInMetres) / 2,
            0,
          ]}
          color={rimColor}
        />
      ))}
      <ToyBlock
        size={[tableWidthInMetres - 0.04, padThicknessInMetres + rimHeightAbovePadInMetres, 0.06]}
        cornerRadius={0.028}
        position={[
          0,
          padTopHeightInMetres - (padThicknessInMetres - rimHeightAbovePadInMetres) / 2,
          tableDepthInMetres / 2 - 0.05,
        ]}
        color={rimColor}
      />
      {/* On top: a stack of fresh nappies on the left, a big blue box of wipes on the right. */}
      {nappyStackHeights.map((nappyHeight) => (
        <ToyBlock
          key={nappyHeight}
          size={[0.2, 0.04, 0.16]}
          cornerRadius={0.018}
          position={[-0.33, nappyHeight, 0.04]}
          color={toyPalette.white}
        />
      ))}
      <ToyBlock
        size={[0.12, 0.012, 0.03]}
        position={[-0.33, nappyStackHeights.at(-1)! + 0.024, 0.04]}
        color={toyPalette.partyBlue}
      />
      <ToyBlock
        size={[0.2, 0.08, 0.13]}
        cornerRadius={0.02}
        position={[0.32, padTopHeightInMetres + 0.04, 0.05]}
        color={toyPalette.partyBlue}
      />
      <ToyBlock
        size={[0.08, 0.012, 0.05]}
        cornerRadius={0.005}
        position={[0.32, padTopHeightInMetres + 0.083, 0.05]}
        color={toyPalette.white}
      />

      {/* Backboard behind the table, clear of the low cutaway wall. */}
      <ToyBlock
        size={[tableWidthInMetres, backboardTopHeightInMetres - bodyTopHeightInMetres + 0.1, backboardThicknessInMetres]}
        cornerRadius={0.018}
        position={[0, (backboardTopHeightInMetres + bodyTopHeightInMetres - 0.1) / 2, backboardCentreZ]}
        color={backboardColor}
        castShadow
      />
      <MergedColouredMesh geometry={backboardLettersGeometry} />
      {/* Room side: a crescent moon (two overlapping discs) and three little stars. */}
      <ToyCylinder
        radius={0.09}
        height={0.012}
        position={[-0.3, 1.06, backboardCentreZ - backboardThicknessInMetres / 2 - 0.006]}
        rotation={[Math.PI / 2, 0, 0]}
        color={toyPalette.partyYellow}
      />
      <ToyCylinder
        radius={0.08}
        height={0.014}
        position={[-0.26, 1.08, backboardCentreZ - backboardThicknessInMetres / 2 - 0.008]}
        rotation={[Math.PI / 2, 0, 0]}
        color={backboardColor}
      />
      {[
        [0.05, 1.1],
        [0.22, 1.03],
        [0.36, 1.12],
      ].map(([starX = 0, starY = 0]) => (
        <ToyBlock
          key={starX}
          size={[0.05, 0.05, 0.012]}
          position={[starX, starY, backboardCentreZ - backboardThicknessInMetres / 2 - 0.006]}
          rotation={[0, 0, Math.PI / 4]}
          color={toyPalette.partyYellow}
        />
      ))}
    </group>
  );
}
