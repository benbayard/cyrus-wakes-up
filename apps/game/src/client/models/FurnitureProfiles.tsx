import { BufferGeometry, Color, Float32BufferAttribute, type Vector3Tuple } from "three";
import { getCachedGeometry, getToyMaterial, vertexColoredToyMaterial } from "./toy-primitives.tsx";

/**
 * A rounded rectangle with a custom edge profile. The rings follow the outline at the
 * given height, inset and relative brightness. This lets us turn the same four corners
 * into either a rolled seam on upholstery or a chamfer on a wooden tabletop.
 */
type Ring = readonly [height: number, inset: number, brightness: number];

export function buildRoundedPanel(width: number, depth: number, corner: number, color: string, rings: readonly Ring[]) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new Color(color);
  const segmentsPerCorner = 4;
  const perimeter = 4 * (segmentsPerCorner + 1);
  for (const [height, inset, brightness] of rings) {
    const radius = Math.max(0.002, corner - inset);
    const halfX = width / 2 - inset - radius;
    const halfZ = depth / 2 - inset - radius;
    for (let quadrant = 0; quadrant < 4; quadrant++) {
      for (let step = 0; step <= segmentsPerCorner; step++) {
        const angle = (quadrant + step / segmentsPerCorner) * (Math.PI / 2);
        const x = (quadrant < 2 ? halfX : -halfX) + Math.sin(angle) * radius;
        const z = (quadrant === 0 || quadrant === 3 ? halfZ : -halfZ) + Math.cos(angle) * radius;
        positions.push(x, height, z);
        colors.push(tint.r * brightness, tint.g * brightness, tint.b * brightness);
      }
    }
  }
  const bottomCentre = positions.length / 3;
  const topCentre = bottomCentre + 1;
  const top = (rings.length - 1) * perimeter;
  for (const [height, , brightness] of [rings[0]!, rings.at(-1)!]) {
    positions.push(0, height, 0);
    colors.push(tint.r * brightness, tint.g * brightness, tint.b * brightness);
  }
  for (let i = 0; i < perimeter; i++) {
    const next = (i + 1) % perimeter;
    for (let row = 0; row < rings.length - 1; row++) {
      const a = row * perimeter + i;
      const b = row * perimeter + next;
      indices.push(a, b, b + perimeter, a, b + perimeter, a + perimeter);
    }
    // Flat centre faces. Use a fan to keep the corners free of long slivers.
    indices.push(bottomCentre, next, i, topCentre, top + i, top + next);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The flat centre of a seat is exactly at the climbable surface. The piping sits just below it. */
export function SeatCushion({
  size: [width, height, depth],
  color,
  position,
  rotation,
  highlight,
}: {
  readonly size: Vector3Tuple;
  readonly color: string;
  readonly position: Vector3Tuple;
  readonly rotation?: Vector3Tuple;
  readonly highlight?: { readonly color: string; readonly strength: number } | undefined;
}) {
  const half = height / 2;
  const geometry = getCachedGeometry(`seat|${width}|${height}|${depth}|${color}`, () =>
    buildRoundedPanel(width, depth, height * 0.5, color, [
      [-half, half * 0.65, 0.54],
      [-half * 0.78, 0.012, 0.72],
      [-half * 0.18, 0, 0.92],
      [half * 0.34, 0.007, 0.85],
      [half * 0.42, 0.002, 1.4],
      [half * 0.52, 0.007, 0.85],
      [half * 0.88, half * 0.42, 1],
      [half, half * 0.94, 1.08],
    ]),
  );
  return (
    <mesh
      geometry={geometry}
      material={
        highlight
          ? getToyMaterial({ color: highlight.color, glowColor: highlight.color, glowStrength: highlight.strength })
          : vertexColoredToyMaterial
      }
      position={position}
      rotation={rotation ?? [0, 0, 0]}
      receiveShadow
    />
  );
}
