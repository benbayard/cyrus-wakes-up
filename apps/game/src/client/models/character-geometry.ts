import { BufferGeometry, CatmullRomCurve3, Color, Euler, Float32BufferAttribute, Vector3, type Vector3Tuple } from "three";

/** Cross sections, from bottom to top. Measurements here and in the sculpts are in millimetres. */
export type Section = [y: number, halfWidth: number, halfDepth: number, z?: number, x?: number];
type StrokePoint = [x: number, y: number, z: number, radius: number];
type Sculpt = (position: Vector3, color: Color, angle: number) => void;

/**
 * One indexed, vertex-painted surface per moving part. Joining the last column back to
 * the first keeps the normals smooth around a section (including the middle of the face).
 * Build once, share between poses. The rig and the rest of the game use metres.
 */
export class CharacterGeometry {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private rings(rows: number, sides: number, paint: string, sample: (p: Vector3, c: Color, row: number, angle: number) => void) {
    const offset = this.positions.length / 3;
    const p = new Vector3();
    const baseColor = new Color(paint);
    const c = new Color();
    for (let row = 0; row < rows; row++) {
      for (let side = 0; side < sides; side++) {
        sample(p, c.copy(baseColor), row, (side * Math.PI * 2) / sides);
        this.positions.push(p.x / 1000, p.y / 1000, p.z / 1000);
        this.colors.push(c.r, c.g, c.b);
        if (row > 0) {
          const a = offset + (row - 1) * sides + side;
          const b = side + 1 === sides ? a - side : a + 1;
          this.indices.push(a, a + sides, b, b, a + sides, b + sides);
        }
      }
    }
  }

  loft(paint: string, profile: Section[], sides = 16, sculpt?: Sculpt) {
    this.rings(profile.length, sides, paint, (p, color, row, angle) => {
      const [y, width, depth, z = 0, x = 0] = profile[row]!;
      p.set(x + width * Math.sin(angle), y, z - depth * Math.cos(angle));
      sculpt?.(p, color, angle);
    });
  }

  oval(paint: string, centre: Vector3Tuple, radii: Vector3Tuple, rotation: Vector3Tuple = [0, 0, 0], sides = 10) {
    const turn = new Euler(...rotation);
    const steps = Math.ceil(sides * 0.66);
    this.rings(steps + 1, sides, paint, (p, _color, row, angle) => {
      const latitude = (row / steps - 0.5) * Math.PI;
      p.set(
        radii[0] * Math.cos(latitude) * Math.sin(angle),
        radii[1] * Math.sin(latitude),
        -radii[2] * Math.cos(latitude) * Math.cos(angle),
      );
      p.applyEuler(turn);
      p.x += centre[0];
      p.y += centre[1];
      p.z += centre[2];
    });
  }

  /** Tapered, swept curves for locks of hair, fingers, hems and piping. */
  stroke(paint: string, points: StrokePoint[], sides = 7, stepsPerSpan = 2) {
    const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
    const segments = (points.length - 1) * stepsPerSpan;
    const { normals, binormals } = path.computeFrenetFrames(segments, false);
    const centre = new Vector3();
    this.rings(segments + 1, sides, paint, (p, _color, row, angle) => {
      if (angle === 0) path.getPoint(row / segments, centre);
      const span = Math.min(points.length - 2, Math.floor(row / stepsPerSpan));
      const k = row / stepsPerSpan - span;
      const radius = points[span]![3] * (1 - k) + points[span + 1]![3] * k;
      p.copy(centre)
        .addScaledVector(normals[row]!, radius * Math.cos(angle))
        .addScaledVector(binormals[row]!, -radius * Math.sin(angle));
    });
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}
