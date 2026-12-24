import { Color, type Vector3 } from "three";
import type { Section } from "./character-geometry.ts";
import type { CharacterAge as Age } from "./character-rig.ts";

export const complexion = { baby: "#ffcca1", adult: "#efac80" };

/** The baby's widest section is at the temples, with a second fullness below the eyes.
 * The adult has a longer jaw, an inset lower lip, and a chin well forward of the neck. */
export const headSections: Record<Age, Section[]> = {
  baby: [
    [-118, 0, 0, -55],
    [-115, 37, 49, -49],
    [-108, 66, 84, -32],
    [-99, 88, 96, -26],
    [-86, 106, 111, -16],
    [-74, 119, 121, -6],
    [-60, 127, 127, 0],
    [-48, 130, 131, 2],
    [-38, 130, 133, 3],
    [-30, 130, 133, 4],
    [-18, 129, 134, 4],
    [-6, 130, 136, 4],
    [7, 133, 137, 4],
    [25, 135, 137, 5],
    [49, 132, 134, 6],
    [72, 124, 128, 7],
    [94, 111, 115, 8],
    [114, 94, 98, 8],
    [130, 71, 73, 9],
    [141, 44, 46, 8],
    [147, 0, 0, 8],
  ],
  adult: [
    [-140, 0, 0, -75],
    [-136, 34, 36, -64],
    [-126, 67, 78, -32],
    [-112, 80, 81, -31],
    [-98, 92, 92, -19],
    [-86, 100, 101, -14],
    [-71, 105, 109, -8],
    [-54, 110, 114, -4],
    [-47, 113, 117, -1],
    [-38, 115, 119, 1],
    [-27, 117, 121, 2],
    [-12, 117, 122, 3],
    [2, 116, 123, 4],
    [17, 117, 125, 4],
    [31, 119, 126, 4],
    [55, 120, 124, 5],
    [83, 114, 120, 6],
    [108, 100, 108, 7],
    [128, 82, 90, 6],
    [144, 51, 60, 5],
    [153, 0, 0, 4],
  ],
};

const blush = new Color("#fe806d");
const warmShadow = new Color("#ae5e51");
const beardShadow = new Color("#67413c");

function bell(d: number, width: number) {
  return Math.exp(-(d * d) / (width * width));
}

// Shape the nose, cheeks and eye sockets directly in the skin. Features such as the
// mouth and brows sample the same surface, so they wrap around it in profile too.
function relief(baby: boolean, x: number, y: number) {
  const temple = Math.abs(x);
  const nose = bell(x, baby ? 17 : 20) * ((baby ? 16 : 25) * bell(y + 40, 14) + (baby ? 5 : 17) * bell(y + 19, 32));
  const cheek = (baby ? 10 : 6) * bell(temple - 69, 34) * bell(y + 48, 29);
  const sockets = 5 * bell(temple - 47, 30) * bell(y + (baby ? 14 : 0), 20);
  return nose + cheek - sockets;
}
export function faceDepth(age: Age, x: number, y: number) {
  const sections = headSections[age];
  const i = sections.findIndex(([height]) => height >= y);
  const [bottom, w0, d0, z0 = 0] = sections[i - 1]!;
  const [top, w1, d1, z1 = 0] = sections[i]!;
  const t = (y - bottom) / (top - bottom);
  const width = w0 + (w1 - w0) * t;
  const depth = d0 + (d1 - d0) * t;
  return z0 + (z1 - z0) * t - depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2)) - relief(age === "baby", x, y);
}

/** Shape and paint subdivided points in head-local coordinates, before computing normals. */
export function sculptFace(age: Age, p: Vector3, headY: number, headZ: number) {
  const baby = age === "baby";
  const c = new Color(complexion[age]);
  const x = Math.abs(p.x);
  const y = p.y - headY;
  const z = p.z - headZ;
  if (z < 0) {
    p.z -= relief(baby, x, y);
    c.lerp(blush, (baby ? 0.86 : 0.63) * bell(x - 73, 36) * bell(y + 49, 28));
    c.lerp(blush, 0.48 * bell(x, 21) * bell(y + 43, 17));
    c.lerp(warmShadow, 0.34 * bell(x - 48, 31) * bell(y - (baby ? -9 : 8), 24));
  }
  if (baby && y > 10) {
    // Let the silhouette catch the light along a few fine, low waves.
    const angle = Math.atan2(p.x, -z);
    const wave = Math.sin(12 * angle + 0.1 * y);
    const r = Math.min(1, Math.max(0, (y - 54 * Math.cos(angle) - 11) / 36));
    p.y += r * wave * 2;
    p.x *= 1 + 0.014 * r * wave;
    p.z += 2 * r * wave;
  }
  if (!baby) {
    // Soft five o'clock shadow over the jaw.
    const line = -97 + 55 * (x / 110) ** 3;
    c.lerp(beardShadow, 0.12 * Math.min(1, Math.max(0, (line - y) / 26)));
  }
  c.lerp(warmShadow, 0.32 * Math.min(1, Math.max(0, (-y - 95) / 45)));

  const base = new Color(complexion[age]);
  return c.setRGB(c.r / base.r, c.g / base.g, c.b / base.b);
}
