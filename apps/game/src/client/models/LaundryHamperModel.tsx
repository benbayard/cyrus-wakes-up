import { TorusGeometry } from "three";
import { requireSolidFurnitureDefinition } from "./model-palette-and-definitions.ts";
import { DrapedThrow } from "./Textiles.tsx";
import { getToyMaterial, ToyBall, ToyCylinder } from "./toy-primitives.tsx";

const { footprint, heightInMetres: height } = requireSolidFurnitureDefinition("nurseryLaundryHamper");
const radius = Math.min(footprint.widthAlongX, footprint.depthAlongZ) / 2 - 0.015;
const rim = new TorusGeometry(radius, 0.015, 6, 20);
const handle = new TorusGeometry(0.058, 0.011, 5, 12, Math.PI);
const darkWicker = getToyMaterial({ color: "#a26540" });

/** The fabric and laundry sit above the basket so they are visible from the parent's camera. */
export function LaundryHamperModel() {
  return (
    <group>
      <ToyCylinder
        radius={radius * 0.827}
        topRadius={radius}
        height={height - 0.025}
        radialSegments={20}
        position={[0, (height - 0.025) / 2, 0]}
        color="#dfae6b"
        castShadow
      />
      {[0.08, 0.14, 0.4, 0.46, 0.73, 0.79, 0.91].map((level) => (
        <ToyCylinder
          key={level}
          radius={radius * (0.827 + 0.173 * level) + 0.005}
          height={0.016}
          radialSegments={20}
          position={[0, (height - 0.025) * level, 0]}
          color="#b97a42"
        />
      ))}
      <ToyCylinder radius={radius * 0.944} height={0.011} radialSegments={20} position={[0, height - 0.022, 0]} color="#714430" />
      <mesh geometry={rim} material={darkWicker} position={[0, height - 0.015, 0]} rotation={[Math.PI / 2, 0, 0]} />
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={handle}
          material={darkWicker}
          position={[side * (radius - 0.008), height - 0.017, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
      ))}
      <ToyBall radius={0.101} position={[-0.051, height - 0.024, -0.057]} stretch={[1.31, 0.87, 0.99]} color="#fbe2bc" />
      <ToyBall radius={0.084} position={[0.079, height - 0.009, 0.015]} stretch={[1, 0.83, 1.25]} color="#e47b6b" />
      <group position={[0, height - 0.009, radius - 0.019]} rotation={[0, -0.114, 0]} scale={[1, 0.78, 1]}>
        <DrapedThrow width={0.156} railDepth={0.049} color="#649ac1" />
      </group>
    </group>
  );
}
