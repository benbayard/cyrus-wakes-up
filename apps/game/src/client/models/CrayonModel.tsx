import { toyPalette } from "./model-palette-and-definitions.ts";
import { ToyCylinder } from "./toy-primitives.tsx";

/**
 * A jumbo toddler crayon (mouthable) lying on the floor. Chunkier than a real crayon
 * (4 cm thick, 15 cm long) so it's still a visible red stroke from the parent's high
 * camera; the pulsing ring drawn under every mouthable does the rest.
 */
export function CrayonModel() {
  const crayonRedColor = "#e5383b";
  return (
    <group rotation={[0, 0.6, 0]}>
      <group position={[0, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
        <ToyCylinder radius={0.02} height={0.12} color={crayonRedColor} roughness={0.5} />
        <ToyCylinder radius={0.0205} height={0.07} position={[0, -0.01, 0]} color={toyPalette.white} />
        <ToyCylinder radius={0.0207} height={0.008} position={[0, 0.02, 0]} color={crayonRedColor} />
        <ToyCylinder
          radius={0.02}
          topRadius={0.005}
          radialSegments={10}
          height={0.035}
          position={[0, 0.0775, 0]}
          color={crayonRedColor}
        />
      </group>
    </group>
  );
}
