import { requireSolidFurnitureDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The coffee table (solid furniture). The top is exactly the footprint (1.3 m × 0.7 m)
 * and exactly 0.42 m high, because the laptop's resting height is the same 0.42 m: it
 * has to sit on the table top, not hover over or sink into it. A lower shelf with a
 * couple of magazines makes it read as a table rather than a slab from above.
 */
const coffeeTableDefinition = requireSolidFurnitureDefinition("livingRoomCoffeeTable");
const tableWidthInMetres = coffeeTableDefinition.footprint.widthAlongX;
const tableDepthInMetres = coffeeTableDefinition.footprint.depthAlongZ;
const tableTopHeightInMetres = coffeeTableDefinition.heightInMetres;
const tableTopThicknessInMetres = 0.05;

export function CoffeeTableModel() {
  const legHeightInMetres = tableTopHeightInMetres - tableTopThicknessInMetres;
  return (
    <group>
      <ToyBlock
        size={[tableWidthInMetres, tableTopThicknessInMetres, tableDepthInMetres]}
        cornerRadius={0.02}
        position={[0, tableTopHeightInMetres - tableTopThicknessInMetres / 2, 0]}
        color={toyPalette.honeyWood}
        castShadow
        receiveShadow
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.032}
            topRadius={0.04}
            radialSegments={10}
            height={legHeightInMetres}
            position={[
              sideAlongX * (tableWidthInMetres / 2 - 0.08),
              legHeightInMetres / 2,
              sideAlongZ * (tableDepthInMetres / 2 - 0.08),
            ]}
            color={toyPalette.walnutWood}
            castShadow
          />
        )),
      )}
      <ToyBlock
        size={[tableWidthInMetres - 0.14, 0.025, tableDepthInMetres - 0.14]}
        position={[0, 0.12, 0]}
        color={toyPalette.walnutWood}
        receiveShadow
      />
      <ToyBlock size={[0.3, 0.015, 0.22]} position={[-0.3, 0.14, 0.02]} rotation={[0, 0.25, 0]} color={toyPalette.partyTeal} />
      <ToyBlock size={[0.28, 0.015, 0.2]} position={[-0.27, 0.155, 0.04]} rotation={[0, -0.1, 0]} color={toyPalette.partyRed} />
      <ToyBlock size={[0.24, 0.05, 0.18]} position={[0.32, 0.157, -0.02]} color={toyPalette.partyPurple} />
    </group>
  );
}
