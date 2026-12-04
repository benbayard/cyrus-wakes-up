import { toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * A tube of toothpaste (mouthable; hidden in the bathroom cabinet until it's opened),
 * lying on the floor: a white flattened tube with a blue stripe, a crimped end and a
 * blue cap. 17 cm long, a little oversized so it reads from the camera.
 */
export function ToothpasteModel() {
  return (
    <group rotation={[0, -0.4, 0]}>
      <group position={[0, 0.022, 0]} rotation={[0, 0, Math.PI / 2]}>
        <ToyCylinder
          radius={0.026}
          topRadius={0.018}
          radialSegments={12}
          height={0.14}
          stretchAlongZ={0.65}
          color={toyPalette.white}
          roughness={0.4}
        />
        <ToyCylinder radius={0.0235} height={0.03} stretchAlongZ={0.67} position={[0, -0.01, 0]} color={toyPalette.partyBlue} />
        <ToyBlock size={[0.05, 0.014, 0.008]} position={[0, -0.075, 0]} color={toyPalette.white} />
        <ToyCylinder radius={0.014} height={0.03} position={[0, 0.083, 0]} color="#2f6fd6" />
      </group>
    </group>
  );
}
