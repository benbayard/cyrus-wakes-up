import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { requireSolidFurnitureDefinition } from "./model-palette-and-definitions.ts";
import { MergedColouredMesh } from "./toy-primitives.tsx";

const coffeeTable = requireSolidFurnitureDefinition("livingRoomCoffeeTable");
const bone = "#ffebc7";
const indigo = "#426e78";
const terracotta = "#c86750";
const gold = "#e59a4f";

/** A flat-woven kilim. Each ring of the border joins the next edge to edge. */
function weaveRug() {
  const positions: number[] = [];
  const colors: number[] = [];
  const yarn = new Color();
  type Point = [x: number, z: number];
  function polygon(color: string, points: Point[], height = 0) {
    yarn.set(color);
    for (let i = 1; i < points.length - 1; i++) {
      const [x, z] = points[0]!;
      const [ax, az] = points[i]!;
      const [bx, bz] = points[i + 1]!;
      positions.push(x, height, z);
      if ((ax - x) * (bz - z) > (az - z) * (bx - x)) {
        positions.push(bx, height, bz, ax, height, az);
      } else {
        positions.push(ax, height, az, bx, height, bz);
      }
      for (let k = 0; k < 3; k++) colors.push(yarn.r, yarn.g, yarn.b);
    }
  }
  function diamond(x: number, z: number, w: number, h: number, color: string, raised = 0.001) {
    polygon(
      color,
      [
        [x - w, z],
        [x, z - h],
        [x + w, z],
        [x, z + h],
      ],
      raised,
    );
  }

  let halfX = 1.56;
  let halfZ = 1.01;
  for (const [width, color] of [
    [0.024, indigo],
    [0.026, bone],
    [0.12, terracotta],
    [0.023, bone],
    [0.023, indigo],
  ] as const) {
    const x = halfX - width;
    const z = halfZ - width;
    for (const side of [-1, 1]) {
      polygon(color, [
        [-halfX, side * halfZ],
        [halfX, side * halfZ],
        [x, side * z],
        [-x, side * z],
      ]);
      polygon(color, [
        [side * halfX, -halfZ],
        [side * halfX, halfZ],
        [side * x, z],
        [side * x, -z],
      ]);
    }
    halfX = x;
    halfZ = z;
  }
  polygon("#f5d8af", [
    [-halfX, -halfZ],
    [halfX, -halfZ],
    [halfX, halfZ],
    [-halfX, halfZ],
  ]);

  for (const side of [-1, 1]) {
    // Weft tassels are part of the same mesh and cast no shadows.
    for (let i = 0; i < 52; i++) {
      const z = i * 0.038 - 0.981;
      const x = 1.64 + Math.sin(i * 17) * 0.014;
      polygon(i % 3 ? bone : "#eccca2", [
        [1.56 * side, z],
        [1.56 * side, z + 0.031],
        [x * side, z + 0.028],
        [x * side, z + 0.007],
      ]);
    }
    for (let i = -8; i <= 8; i++) diamond(i * 0.175, side * 0.9, 0.06, 0.038, i % 2 ? bone : "#fabb6a");
    for (let i = -4; i <= 4; i++) diamond(side * 1.45, i * 0.18, 0.038, 0.06, i % 2 ? bone : "#fabb6a");

    // Two stepped eight-point stars flank the table. The centre stays quiet for loose items.
    const x = side * 1.01;
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const point = (r: number, offset = 0): Point => [x + Math.cos(angle + offset) * r, Math.sin(angle + offset) * r];
      polygon(i % 2 ? "#699597" : indigo, [[x, 0], point(0.153, -Math.PI / 8), point(0.264), point(0.153, Math.PI / 8)], 0.001);
    }
    diamond(x, 0, 0.122, 0.122, bone, 0.002);
    diamond(x, 0, 0.064, 0.064, terracotta, 0.003);
    for (const row of [-0.56, 0.56]) {
      diamond(x, row, 0.11, 0.15, terracotta);
      diamond(x, row, 0.052, 0.079, bone, 0.002);
      for (const offset of [-0.2, 0.2]) diamond(x + offset, row, 0.042, 0.059, gold);
      for (const t of [0.16, 0.47]) diamond(t * side, row, 0.11, 0.064, "#dea578");
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const rug = weaveRug();

export function LivingRoomRugModel() {
  const { x, z } = coffeeTable.footprint.centre;
  return <MergedColouredMesh geometry={rug} position={[x, 0.004, z + 0.06]} receiveShadow />;
}
