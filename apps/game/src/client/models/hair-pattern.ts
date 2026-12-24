import type { Vector3 } from "three";
import { createDecorationRandom } from "./toy-primitives.tsx";

// The scalp uses a translucent tint over skin. The beard includes its own skin
// base so a silver hair can stay neutral against a warm complexion.
export const scalp = "#ffcca2";
export const beard = "#efac81";

export function hairUV(p: Vector3, swatch: string): [number, number] {
  if (swatch === scalp) {
    // Azimuthal projection around the crown, with no texture seam through the whorl.
    const z = p.z + 10;
    const d = Math.hypot(p.x, z);
    const radius = Math.min(249, Math.atan2(d, p.y - 351) * 100);
    const scale = radius / Math.max(0.001, d);
    return [0.5 + (p.x * scale) / 512, (256 - z * scale) / 2048];
  }
  return [0.5 + p.x / 310, (256 + p.y - 720) / 2048];
}

type Brush = CanvasRenderingContext2D;
export function paintHair(brush: Brush, baby: boolean) {
  brush.fillStyle = baby ? "#ffffff" : beard;
  brush.fillRect(0, 0, 512, 512);
  brush.lineCap = "round";
  if (baby) paintCurls(brush);
  else paintBeard(brush);
}

function paintCurls(brush: Brush) {
  const random = createDecorationRandom(32);
  brush.translate(256, 256);
  function edge(angle: number) {
    return 154 - 65 * Math.cos(angle) - 10 * Math.sin(2.5 * Math.cos(angle)) + 6 * Math.sin(angle * 5) + 3 * Math.sin(angle * 8);
  }
  // Short, wavy strokes fan out from a shared off-centre whorl. The gaps and
  // irregular ends let the scalp show through, particularly at the hairline.
  brush.beginPath();
  for (let i = 0; i < 256; i++) {
    const angle = (i * Math.PI) / 128;
    const r = edge(angle) - 9;
    brush.lineTo(Math.sin(angle) * r, -Math.cos(angle) * r);
  }
  brush.fillStyle = "#b4a9a2";
  brush.fill();
  for (let strand = 0; strand < 2920; strand++) {
    const start = random() * Math.PI * 2;
    const radius = 5 + random() ** 0.66 * 214;
    const length = 17 + random() * 29;
    const phase = random() * Math.PI * 2;
    brush.strokeStyle = random() < 0.14 ? "#746f7977" : "#151721c6";
    brush.lineWidth = 0.72 + random() * 1.87;
    brush.beginPath();
    for (let i = 0; i <= 10; i++) {
      const r = radius + (length * i) / 10;
      const angle = start + 1.76 * Math.log(r / radius) + 0.078 * Math.sin(phase + i * 0.52);
      const x = 27 + r * Math.sin(angle);
      const z = 27 - r * Math.cos(angle);
      if (Math.hypot(x, z) > edge(Math.atan2(x, -z))) break;
      brush.lineTo(x, z);
    }
    brush.stroke();
  }
}

function paintBeard(brush: Brush) {
  const random = createDecorationRandom(198);
  brush.translate(256, 256);
  brush.scale(512 / 310, 1);
  // The upper edge rises towards the sideburns. Keep a skin margin round the
  // moving mouth, with a short moustache and a little more length at the chin.
  for (const sign of [-1, 1]) {
    brush.save();
    brush.scale(sign, 1);
    const beardShape = new Path2D("M 0 96 Q 13 100 31 90 Q 49 84 45 69 Q 92 61 111 5 L 124 3 L 125 105 L 48 146 H 0 Z");
    brush.fillStyle = "#452e29";
    brush.fill(beardShape);
    brush.save();
    brush.clip(beardShape);
    for (let i = 0; i < 1650; i++) {
      const x = random() * 119;
      const y = random() * 142;
      const silver = random() < 0.15 + 0.29 * Math.max(0, (x - 67) / 48) + 0.1 * Math.max(0, (y - 108) / 33);
      brush.strokeStyle = silver ? "#d8e2eccc" : random() < 0.6 ? "#301f21ba" : "#754c3d96";
      brush.lineWidth = 0.55 + random() * 0.88;
      brush.beginPath();
      brush.moveTo(x, y);
      brush.quadraticCurveTo(x - 1, y + 4, x - x * 0.039 + random() * 3, y + 4 + random() * 7);
      brush.stroke();
    }
    brush.restore();
    brush.restore();
  }
}
