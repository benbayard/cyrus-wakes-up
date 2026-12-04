import { toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBall, ToyCapsule, ToyCylinder } from "./toy-primitives.tsx";

/**
 * A lost striped sock in the hallway (mouthable): an L-shaped tube about 0.2 m long,
 * white with blue stripes and a red heel and toe so it stands out on the wooden floor.
 */
export function SockModel() {
  const sockRadiusInMetres = 0.032;
  return (
    <group rotation={[0, -0.5, 0]} position={[0, sockRadiusInMetres, 0]}>
      {/* Leg part, lying along x. */}
      <group rotation={[0, 0, Math.PI / 2]}>
        <ToyCapsule radius={sockRadiusInMetres} length={0.12} color={toyPalette.white} roughness={0.95} />
        {[-0.03, 0.01].map((stripeOffset) => (
          <ToyCylinder
            key={stripeOffset}
            radius={sockRadiusInMetres + 0.002}
            height={0.016}
            position={[0, stripeOffset, 0]}
            color={toyPalette.partyBlue}
          />
        ))}
      </group>
      {/* Foot part, bent towards +z at the heel. */}
      <ToyBall radius={sockRadiusInMetres + 0.004} position={[0.075, 0, 0]} color={toyPalette.partyRed} />
      <group position={[0.075, 0, 0.055]} rotation={[Math.PI / 2, 0, 0]}>
        <ToyCapsule radius={sockRadiusInMetres} length={0.07} color={toyPalette.white} roughness={0.95} />
      </group>
      <ToyBall radius={sockRadiusInMetres + 0.003} position={[0.075, 0, 0.1]} color={toyPalette.partyRed} />
    </group>
  );
}
