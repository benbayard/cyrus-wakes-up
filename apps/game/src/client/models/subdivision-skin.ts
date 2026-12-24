import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from "three";
import { garmentUV } from "./garment-print.ts";
import { beard, hairUV, scalp } from "./hair-pattern.ts";
export type Weights = ReadonlyMap<number, number>;
interface Vertex {
  point: Vector3;
  weights: Weights;
}
interface Face {
  corners: number[];
  color: string;
}

function average(vertices: Vertex[]): Vertex {
  const point = new Vector3();
  const weights = new Map<number, number>();
  for (const vertex of vertices) {
    point.add(vertex.point);
    for (const [joint, weight] of vertex.weights) {
      weights.set(joint, (weights.get(joint) ?? 0) + weight / vertices.length);
    }
  }
  return { point: point.divideScalar(vertices.length), weights };
}

/**
 * A small Catmull-Clark control cage. All branches (even the fingers) share vertices
 * at their roots. Subdivision carries the bone weights through the same shared edges.
 * We split by fabric colour only after computing smooth normals.
 */
export class SkinCage {
  private readonly vertices: Vertex[] = [];
  private readonly faces: Face[] = [];

  vertex(x: number, y: number, z: number, weights: Weights) {
    return this.vertices.push({ point: new Vector3(x, y, z), weights }) - 1;
  }

  face(corners: number[], color: string, mirror = false) {
    this.faces.push({ corners: mirror ? [...corners].reverse() : corners, color });
  }

  /** Two horizontal sections with the same winding, starting at the front. */
  bridge(lower: number[], upper: number[], color: string, mirror = false, omit?: (i: number) => boolean) {
    for (let i = 0; i < lower.length; i++) {
      if (omit?.(i)) continue;
      const j = (i + 1) % lower.length;
      this.face([lower[i]!, upper[i]!, upper[j]!, lower[j]!], color, mirror);
    }
  }

  private subdivide() {
    const vertices = this.vertices;
    const points = [...vertices];
    const adjacentFaces = vertices.map(() => [] as Vertex[]);
    const neighbours = vertices.map(() => [] as Vertex[]);
    const faces: Face[] = [];
    const edges = new Map<number, { index: number; start: number; points: Vertex[] }>();
    for (const { corners, color } of this.faces) {
      const centre = average(corners.map((i) => vertices[i]!));
      const centreIndex = points.push(centre) - 1;
      const border = corners.map((a, i) => {
        const b = corners[(i + 1) % corners.length]!;
        const key = Math.max(a, b) * vertices.length + Math.min(a, b);
        let edge = edges.get(key);
        if (!edge) {
          edge = { start: a, index: points.push(vertices[a]!) - 1, points: [vertices[a]!, vertices[b]!] };
          edges.set(key, edge);
        } else if (import.meta.env.DEV && edge.start === a) {
          throw new Error(
            `Reversed character surface at ${vertices[a]!.point.toArray()} through ${vertices[b]!.point.toArray()}`,
          );
        }
        edge.points.push(centre);
        adjacentFaces[a]!.push(centre);
        neighbours[a]!.push(vertices[b]!);
        return edge.index;
      });
      corners.forEach((a, i) => {
        faces.push({ corners: [a, border[i]!, centreIndex, border.at(i - 1)!], color });
      });
    }
    for (const edge of edges.values()) {
      if (import.meta.env.DEV && edge.points.length !== 4) throw new Error("Open or non-manifold character mesh");
      points[edge.index] = average(edge.points);
    }
    vertices.forEach((v, i) => {
      const n = neighbours[i]!.length;
      if (!n) return;
      const meanFace = average(adjacentFaces[i]!);
      const meanNeighbour = average(neighbours[i]!);
      // (F + 2R + (n - 3)P) / n, with 2R = P + average neighbour.
      points[i] = average([meanFace, meanNeighbour, ...Array<Vertex>(n - 2).fill(v)]);
    });
    return { points, faces };
  }

  build(sculpt: (point: Vector3, weights: Weights) => Color | undefined) {
    const { points, faces } = this.subdivide();
    const tones = points.map((v) => sculpt(v.point, v.weights));
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(
        points.flatMap(({ point }) => point.multiplyScalar(0.001).toArray()),
        3,
      ),
    );
    const triangles: number[] = [];
    for (const { corners } of faces) {
      const [a, b, c, d] = corners as [number, number, number, number];
      triangles.push(a, b, c, a, c, d);
    }
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute("normal");
    const uvs: number[] = [],
      positions: number[] = [],
      normals: number[] = [],
      tints: number[] = [],
      joints: number[] = [],
      weights: number[] = [];
    const paint = new Color();
    const shared = new Map<string, number>();
    const indices = triangles.map((index, i) => {
      const color = faces[Math.floor(i / 6)]!.color;
      const key = index + color;
      const existing = shared.get(key);
      if (existing !== undefined) return existing;
      const next = shared.size;
      shared.set(key, next);
      const vertex = points[index]!;
      positions.push(vertex.point.x, vertex.point.y, vertex.point.z);
      normals.push(normal.getX(index), normal.getY(index), normal.getZ(index));
      paint.set(color);
      const millimetres = vertex.point.clone().multiplyScalar(1000);
      if (color === scalp || color === beard) {
        if (color === beard) paint.setRGB(1, 1, 1);
        uvs.push(...hairUV(millimetres, color));
      } else {
        const [u, v] = garmentUV(millimetres, color, paint);
        uvs.push(u, 0.25 + 0.75 * v);
      }
      if (tones[index]) paint.multiply(tones[index]);
      tints.push(paint.r, paint.g, paint.b);
      const influences = [...vertex.weights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = influences.reduce((sum, pair) => sum + pair[1], 0);
      for (let j = 0; j < 4; j++) {
        joints.push(influences[j]?.[0] ?? 0);
        weights.push((influences[j]?.[1] ?? 0) / total);
      }
      return next;
    });
    geometry.setIndex(indices);
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
    geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new Float32BufferAttribute(tints, 3));
    return geometry;
  }
}
