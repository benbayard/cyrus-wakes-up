import type { ComponentType } from "react";
import { TorusGeometry } from "three";
import { buildBlockLetterPieces } from "./block-letters.ts";
import { toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  createDecorationRandom,
  getCachedGeometry,
  getToyMaterial,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCapsule,
  ToyCylinder,
} from "./toy-primitives.tsx";

/**
 * Clutter the parent tidies up during the 30-second rush, one model per clutter spawn
 * point in the shared apartment layout. Every pile sits on the floor around its spawn
 * point and stays within about a 0.45 m circle (the greybox used a 0.35 m box), so it
 * reads as "a mess here" from the parent's camera without blocking walkways visually.
 * All small: none of them cast shadows.
 */

const ringToyTorusGeometry = getCachedGeometry("ringToyTorus", () => new TorusGeometry(0.5, 0.2, 6, 14));

/** Rubber duck, a striped ball and a stacking-ring toy, left on the living-room rug. */
export function RugToysClutterModel() {
  return (
    <group>
      <group position={[-0.12, 0, 0.05]} rotation={[0, 0.8, 0]}>
        <ToyBall radius={0.06} stretch={[1, 0.8, 1.3]} position={[0, 0.05, 0]} color={toyPalette.partyYellow} />
        <ToyBall radius={0.04} position={[0, 0.12, -0.05]} color={toyPalette.partyYellow} />
        <ToyBall radius={0.02} stretch={[1.2, 0.5, 1.4]} position={[0, 0.115, -0.09]} color={toyPalette.partyOrange} />
        {[-1, 1].map((sideSign) => (
          <ToyBall key={sideSign} radius={0.007} isTiny position={[sideSign * 0.022, 0.13, -0.08]} color={toyPalette.eyeDark} />
        ))}
      </group>
      <ToyBall radius={0.07} position={[0.14, 0.07, -0.05]} color={toyPalette.partyRed} />
      <ToyCylinder
        radius={0.0705}
        height={0.035}
        position={[0.14, 0.07, -0.05]}
        rotation={[0.4, 0, 0.3]}
        color={toyPalette.white}
      />
      <group position={[0.02, 0, 0.15]}>
        <ToyCylinder radius={0.012} height={0.16} position={[0, 0.09, 0]} color={toyPalette.honeyWood} />
        {[toyPalette.partyBlue, toyPalette.partyGreen, toyPalette.partyYellow, toyPalette.partyRed].map(
          (ringColor, ringLevel) => (
            <mesh
              key={ringColor}
              geometry={ringToyTorusGeometry}
              material={getToyMaterial({ color: ringColor })}
              position={[0, 0.02 + ringLevel * 0.032, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={0.07 - ringLevel * 0.01}
            />
          ),
        )}
      </group>
    </group>
  );
}

const laundryPileGeometry = (() => {
  const nextRandom = createDecorationRandom(31);
  const clothColors = ["#f6a6b2", "#8ecae6", "#ffffff", "#ffd166", "#90be6d", "#cdb4db"];
  return buildMergedColouredGeometry(
    Array.from({ length: 9 }, (_unused, clothIndex): ColouredPieceDescription => {
      const scatterAngle = nextRandom() * Math.PI * 2;
      const scatterDistance = clothIndex < 3 ? 0.03 : 0.08 + nextRandom() * 0.08;
      return {
        shape: "sphere",
        size: [0.2 + nextRandom() * 0.08, clothIndex < 3 ? 0.12 : 0.07, 0.16 + nextRandom() * 0.06],
        centre: [
          Math.cos(scatterAngle) * scatterDistance,
          clothIndex < 3 ? 0.08 + clothIndex * 0.03 : 0.035,
          Math.sin(scatterAngle) * scatterDistance,
        ],
        rotation: [0, nextRandom() * Math.PI, 0],
        color: clothColors[clothIndex % clothColors.length] ?? "#ffffff",
      };
    }),
  );
})();

/** A soft lumpy heap of clean washing, with one sleeve flopping out. */
export function LaundryPileClutterModel() {
  return (
    <group>
      <MergedColouredMesh geometry={laundryPileGeometry} />
      <ToyCapsule radius={0.03} length={0.14} position={[0.18, 0.03, 0.05]} rotation={[Math.PI / 2, 0, 1.2]} color="#8ecae6" />
    </group>
  );
}

const crayonColors = [
  toyPalette.partyRed,
  toyPalette.partyBlue,
  toyPalette.partyGreen,
  toyPalette.partyYellow,
  toyPalette.partyPurple,
  toyPalette.partyOrange,
];
const crayonsInBoxGeometry = buildMergedColouredGeometry(
  crayonColors.map(
    (crayonColor, crayonIndex): ColouredPieceDescription => ({
      shape: "cylinder",
      size: [0.018, 0.14, 0.018],
      centre: [-0.06 + crayonIndex * 0.024, 0.1 + (crayonIndex % 2) * 0.015, 0],
      rotation: [0, 0, (crayonIndex - 2.5) * 0.06],
      color: crayonColor,
    }),
  ),
);

/** An open box of crayons with a few rolled out across the floor. */
export function CrayonsBoxClutterModel() {
  return (
    <group rotation={[0, -0.3, 0]}>
      <ToyBlock size={[0.17, 0.1, 0.06]} position={[0, 0.05, 0]} color="#ffd23f" />
      <ToyBlock size={[0.17, 0.035, 0.062]} position={[0, 0.03, 0]} color="#4cc277" />
      <MergedColouredMesh geometry={crayonsInBoxGeometry} />
      {[
        { color: toyPalette.partyRed, x: 0.16, z: 0.08, yaw: 0.4 },
        { color: toyPalette.partyBlue, x: -0.14, z: 0.12, yaw: -0.9 },
        { color: toyPalette.partyGreen, x: 0.05, z: 0.17, yaw: 1.6 },
      ].map((looseCrayon) => (
        <ToyCylinder
          key={looseCrayon.color}
          radius={0.01}
          height={0.12}
          position={[looseCrayon.x, 0.01, looseCrayon.z]}
          rotation={[0, looseCrayon.yaw, Math.PI / 2]}
          color={looseCrayon.color}
        />
      ))}
    </group>
  );
}

/** A wobbly stack of plates and a bowl, plus a mug on its side. */
export function DishesStackClutterModel() {
  const platesFromBottom = [
    { plateLevel: 0, plateColor: toyPalette.white },
    { plateLevel: 1, plateColor: "#bfe3ff" },
    { plateLevel: 2, plateColor: toyPalette.white },
    { plateLevel: 3, plateColor: "#ffd6e0" },
    { plateLevel: 4, plateColor: toyPalette.white },
  ];
  return (
    <group>
      {platesFromBottom.map(({ plateLevel, plateColor }) => (
        <ToyCylinder
          key={plateLevel}
          radius={0.12}
          topRadius={0.13}
          radialSegments={16}
          height={0.018}
          position={[Math.sin(plateLevel * 1.7) * 0.012, 0.01 + plateLevel * 0.022, Math.cos(plateLevel * 1.3) * 0.012]}
          color={plateColor}
          roughness={0.3}
        />
      ))}
      <ToyCylinder
        radius={0.05}
        topRadius={0.085}
        radialSegments={14}
        height={0.06}
        position={[0, 0.14, 0]}
        color={toyPalette.partyTeal}
        roughness={0.3}
      />
      <group position={[0.17, 0.045, 0.1]} rotation={[0, 0.5, Math.PI / 2]}>
        <ToyCylinder radius={0.045} height={0.09} color={toyPalette.partyRed} roughness={0.3} />
      </group>
    </group>
  );
}

const kibbleInBowlGeometry = (() => {
  const nextRandom = createDecorationRandom(77);
  return buildMergedColouredGeometry(
    Array.from({ length: 16 }, (): ColouredPieceDescription => {
      const scatterAngle = nextRandom() * Math.PI * 2;
      const scatterDistance = Math.sqrt(nextRandom()) * 0.08;
      return {
        shape: "sphere",
        size: [0.026, 0.018, 0.024],
        centre: [
          Math.cos(scatterAngle) * scatterDistance,
          0.06 + (0.08 - scatterDistance) * 0.2,
          Math.sin(scatterAngle) * scatterDistance,
        ],
        color: nextRandom() > 0.5 ? "#8a5a2a" : "#a66e35",
      };
    }),
  );
})();

/** A dog bowl: food (clutter in the kitchen) or water (the always-there one by the back door). */
export function DogBowlModel({ contents }: { readonly contents: "kibble" | "water" }) {
  const bowlColor = contents === "kibble" ? toyPalette.partyRed : toyPalette.partyBlue;
  return (
    <group>
      <ToyCylinder
        radius={0.13}
        topRadius={0.11}
        radialSegments={16}
        height={0.065}
        position={[0, 0.0325, 0]}
        color={bowlColor}
        roughness={0.4}
      />
      {contents === "kibble" ? (
        <MergedColouredMesh geometry={kibbleInBowlGeometry} />
      ) : (
        <ToyCylinder radius={0.095} height={0.004} position={[0, 0.062, 0]} color="#9fdcff" roughness={0.05} />
      )}
      {/* A little bone painted on the side facing the cameras. */}
      <ToyBlock size={[0.06, 0.014, 0.004]} position={[0, 0.035, 0.122]} rotation={[0.3, 0, 0]} color={toyPalette.white} />
    </group>
  );
}

export function DogFoodBowlClutterModel() {
  return <DogBowlModel contents="kibble" />;
}

/** A pair of grown-up sneakers kicked off in the hallway, one fallen on its side. */
function Sneaker({ shoeColor }: { readonly shoeColor: string }) {
  return (
    <group>
      <ToyBlock size={[0.11, 0.025, 0.28]} cornerRadius={0.012} position={[0, 0.0125, 0]} color={toyPalette.white} />
      <ToyBlock size={[0.1, 0.07, 0.24]} cornerRadius={0.035} position={[0, 0.055, 0.015]} color={shoeColor} />
      <ToyBlock size={[0.06, 0.012, 0.08]} position={[0, 0.09, -0.02]} color={toyPalette.white} />
    </group>
  );
}

export function ShoesClutterModel() {
  return (
    <group>
      <group position={[-0.08, 0, 0]} rotation={[0, 0.3, 0]}>
        <Sneaker shoeColor="#ff6b6b" />
      </group>
      <group position={[0.12, 0.05, 0.05]} rotation={[0, -0.7, Math.PI / 2]}>
        <Sneaker shoeColor="#ff6b6b" />
      </group>
    </group>
  );
}

const alphabetBlockSizeInMetres = 0.1;
const alphabetBlocks = [
  { letter: "A", color: toyPalette.partyRed, centre: [-0.08, 0.05, 0], yaw: 0.1 },
  { letter: "B", color: toyPalette.partyBlue, centre: [0.03, 0.05, 0.02], yaw: -0.2 },
  { letter: "C", color: toyPalette.partyGreen, centre: [-0.03, 0.15, 0.01], yaw: 0.3 },
  { letter: "B", color: toyPalette.partyYellow, centre: [0.17, 0.05, 0.12], yaw: 0.8 },
  { letter: "A", color: toyPalette.partyPurple, centre: [-0.16, 0.05, 0.15], yaw: -0.6 },
] as const;

/** Letters on the camera-facing (+z) side of each block, baked into one mesh. */
const alphabetBlockLettersGeometry = buildMergedColouredGeometry(
  alphabetBlocks.flatMap((alphabetBlock) => {
    const cosine = Math.cos(alphabetBlock.yaw);
    const sine = Math.sin(alphabetBlock.yaw);
    return buildBlockLetterPieces({
      character: alphabetBlock.letter,
      letterCentre: [0, 0, alphabetBlockSizeInMetres / 2],
      pixelSizeInMetres: 0.014,
      pixelDepthInMetres: 0.004,
      color: toyPalette.white,
    }).map((letterPiece) => ({
      ...letterPiece,
      // Turn each pixel with its block (yaw around y), then move it to the block's centre.
      centre: [
        alphabetBlock.centre[0] + letterPiece.centre[0] * cosine + letterPiece.centre[2] * sine,
        alphabetBlock.centre[1] + letterPiece.centre[1],
        alphabetBlock.centre[2] - letterPiece.centre[0] * sine + letterPiece.centre[2] * cosine,
      ] as [number, number, number],
      rotation: [0, alphabetBlock.yaw, 0] as [number, number, number],
    }));
  }),
);

/** Wooden alphabet blocks, a little tower that's started to topple. */
export function AlphabetBlocksClutterModel() {
  return (
    <group>
      {alphabetBlocks.map((alphabetBlock) => (
        <ToyBlock
          key={`${alphabetBlock.letter}-${alphabetBlock.color}`}
          size={[alphabetBlockSizeInMetres, alphabetBlockSizeInMetres, alphabetBlockSizeInMetres]}
          cornerRadius={0.012}
          position={[alphabetBlock.centre[0], alphabetBlock.centre[1], alphabetBlock.centre[2]]}
          rotation={[0, alphabetBlock.yaw, 0]}
          color={alphabetBlock.color}
        />
      ))}
      <MergedColouredMesh geometry={alphabetBlockLettersGeometry} />
    </group>
  );
}

/** A toilet roll that's been unrolled across the floor (Cyrus's favourite game). */
export function ToiletPaperClutterModel() {
  return (
    <group rotation={[0, 0.4, 0]}>
      <group position={[-0.12, 0.055, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ToyCylinder radius={0.055} height={0.1} color={toyPalette.white} roughness={0.95} />
        <ToyCylinder radius={0.02} height={0.102} color="#b08d6a" />
      </group>
      {[0, 1, 2, 3].map((stripSegment) => (
        <ToyBlock
          key={stripSegment}
          size={[0.12, 0.003, 0.1]}
          position={[-0.04 + stripSegment * 0.11, 0.002 + (stripSegment === 1 ? 0.004 : 0), Math.sin(stripSegment * 1.4) * 0.04]}
          rotation={[0, Math.sin(stripSegment * 2.1) * 0.35, 0]}
          color={toyPalette.white}
          roughness={0.95}
        />
      ))}
    </group>
  );
}

/** A generic messy box, for any clutter spawn point added later before it gets its own model. */
export function GenericClutterModel() {
  return (
    <group>
      <ToyBlock size={[0.3, 0.18, 0.25]} cornerRadius={0.03} position={[0, 0.09, 0]} rotation={[0, 0.3, 0]} color="#e46a4c" />
      <ToyBall radius={0.06} position={[0.18, 0.06, 0.1]} color={toyPalette.partyYellow} />
    </group>
  );
}

/** Which model to draw for each clutter spawn point identifier (see `clutterSpawnPoints`). */
export const clutterModelsBySpawnPointIdentifier: Readonly<Record<string, ComponentType>> = {
  livingRoomRugToys: RugToysClutterModel,
  livingRoomCouchLaundry: LaundryPileClutterModel,
  livingRoomCoffeeTableCrayons: CrayonsBoxClutterModel,
  kitchenCounterDishes: DishesStackClutterModel,
  kitchenFloorDogBowl: DogFoodBowlClutterModel,
  hallwayShoes: ShoesClutterModel,
  nurseryBlocks: AlphabetBlocksClutterModel,
  bathroomToiletPaper: ToiletPaperClutterModel,
};

export function getClutterModel(clutterItemIdentifier: string): ComponentType {
  return clutterModelsBySpawnPointIdentifier[clutterItemIdentifier] ?? GenericClutterModel;
}
