import { BufferGeometry, Float32BufferAttribute } from "three";
import { getToyMaterial, ToyCylinder } from "./toy-primitives.tsx";

// Each leaf has a raised midrib, cupped edges and a tip that curls back down.
const leaf = new BufferGeometry();
leaf.setAttribute(
  "position",
  new Float32BufferAttribute(
    [
      0, 0, 0, -0.035, 0.112, 0.053, 0, 0.118, 0.062, 0.035, 0.112, 0.053, -0.048, 0.152, 0.125, 0, 0.168, 0.122, 0.048, 0.152,
      0.125, -0.028, 0.156, 0.186, 0, 0.164, 0.188, 0.028, 0.156, 0.186, 0, 0.132, 0.222,
    ],
    3,
  ),
);
leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 8, 4, 8, 5, 5, 8, 9, 5, 9, 6, 7, 10, 8, 8, 10, 9]);
leaf.computeVertexNormals();

const leaves = Array.from({ length: 10 }, (_, index) => ({
  rotation: index * 2.4,
  color: ["#4e8858", "#7f9e4e", "#397359"][index % 3]!,
  outer: index < 5,
}));
export function PottedPlant() {
  return (
    <group>
      <ToyCylinder radius={0.075} topRadius={0.114} height={0.159} position={[0, 0.0795, 0]} color="#c65e44" castShadow />
      <ToyCylinder radius={0.12} height={0.033} position={[0, 0.151, 0]} color="#ef9c6f" />
      <ToyCylinder radius={0.107} height={0.011} position={[0, 0.164, 0]} color="#56382e" />
      {leaves.map(({ rotation, color, outer }) => (
        <group key={rotation} rotation={[0, rotation, 0]} position={[0, 0.162, 0]}>
          <mesh
            geometry={leaf}
            material={getToyMaterial({ color, isDoubleSided: true })}
            rotation={[outer ? 0.25 : -0.49, 0, 0]}
            scale={outer ? 1 : 0.84}
          />
        </group>
      ))}
    </group>
  );
}
