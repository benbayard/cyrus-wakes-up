import { BufferGeometry, CanvasTexture, Float32BufferAttribute, MeshStandardMaterial, SRGBColorSpace } from "three";
import type { CharacterAge } from "./character-rig.ts";
import { faceDepth } from "./head-sculpt.ts";

const eyeMaterials = new Map<CharacterAge, MeshStandardMaterial>();

/** One iris swatch per age. The eye surface moves over this swatch during a blink,
 * keeping the pupil round even when only a sliver of the eye is visible. */
export function eyeMaterial(age: CharacterAge) {
  const cached = eyeMaterials.get(age);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const brush = canvas.getContext("2d")!;
  brush.fillStyle = "#fffaf0";
  brush.fillRect(0, 0, 256, 256);
  const baby = age === "baby";
  const r = baby ? 72 : 51;
  const iris = brush.createLinearGradient(128, 128 - r, 128, 128 + r);
  iris.addColorStop(0, baby ? "#103447" : "#43231e");
  iris.addColorStop(0.72, baby ? "#379f9b" : "#86552c");
  iris.addColorStop(1, baby ? "#88c4ae" : "#c48249");
  function circle(x: number, y: number, radius: number, color: string | CanvasGradient) {
    brush.fillStyle = color;
    brush.beginPath();
    brush.arc(x, y, radius, 0, Math.PI * 2);
    brush.fill();
  }
  circle(128, 128, r + 6, baby ? "#17323f" : "#291c26");
  circle(128, 128, r, iris);
  circle(128, 123, r * 0.68, "#141523");
  circle(128 + r * 0.38, 128 - r * 0.48, r * 0.25, "#ffffff");
  circle(128 - r * 0.35, 128 + r * 0.34, r * 0.11, "#d5fffb");
  brush.fillStyle = "#301d22";
  brush.fillRect(0, 0, 256, 10);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshStandardMaterial({ map, roughness: 0.56 });
  eyeMaterials.set(age, material);
  return material;
}

const columns = 17;
const rows = 7;
const verticesPerEye = columns * (rows + 2);

export function makeEyes(age: CharacterAge) {
  const baby = age === "baby";
  const w = baby ? 24 : 22;
  const h = baby ? 22 : 15;
  const midY = baby ? -13 : 0;
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(verticesPerEye * 6), 3);
  const uv = new Float32BufferAttribute(new Float32Array(verticesPerEye * 4), 2);
  const indices: number[] = [];
  const points = Array.from({ length: columns * 2 }, (_, i) => {
    const side = i < columns ? -1 : 1;
    const dx = -Math.cos(((i % columns) * Math.PI) / (columns - 1));
    const x = side * (baby ? 48 : 46) + w * dx;
    const edge = Math.sqrt(1 - dx * dx);
    const z = faceDepth(age, x, midY) - 3;
    const slope = (faceDepth(age, x, midY + h) - faceDepth(age, x, midY - h)) / (2 * h);
    return { x, dx, edge, z, slope };
  });
  for (const start of [0, verticesPerEye]) {
    for (let row = 0; row <= rows; row++) {
      if (row === rows - 1) continue;
      for (let col = 0; col < columns - 1; col++) {
        const a = start + row * columns + col;
        indices.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("uv", uv);
  /** Position the upper and lower lid arcs independently over the curved cornea.
   * The last two rows make the lash line and remain visible with closed eyes. */
  function pose(open: number, lookX: number, lookY: number) {
    for (let i = 0; i < points.length; i++) {
      const { x, dx, edge, z, slope } = points[i]!;
      const base = (i < columns ? 0 : verticesPerEye) + (i % columns);
      const bottom = -h * edge * (0.16 + 0.69 * open);
      const top = bottom + 1.85 * h * edge * open;
      for (let row = 0; row < rows + 2; row++) {
        const lash = row >= rows;
        const y = lash ? top + (row === rows ? -0.6 : 2.8) * edge : bottom + ((top - bottom) * row) / (rows - 1);
        const depth = z + slope * y - 5 * (1 - dx * dx - (y / h) ** 2);
        const j = base + row * columns;
        positions.setXYZ(j, x / 1000, (midY + y) / 1000, (depth - (lash ? 0.55 : 0)) / 1000);
        if (lash) uv.setXY(j, 0.5, 0.98);
        else uv.setXY(j, 0.5 + (w * dx - lookX) / 68, 0.5 + (y - lookY) / 68);
      }
    }
    positions.needsUpdate = true;
    uv.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  pose(1, 0, 0);
  return { geometry, pose };
}
