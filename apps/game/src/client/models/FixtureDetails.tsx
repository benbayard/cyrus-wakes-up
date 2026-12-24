import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, TubeGeometry, Vector3, type Vector3Tuple } from "three";
import { getCachedGeometry, getToyMaterial, ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

export const brass = { color: "#efbc6b", metalness: 0.28, roughness: 0.35 } as const;
export const kitchenPaint = { frame: "#55958c", inset: "#427d77" };
export const porcelain = "#fffaf1";

/** Position is the middle of the painted front, excluding the projecting hardware. */
export function CabinetPanel({
  width,
  height,
  position,
  paint = kitchenPaint,
  handle,
  castShadow = false,
}: {
  readonly width: number;
  readonly height: number;
  readonly position: Vector3Tuple;
  readonly paint?: typeof kitchenPaint;
  readonly handle: "left" | "right" | "top" | "lowerLeft" | "lowerRight";
  readonly castShadow?: boolean;
}) {
  const rail = Math.min(0.058, width / 5, height / 4);
  const handleX = handle === "left" || handle === "lowerLeft" ? -1 : 1;
  const handleY = handle === "lowerLeft" || handle === "lowerRight" ? -1 : 1;
  return (
    <group position={position}>
      <ToyBlock size={[width, height, 0.016]} position={[0, 0, -0.017]} color={paint.inset} castShadow={castShadow} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <ToyBlock size={[rail, height, 0.011]} position={[(side * (width - rail)) / 2, 0, -0.0045]} color={paint.frame} />
          <ToyBlock
            size={[width - 2 * rail, rail, 0.011]}
            position={[0, (side * (height - rail)) / 2, -0.0045]}
            color={paint.frame}
          />
        </group>
      ))}
      {handle === "top" ? (
        <BrassRail position={[0, height / 2 - 0.057, 0]} length={Math.min(width * 0.52, 0.22)} />
      ) : (
        <group position={[handleX * (width / 2 - rail / 2), handleY * (height / 2 - 0.094), 0]}>
          <ToyCylinder
            radius={0.016}
            height={0.028}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, 0.013]}
            color="#8b5936"
            isTiny
          />
          <ToyBall radius={0.021} position={[0, 0, 0.032]} stretch={[1, 1, 0.75]} {...brass} isTiny />
        </group>
      )}
    </group>
  );
}

export function BrassRail({ position, length }: { readonly position: Vector3Tuple; readonly length: number }) {
  return (
    <group position={position}>
      <ToyCylinder radius={0.013} height={length} rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0.035]} {...brass} />
      {[-1, 1].map((side) => (
        <ToyCylinder
          key={side}
          radius={0.012}
          height={0.04}
          rotation={[Math.PI / 2, 0, 0]}
          position={[side * (length / 2 - 0.02), 0, 0.018]}
          {...brass}
          isTiny
        />
      ))}
    </group>
  );
}

/**
 * A single surface from the outside of the worktop, over the glazed lip and down into the sink.
 * Each row of the profile describes a rounded rectangle, with the bottom shaded for occlusion.
 */
