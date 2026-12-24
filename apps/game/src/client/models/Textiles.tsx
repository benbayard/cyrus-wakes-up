import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { getCachedGeometry, getToyMaterial, MergedColouredMesh } from "./toy-primitives.tsx";

/**
 * Model both fabric faces from the same square of cloth. Pull in the sides, puff up
 * the centre and leave the corners pinched. Appliqué follows that curved surface.
 */
function sewPillow(cloth: string, embroidery: "daisy" | "stripes" | "plain") {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new Color();
  function stitch(u: number, v: number, color: string, side = 1, relief = 0) {
    const fullness = Math.sqrt(Math.max(0, (1 - u * u) * (1 - v * v)));
    const height = 0.086 * fullness;
    positions.push(u * (0.17 + 0.021 * v * v), v * (0.17 + 0.021 * u * u), side * (height + relief));
    tint.set(color).multiplyScalar(0.64 + 0.42 * fullness);
    colors.push(tint.r, tint.g, tint.b);
  }
  const grid = 10;
  for (const side of [1, -1]) {
    for (let row = 0; row <= grid; row++) {
      for (let column = 0; column <= grid; column++) {
        const i = positions.length / 3;
        stitch((column * 2) / grid - 1, (row * 2) / grid - 1, cloth, side);
        const next = i + grid + 1;
        if (row === grid || column === grid) continue;
        if (side === 1) indices.push(i, i + 1, next, next, i + 1, next + 1);
        else indices.push(i, next, i + 1, next, next + 1, i + 1);
      }
    }
  }
  if (embroidery === "daisy") {
    // A flower cut from felt, with eight petals and a contrasting button in the centre.
    for (let petal = 0; petal < 8; petal++) {
      const angle = (Math.PI * petal) / 4;
      const i = positions.length / 3;
      stitch(0.39 * Math.cos(angle), 0.39 * Math.sin(angle), "#fffbdf", 1, 0.005);
      for (let j = 0; j < 10; j++) {
        const r = 0.39 + 0.29 * Math.cos((Math.PI * j) / 5);
        const s = 0.134 * Math.sin((Math.PI * j) / 5);
        stitch(r * Math.cos(angle) - s * Math.sin(angle), s * Math.cos(angle) + r * Math.sin(angle), "#ffedca", 1, 0.0035);
        indices.push(i, i + j + 1, i + ((j + 1) % 10) + 1);
      }
    }
    const i = positions.length / 3;
    stitch(0, 0, "#ffdb63", 1, 0.012);
    for (let j = 0; j < 12; j++) {
      stitch(0.18 * Math.cos((Math.PI * j) / 6), 0.18 * Math.sin((Math.PI * j) / 6), "#f6a534", 1, 0.006);
      indices.push(i, i + j + 1, i + ((j + 1) % 12) + 1);
    }
  }
  if (embroidery === "stripes") {
    for (const stripe of [-0.65, -0.47, 0.47, 0.65]) {
      for (let row = 0; row <= grid; row++) {
        const i = positions.length / 3;
        const v = (row * 2) / grid - 1;
        stitch(stripe - 0.05, v, "#fff3ce", 1, 0.0025);
        stitch(stripe + 0.05, v, "#fff3ce", 1, 0.0025);
        if (row < grid) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
      }
    }
  }
  const pillow = new BufferGeometry();
  pillow.setAttribute("position", new Float32BufferAttribute(positions, 3));
  pillow.setAttribute("color", new Float32BufferAttribute(colors, 3));
  pillow.setIndex(indices);
  pillow.computeVertexNormals();
  return pillow;
}

export function Pillow({ color, embroidery = "plain" }: { color: string; embroidery?: "daisy" | "stripes" | "plain" }) {
  const geometry = getCachedGeometry(`pillow|${color}|${embroidery}`, () => sewPillow(color, embroidery));
  return <MergedColouredMesh geometry={geometry} castShadow receiveShadow />;
}

/** A striped blanket folded over a rail at y=0. The long side hangs down towards +z. */
function drapeThrow(width: number, railDepth: number, color: string) {
  const d = railDepth / 2;
  const hem = "#fff0ce";
  // Along the drape, [height, depth, fabric colour to next row].
  const rows: [number, number, string][] = [
    [-0.19, -d - 0.036, color],
    [-0.065, -d - 0.018, color],
    [0.016, -d - 0.008, color],
    [0.027, 0, color],
    [0.019, d + 0.012, color],
    [-0.02, d + 0.026, color],
    [-0.22, d + 0.023, hem],
    [-0.235, d + 0.024, color],
    [-0.254, d + 0.025, hem],
    [-0.284, d + 0.028, color],
    [-0.321, d + 0.032, hem],
    [-0.331, d + 0.033, hem],
  ];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const steps = 20;
  const tint = new Color();
  function vertex(step: number, [height, depth]: [number, number, string], yarn: string) {
    const t = step / steps;
    const fold = Math.sin(8 * Math.PI * t + 0.7) + Math.sin(Math.PI * 14 * t + height * 4) * 0.32;
    const wave = (0.006 - height * 0.024) * fold;
    const sag = 0.022 * Math.sin(Math.PI * t) - 0.013;
    positions.push((t - 0.5) * width, height + (height < -0.1 ? sag + wave * 0.5 : wave), depth + (height < 0 ? wave : 0));
    tint.set(yarn).multiplyScalar(0.92 + fold * 0.12);
    colors.push(tint.r, tint.g, tint.b);
  }
  for (let row = 0; row < rows.length - 1; row++) {
    const start = rows[row]!;
    const end = rows[row + 1]!;
    for (let step = 0; step <= steps; step++) {
      const i = positions.length / 3;
      vertex(step, start, start[2]);
      vertex(step, end, start[2]);
      if (step < steps) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
  }
  // Individual yarn tassels continuing the uneven hem.
  const last = rows.at(-1)!;
  for (let step = 0; step < steps; step++) {
    const i = positions.length / 3;
    vertex(step + 0.15, last, hem);
    vertex(step + 0.85, last, hem);
    vertex(step + 0.5, [last[0] - 0.04, last[1] + 0.005, hem], hem);
    indices.push(i, i + 2, i + 1);
  }
  const blanket = new BufferGeometry();
  blanket.setAttribute("position", new Float32BufferAttribute(positions, 3));
  blanket.setAttribute("color", new Float32BufferAttribute(colors, 3));
  blanket.setIndex(indices);
  blanket.computeVertexNormals();
  return blanket;
}

export function DrapedThrow({ width, railDepth, color }: { width: number; railDepth: number; color: string }) {
  const geometry = getCachedGeometry(`throw|${width}|${railDepth}|${color}`, () => drapeThrow(width, railDepth, color));
  return (
    <mesh
      geometry={geometry}
      material={getToyMaterial({ color: "#ffffff", usesVertexColors: true, isDoubleSided: true })}
      receiveShadow
    />
  );
}
