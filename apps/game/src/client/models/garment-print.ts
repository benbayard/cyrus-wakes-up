import { CanvasTexture, type Color, MeshStandardMaterial, SRGBColorSpace, type Vector3 } from "three";
import { paintHair } from "./hair-pattern.ts";

/** The print is part of the skin UVs, in bind-pose millimetres. It stretches with the
 * cloth. The first three swatches hold clothing, shoes and a white patch for plain skin. */
export const romper = "#f2652c";
export const knit = "#23252b";
export const denim = "#405c81";
export const denimBack = "#405c80";
export const shoe = "#171a20";
const grip = "#3095ad";

export function garmentUV(p: Vector3, fabric: string, tint: Color): [number, number] {
  const { x, y, z } = p;
  switch (fabric) {
    case romper:
      tint.setRGB(1, 1, 1);
      return [0.5 - x / 320, ((z < 0 ? 2 : 1) + Math.max(0.01, 0.5 + (y - 109) / 350)) / 3];
    case knit:
      tint.setRGB(1, 1, 1);
      return [0.5 - x / 640, (2.5 + (y - 294) / 640) / 3];
    case denim:
    case denimBack:
      tint.setRGB(1, 1, 1);
      return [(fabric === denim ? 0.25 : 0.75) + (Math.abs(x) - 91) / 512, (976 + y * 0.69) / 1536];
    case shoe:
      tint.setRGB(1, 1, 1);
      return [0.25 + (Math.abs(x) - 91) / 320, (0.5 + (z + 69) / 320) / 3];
    case grip:
      tint.setRGB(1, 1, 1);
      return [0.25 + (Math.abs(x) - 67) / 220, (0.5 + (z + 28) / 220) / 3];
    default:
      return [0.98, 0.02];
  }
}

function drawHoodie(brush: CanvasRenderingContext2D) {
  brush.save();
  // A pouch pocket with double-stitched diagonal openings.
  const pocket = new Path2D("M 138 400 V 350 Q 179 335 193 284 H 319 Q 333 335 374 350 V 400 Z");
  brush.fillStyle = "#2b2d34";
  brush.fill(pocket);
  brush.strokeStyle = "#12141b";
  brush.lineWidth = 5;
  brush.stroke(pocket);
  brush.strokeStyle = "#61616a";
  brush.lineWidth = 1.6;
  brush.setLineDash([3, 3]);
  brush.stroke(new Path2D("M 146 395 V 354 Q 185 338 198 290 H 314 Q 327 338 366 354 V 395 Z"));
  brush.setLineDash([]);
  // Metal eyelets, woven cords of slightly unequal length, and bound ends.
  for (const side of [-1, 1]) {
    const x = 256 + side * 29;
    const y = side === 1 ? 203 : 190;
    brush.beginPath();
    brush.arc(x, 99, 8.5, 0, Math.PI * 2);
    brush.fillStyle = "#14171d";
    brush.fill();
    brush.strokeStyle = "#85878f";
    brush.lineWidth = 3;
    brush.stroke();
    const cord = new Path2D();
    cord.moveTo(x, 100);
    cord.bezierCurveTo(x + side * 6, 118, x - side * 4, 155, x + side * 4, y);
    brush.strokeStyle = "#12141b";
    brush.lineWidth = 10;
    brush.stroke(cord);
    brush.strokeStyle = "#c3c0b4";
    brush.lineWidth = 5.5;
    brush.stroke(cord);
    brush.fillStyle = "#8e9198";
    brush.fillRect(x + side * 4 - 3.5, y - 2, 7, 14);
  }
  brush.restore();
}

