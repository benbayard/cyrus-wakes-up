import { ToyBlock } from "./toy-primitives.tsx";

/**
 * The dish sponge (mouthable; hidden in the sink cupboard until it's opened). A classic
 * yellow sponge with a green scrubby top, a bit bigger than life (14 × 9 cm) so it reads
 * from the parent's camera.
 */
export function DishSpongeModel() {
  return (
    <group rotation={[0, 0.4, 0]}>
      <ToyBlock size={[0.14, 0.04, 0.09]} cornerRadius={0.012} position={[0, 0.02, 0]} color="#ffd84a" roughness={0.95} />
      <ToyBlock size={[0.14, 0.015, 0.09]} cornerRadius={0.005} position={[0, 0.047, 0]} color="#3fae5a" roughness={0.95} />
    </group>
  );
}