function buildSinkGeometry(width: number, depth: number, surfaceColor: string, bowlWidth: number, bowlDepth: number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const pointsPerCorner = 5;
  const ringSize = 4 * pointsPerCorner;

  function ring(w: number, d: number, y: number, radius: number, color: string, z = 0) {
    const tint = new Color(color);
    const start = positions.length / 3;
    for (let i = 0; i < ringSize; i++) {
      const corner = Math.floor(i / pointsPerCorner);
      const angle = ((corner + (i % pointsPerCorner) / (pointsPerCorner - 1)) * Math.PI) / 2;
      positions.push(
        (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius) + radius * Math.cos(angle),
        y,
        z + (corner < 2 ? 1 : -1) * (d / 2 - radius) + radius * Math.sin(angle),
      );
      colors.push(tint.r, tint.g, tint.b);
      if (start === 0) continue;
      const current = start + i;
      const next = start + ((i + 1) % ringSize);
      indices.push(current - ringSize, current, next, current - ringSize, next, next - ringSize);
    }
  }

  ring(width, depth, -0.04, 0.008, surfaceColor);
  ring(width, depth, -0.005, 0.008, surfaceColor);
  ring(width - 0.008, depth - 0.008, 0, 0.008, surfaceColor);
  ring(bowlWidth + 0.045, bowlDepth + 0.045, 0, 0.068, surfaceColor, 0.042);
  ring(bowlWidth + 0.043, bowlDepth + 0.043, 0.002, 0.067, "#a6acaa", 0.042);
  ring(bowlWidth + 0.03, bowlDepth + 0.03, 0.016, 0.063, porcelain, 0.042);
  ring(bowlWidth, bowlDepth, 0.016, 0.055, porcelain, 0.042);
  ring(bowlWidth - 0.02, bowlDepth - 0.02, 0.004, 0.045, "#dbe6e9", 0.042);
  ring(bowlWidth - 0.047, bowlDepth - 0.047, -0.095, 0.05, "#94b5c3", 0.042);
  ring(bowlWidth - 0.1, bowlDepth - 0.1, -0.13, 0.055, "#aac6cf", 0.042);
  ring(0.044, 0.044, -0.137, 0.021, "#c5dcdf", 0.042);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Sweep forward around the projecting windowsill. The kitchen spout ends
// 40 cm out from the wall, directly over the rinsing animation.
const tapGeometry = new TubeGeometry(
  new CatmullRomCurve3([
    new Vector3(0, 0.11, 0),
    new Vector3(0, 0.23, 0.064),
    new Vector3(0, 0.36, 0.064),
    new Vector3(0, 0.467, 0.092),
    new Vector3(0, 0.51, 0.175),
    new Vector3(0, 0.47, 0.258),
    new Vector3(0, 0.414, 0.29),
  ]),
  16,
  0.016,
  8,
);

export function InsetSink({
  width,
  depth,
  surfaceColor,
  bowlWidth,
  bowlDepth,
  tapScale = 1,
}: {
  readonly width: number;
  readonly depth: number;
  readonly surfaceColor: string;
  readonly bowlWidth: number;
  readonly bowlDepth: number;
  readonly tapScale?: number;
}) {
  const geometry = getCachedGeometry(`sink:${width}|${depth}|${surfaceColor}|${bowlWidth}|${bowlDepth}`, () =>
    buildSinkGeometry(width, depth, surfaceColor, bowlWidth, bowlDepth),
  );
  return (
    <group>
      {/* The underside of the basin is visible when the vanity is open. */}
      <mesh
        geometry={geometry}
        material={getToyMaterial({ color: "#ffffff", usesVertexColors: true, isDoubleSided: true })}
        receiveShadow
      />
      <ToyCylinder radius={0.037} height={0.006} position={[0, -0.134, 0.042]} color="#83969d" />
      <ToyCylinder radius={0.02} height={0.006} position={[0, -0.132, 0.042]} color="#36434b" />
      <group position={[0, 0, -depth / 2 + 0.11]} scale={tapScale}>
        <mesh geometry={tapGeometry} material={getToyMaterial(brass)} />
        <ToyCylinder radius={0.035} height={0.03} position={[0, 0.015, 0]} {...brass} />
        <ToyCylinder radius={0.025} height={0.14} position={[0, 0.085, 0]} {...brass} />
        <ToyCylinder radius={0.024} height={0.051} position={[0, 0.411, 0.29]} rotation={[-0.25, 0, 0]} {...brass} />
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.105, 0, 0]}>
            <ToyCylinder radius={0.023} height={0.065} position={[0, 0.032, 0]} {...brass} />
            <ToyBlock size={[0.082, 0.018, 0.026]} position={[side * 0.024, 0.065, 0]} color={porcelain} />
          </group>
        ))}
      </group>
    </group>
  );
}

export function PumpSoap({ position, color }: { readonly position: Vector3Tuple; readonly color: string }) {
  return (
    <group position={position}>
      <ToyCylinder radius={0.045} height={0.138} position={[0, 0.069, 0]} color={color} />
      <ToyBall radius={0.045} stretch={[1, 0.65, 1]} position={[0, 0.138, 0]} color={color} />
      <ToyCylinder radius={0.046} height={0.057} position={[0, 0.079, 0]} color={porcelain} />
      <ToyCylinder radius={0.017} height={0.045} position={[0, 0.181, 0]} {...brass} />
      <ToyBlock size={[0.069, 0.014, 0.025]} position={[-0.02, 0.204, 0]} color="#40353c" />
    </group>
  );
}
