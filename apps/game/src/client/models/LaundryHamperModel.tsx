import { requireSolidFurnitureDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The nursery laundry hamper, home for socks and laundry: a woven-looking basket (a
 * slightly tapered cylinder with darker bands) with a sock hanging over the rim, so it
 * reads as "laundry goes here" from the parent's camera.
 */
const hamperDefinition = requireSolidFurnitureDefinition("nurseryLaundryHamper");
const hamperRadiusInMetres = Math.min(hamperDefinition.footprint.widthAlongX, hamperDefinition.footprint.depthAlongZ) / 2 - 0.01;
const hamperHeightInMetres = hamperDefinition.heightInMetres;
const wickerColor = "#d8b98a";
const wickerBandColor = "#b8955f";

export function LaundryHamperModel() {
  return (
    <group>
      <ToyCylinder
        radius={hamperRadiusInMetres * 0.88}
        topRadius={hamperRadiusInMetres}
        height={hamperHeightInMetres}
        radialSegments={14}
        position={[0, hamperHeightInMetres / 2, 0]}
        color={wickerColor}
        castShadow
      />
      {/* Woven bands, a little proud of the basket. */}
      {[0.18, 0.36, 0.54].map((bandHeightFraction) => (
        <ToyCylinder
          key={bandHeightFraction}
          radius={hamperRadiusInMetres * (0.9 + bandHeightFraction * 0.12) + 0.008}
          height={0.035}
          radialSegments={14}
          position={[0, hamperHeightInMetres * bandHeightFraction * 1.6, 0]}
          color={wickerBandColor}
        />
      ))}
      {/* Dark opening on top, so it looks like a basket and not a drum. */}
      <ToyCylinder
        radius={hamperRadiusInMetres * 0.86}
        height={0.01}
        radialSegments={14}
        position={[0, hamperHeightInMetres + 0.002, 0]}
        color="#5a4630"
      />
      {/* A stripy sock flopped over the rim, facing the cameras. */}
      <ToyBlock
        size={[0.08, 0.16, 0.03]}
        cornerRadius={0.015}
        position={[0.05, hamperHeightInMetres - 0.05, hamperRadiusInMetres]}
        rotation={[0.2, 0, 0.15]}
        color={toyPalette.partyBlue}
      />
    </group>
  );
}
