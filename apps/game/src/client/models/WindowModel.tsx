import { BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, PlaneGeometry, SRGBColorSpace } from "three";
import {
  createDecorationRandom,
  getCachedGeometry,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCylinder,
} from "./toy-primitives.tsx";

// The camera can look through a recessed sash from a fairly steep angle. A single luminous
// panorama behind the glass keeps the view bright without drawing another 3D neighbourhood.
let garden: CanvasTexture | undefined;

function gardenMap() {
  if (garden) return garden;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const brush = canvas.getContext("2d")!;
  const random = createDecorationRandom(41);
  const sky = brush.createLinearGradient(0, 0, 0, 188);
  sky.addColorStop(0, "#76c9ea");
  sky.addColorStop(1, "#fff6cc");
  brush.fillStyle = sky;
  brush.fillRect(0, 0, 1024, 256);
  function oval(x: number, y: number, width: number, height: number, color: string) {
    brush.beginPath();
    brush.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
    brush.fillStyle = color;
    brush.fill();
  }
  for (let x = -10; x < 1024; x += 90 + random() * 90) {
    const y = 20 + random() * 90;
    for (let i = -2; i <= 2; i++) oval(x + i * 12, y, 18, 20 - Math.abs(i) * 6, "#fffbeb");
  }
  for (let x = 0; x < 1100; x += 80) {
    oval(x, 200 + random() * 40, 165, 88, "#92ccc4");
    oval(x, 222 + random() * 40, 98, 78, "#82b591");
  }
  for (let x = 0; x < 1060; x += 42 + random() * 78) {
    const y = 108 + random() * 86;
    brush.fillStyle = "#956544";
    brush.fillRect(x - 3, y, 6, 155);
    for (const [dy, color] of [
      [18, "#489478"],
      [0, "#79b86a"],
      [-17, "#bcda71"],
    ] as const) {
      for (let i = -1; i <= 1; i++) {
        oval(x + i * 19, y + dy + Math.abs(i) * 12, 24, 21 + random() * 11, color);
      }
    }
  }
  for (let x = 0; x < 1050; x += 28) oval(x, 250 + random() * 24, 32, 50, "#9acf72");
  // A pair of narrow reflections across each pane.
  brush.strokeStyle = "#fffdf12e";
  for (const x of [94, 288, 503, 659, 836, 1018]) {
    for (const [offset, width] of [
      [0, 25],
      [25, 6],
    ] as const) {
      brush.beginPath();
      brush.moveTo(x + offset, 0);
      brush.lineTo(x + offset - 126, 256);
      brush.lineWidth = width;
      brush.stroke();
    }
  }
  garden = new CanvasTexture(canvas);
  garden.colorSpace = SRGBColorSpace;
  return garden;
}

export interface WindowOpening {
  readonly middle: number;
  readonly width: number;
  readonly bottom: number;
  readonly top: number;
  readonly curtain?: string;
  /** Corresponding section of the garden panorama, numbered from the left. */
  readonly view: number;
}

export function WindowView({ opening }: { readonly opening: WindowOpening }) {
  const { view, middle, bottom, top, width } = opening;
  const geometry = getCachedGeometry(`garden:${view}`, () => {
    const panel = new PlaneGeometry(1, 1);
    const uv = panel.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + view) / 3);
    return panel;
  });
  return (
    <mesh geometry={geometry} position={[middle, (bottom + top) / 2, -0.14]} scale={[width, top - bottom, 1]}>
      <meshBasicMaterial map={gardenMap()} toneMapped={false} />
    </mesh>
  );
}

/** A gathered linen panel. Each row controls the flare, offset from the jamb and depth of
 * the folds. Shade the hollows a little darker to retain the pleats in indirect light. */
function curtainPanel(color: string, side: number) {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const dye = new Color(color);
  const columns = 20;
  const profile = [
    [0, 0.25, 0.008, 0.027],
    [0.23, 0.14, 0.05, 0.018],
    [0.29, 0.12, 0.062, 0.013],
    [0.36, 0.16, 0.055, 0.018],
    [0.65, 0.276, 0.03, 0.032],
    [0.94, 0.35, 0, 0.032],
    [1, 0.36, 0, 0.022],
  ] as const;
  for (const [height, width, spread, amplitude] of profile) {
    for (let i = 0; i <= columns; i++) {
      const u = i / columns;
      const crest = -Math.cos(u * 8 * Math.PI);
      const x = side * spread + (u - 0.5) * width;
      const y = height + (height === 0 ? crest * 0.006 : 0);
      positions.push(x, y, crest * amplitude);
      const value = 0.92 + 0.18 * crest;
      colors.push(dye.r * value, dye.g * value, dye.b * value);
      if (height > 0 && i > 0) {
        const a = positions.length / 3 - 1;
        const b = a - columns - 1;
        indices.push(b - 1, b, a, b - 1, a, a - 1);
      }
    }
  }
  const fabric = new BufferGeometry();
  fabric.setAttribute("position", new Float32BufferAttribute(positions, 3));
  fabric.setAttribute("color", new Float32BufferAttribute(colors, 3));
  fabric.setIndex(indices);
  fabric.computeVertexNormals();
  return fabric;
}

const trim = "#fff5db";
const oak = "#b37646";
const brass = "#edbb6a";

export function WindowFrame({ opening }: { readonly opening: WindowOpening }) {
  const { bottom, top, curtain, middle, width } = opening;
  const height = top - bottom;
  const drape = top + 0.08;
  return (
    <group position={[middle, 0, 0]}>
      <ToyBlock size={[width + 0.22, 0.052, 0.28]} position={[0, bottom - 0.026, -0.002]} color={oak} receiveShadow />
      <ToyBlock size={[width + 0.1, 0.045, 0.06]} position={[0, bottom - 0.075, 0.015]} color={trim} />
      <ToyBlock size={[width + 0.16, 0.075, 0.12]} position={[0, top + 0.032, -0.012]} color={trim} />
      <ToyBlock size={[width, 0.032, 0.043]} position={[0, bottom + height * 0.63, -0.055]} castShadow color={trim} />
      <ToyBlock size={[0.046, height, 0.06]} position={[0, bottom + height / 2, -0.055]} castShadow color={trim} />
      {curtain && (
        <ToyCylinder radius={0.015} height={width + 0.68} position={[0, drape, 0.1]} rotation={[0, 0, Math.PI / 2]} color={oak} />
      )}
      {[-1, 1].map((side) => (
        <group key={side} position={[(side * width) / 2, 0, 0]}>
          <ToyBlock size={[0.07, height, 0.19]} position={[side * 0.03, bottom + height / 2, -0.05]} color={trim} />
          <ToyBlock size={[0.014, height, 0.025]} position={[side * 0.056, bottom + height / 2, 0.044]} color={oak} />
          {curtain && (
            <>
              <ToyBall radius={0.033} isTiny position={[side * 0.34, drape, 0.1]} color={brass} />
              <group position={[side * 0.1, 0.11, 0.14]} scale={[1, drape - 0.115, 1]}>
                <MergedColouredMesh
                  geometry={getCachedGeometry(`curtain:${curtain}:${side}`, () => curtainPanel(curtain, side))}
                />
                <ToyBlock size={[0.145, 0.028, 0.05]} cornerRadius={0.012} position={[side * 0.062, 0.29, 0.004]} color={brass} />
              </group>
            </>
          )}
        </group>
      ))}
    </group>
  );
}