function drawDenim(brush: CanvasRenderingContext2D) {
  brush.save();
  brush.translate(0, 512);
  brush.fillStyle = denim;
  brush.fillRect(0, 0, 512, 512);
  // A paler wash over the knees and subtle twill across both swatches.
  const wash = brush.createRadialGradient(122, 284, 6, 122, 284, 120);
  wash.addColorStop(0, "#739ac26b");
  wash.addColorStop(1, "#739ac200");
  brush.fillStyle = wash;
  brush.fillRect(0, 0, 256, 512);
  brush.strokeStyle = "#c5e5ff0e";
  brush.lineWidth = 1;
  brush.beginPath();
  for (let x = -512; x < 512; x += 5) {
    brush.moveTo(x, 0);
    brush.lineTo(x + 512, 512);
  }
  brush.stroke();
  const rearPocket = new Path2D("M 332 32 L 435 27 L 428 105 L 382 121 L 339 109 Z");
  brush.fillStyle = "#334c70";
  brush.fill(rearPocket);
  brush.strokeStyle = "#233b5b";
  brush.lineWidth = 4;
  brush.stroke(rearPocket);
  brush.stroke(new Path2D("M 151 21 Q 161 55 206 67"));
  brush.strokeStyle = "#d1aa78";
  brush.lineWidth = 1.6;
  brush.setLineDash([4, 2]);
  brush.stroke(new Path2D("M 338 39 L 429 34 L 423 101 L 382 115 L 344 105 Z M 146 21 Q 156 59 206 71"));
  brush.restore();
}

const materials = new Map<boolean, MeshStandardMaterial>();
export function garmentMaterial(baby: boolean) {
  const existing = materials.get(baby);
  if (existing) return existing;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 2048;
  const brush = canvas.getContext("2d")!;
  const cream = "#fff7db";
  brush.fillStyle = baby ? romper : knit;
  brush.fillRect(0, 0, 512, 1024);
  brush.lineJoin = "round";
  brush.lineCap = "round";
  if (baby) {
    // Rounded varsity numeral, with the same gold piping as the sleeves.
    const one = new Path2D("M 201 213 L 249 174 H 281 V 309 H 315 V 344 H 194 V 309 H 233 V 232 L 215 246 Z");
    brush.strokeStyle = "#cb471c";
    brush.lineWidth = 20;
    brush.stroke(one);
    brush.strokeStyle = "#ffce50";
    brush.lineWidth = 12;
    brush.stroke(one);
    brush.fillStyle = cream;
    brush.fill(one);
    for (const [x, y, r] of [
      [147, 251, 15],
      [346, 189, 13],
      [362, 283, 10],
      [196, 165, 9],
    ] as const) {
      brush.fillStyle = "#ffda65";
      brush.beginPath();
      brush.moveTo(x, y - r * 1.5);
      brush.lineTo(x + r * 0.45, y - r * 0.4);
      brush.lineTo(x + r, y);
      brush.lineTo(x + r * 0.3, y + r * 0.4);
      brush.lineTo(x, y + r * 1.5);
      brush.lineTo(x - r * 0.3, y + r * 0.4);
      brush.lineTo(x - r, y);
      brush.lineTo(x - r * 0.45, y - r * 0.4);
      brush.fill();
    }
    // Placket and snaps at the nape of the romper.
    brush.fillStyle = "#da4c22";
    brush.fillRect(237, 567, 38, 125);
    for (const y of [617, 664]) {
      brush.fillStyle = cream;
      brush.beginPath();
      brush.arc(256, y, 11, 0, 2 * Math.PI);
      brush.fill();
    }
  } else {
    drawHoodie(brush);
    drawDenim(brush);
  }
  // A separate swatch for the shoes, and a white texel for plain vertex-painted skin.
  brush.fillStyle = baby ? grip : shoe;
  brush.fillRect(0, 1024, 512, 512);
  brush.translate(0, 512);
  brush.fillStyle = cream;
  if (baby) {
    for (const x of [93, 128, 163])
      for (const y of [673, 712, 751, 790, 829, 868]) {
        brush.beginPath();
        brush.arc(x, y, 9, 0, Math.PI * 2);
        brush.fill();
      }
  } else {
    brush.fillStyle = "#5b5d67";
    for (let i = 0; i < 4; i++) {
      brush.beginPath();
      brush.roundRect(84 - i * 2, 794 + i * 25, 88 + i * 4, 9, 4);
      brush.fill();
    }
  }
  brush.fillStyle = "#fff";
  brush.fillRect(472, 944, 40, 80);
  brush.setTransform(1, 0, 0, 1, 0, 1536);
  paintHair(brush, baby);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.84 });
  materials.set(baby, material);
  return material;
}
