import { RingGeometry } from "three";
import { requireSolidFurnitureDefinition } from "./model-palette-and-definitions.ts";
import { getCachedGeometry, getToyMaterial } from "./toy-primitives.tsx";

/**
 * A big oval rug under the coffee table: an orange border, a cream band and a teal
 * centre. The three bands are flat rings that sit side by side rather than discs stacked
 * on top of each other, so each floor pixel under the rug is shaded once (overdraw is
 * expensive on phones). 3 mm above the floor so toys, Cyrus and fallen laptops sitting on
 * the floor (y = 0) don't visibly sink into it.
 */
const coffeeTableDefinition = requireSolidFurnitureDefinition("livingRoomCoffeeTable");
const rugOvalStretchAlongZ = 0.6;
const rugBands = [
  { innerRadius: 1.18, outerRadius: 1.35, color: "#f4a259" },
  { innerRadius: 0.75, outerRadius: 1.18, color: "#fbe3c2" },
  { innerRadius: 0, outerRadius: 0.75, color: "#7fc8c0" },
] as const;

export function LivingRoomRugModel() {
  const rugCentre = coffeeTableDefinition.footprint.centre;
  return (
    <group
      position={[rugCentre.x, 0.003, rugCentre.z + 0.1]}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[1, rugOvalStretchAlongZ, 1]}
    >
      {rugBands.map((rugBand) => (
        <mesh
          key={rugBand.color}
          geometry={getCachedGeometry(
            `rugBand|${rugBand.innerRadius}|${rugBand.outerRadius}`,
            () => new RingGeometry(rugBand.innerRadius, rugBand.outerRadius, 32),
          )}
          material={getToyMaterial({ color: rugBand.color, roughness: 0.95 })}
          receiveShadow
        />
      ))}
    </group>
  );
}
