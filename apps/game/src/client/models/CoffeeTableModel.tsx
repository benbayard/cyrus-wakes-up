import { buildRoundedPanel } from "./FurnitureProfiles.tsx";
import { requireSolidFurnitureDefinition } from "./model-palette-and-definitions.ts";
import { MergedColouredMesh, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/** A rounded oak table with an undercut edge. The laptop and birthday cake rest at y=top. */
const { footprint, heightInMetres: top } = requireSolidFurnitureDefinition("livingRoomCoffeeTable");
const { widthAlongX: width, depthAlongZ: depth } = footprint;
const wood = "#9b5639";
const topGeometry = buildRoundedPanel(width, depth, 0.148, "#c9884b", [
  [top - 0.056, 0.047, 0.52],
  [top - 0.043, 0.021, 0.67],
  [top - 0.028, 0, 0.86],
  [top - 0.009, 0, 1],
  [top - 0.002, 0.006, 1.23],
  [top, 0.014, 1.12],
  [top, 0.023, 1.1],
]);

const shelfTop = 0.152;
const books = [
  { x: -0.245, height: 0, angle: 0.14, color: "#236872" },
  { x: -0.22, height: 0.042, angle: -0.06, color: "#cb594a" },
  { x: 0.216, height: 0, angle: 0.02, color: "#db973e" },
];

export function CoffeeTableModel() {
  return (
    <group>
      <MergedColouredMesh geometry={topGeometry} castShadow receiveShadow />
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <group
            key={`${x},${z}`}
            rotation={[-z * 0.136, 0, x * 0.16]}
            position={[x * (width / 2 - 0.142), (top - 0.042) / 2, z * (depth / 2 - 0.13)]}
          >
            <ToyCylinder radius={0.022} topRadius={0.042} radialSegments={10} height={top - 0.036} color={wood} castShadow />
            <ToyCylinder radius={0.026} height={0.038} position={[0, -0.17, 0]} color="#e7aa5c" radialSegments={10} />
          </group>
        )),
      )}
      <ToyBlock
        size={[width - 0.257, 0.026, depth - 0.24]}
        position={[0, shelfTop - 0.013, 0]}
        cornerRadius={0.009}
        color={wood}
        receiveShadow
      />
      {books.map(({ x, height, angle, color }) => (
        <group key={x} position={[x, shelfTop + height + 0.021, 0.075]} rotation={[0, angle, 0]}>
          <ToyBlock size={[0.289, 0.042, 0.205]} color={color} />
          <ToyBlock size={[0.274, 0.028, 0.202]} position={[0, 0, 0.006]} color="#f6e2c1" />
        </group>
      ))}
    </group>
  );
}
