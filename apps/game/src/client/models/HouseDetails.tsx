import { apartmentOuterBounds } from "@cyrus/shared/apartment";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  MergedColouredMesh,
  ToyBlock,
  ToyCylinder,
} from "./toy-primitives.tsx";

const cream = "#fff1ce";
const oak = "#995c3e";
const slate = "#36546b";
const brick = "#b75a43";
const width = apartmentOuterBounds.maximumCorner.x;
const gableHalfSpan = 3;

// Only retain the back strip of the roof. It gives the cutaway its silhouette without
// putting a ceiling or a large shadow between the players and the camera.
const roof = (() => {
  const pieces: ColouredPieceDescription[] = [];
  const rise = 1.08;
  const slope = Math.atan2(rise, gableHalfSpan);
  const pitch = Math.PI / 6;
  const slates = ["#496b85", "#58788c", "#47667b", "#52738c", "#49677c"];
  pieces.push(
    { shape: "box", centre: [width / 2, 0.27, -0.4], size: [width + 0.56, 0.13, 1.2], rotation: [pitch, 0, 0], color: slate },
    { shape: "box", centre: [width / 2, 0.58, -0.9], size: [width + 0.61, 0.13, 0.2], color: slate },
    {
      shape: "triangle",
      centre: [gableHalfSpan, rise / 3, -0.1],
      size: [(gableHalfSpan * 2) / 0.866, 0.4, rise / 0.75],
      rotation: [-Math.PI / 2, 0, 0],
      color: "#91b6ab",
    },
    { shape: "box", centre: [width / 2, 0, -0.02], size: [width + 0.42, 0.09, 0.34], color: cream },
  );
  // Three overlapping courses over the kitchen.
  for (let row = 0; row < 3; row++) {
    const count = 18;
    const tile = (width - gableHalfSpan * 2 + 0.31) / count;
    const stagger = row % 2 ? 0.5 : 0;
    for (let col = 0; col < count + stagger; col++) {
      const start = Math.max(0, col - stagger);
      const end = Math.min(count, col + 1 - stagger);
      pieces.push({
        shape: "box",
        centre: [gableHalfSpan * 2 + ((start + end) / 2) * tile, 0.16 + 0.18 * row, -0.085 - 0.327 * row],
        size: [(end - start) * tile - 0.006, 0.072, 0.393],
        rotation: [pitch, 0, 0],
        color: slates[(col + row * 2) % slates.length]!,
      });
    }
  }
  for (const side of [-1, 1]) {
    const overhang = 0.22;
    const x = gableHalfSpan + side * ((gableHalfSpan + overhang) / 2);
    const y = (rise - overhang * Math.tan(slope)) / 2;
    const length = (gableHalfSpan + overhang) / Math.cos(slope);
    pieces.push(
      { shape: "box", centre: [x, y, -0.17], size: [length, 0.095, 0.7], rotation: [0, 0, -side * slope], color: cream },
      {
        shape: "box",
        centre: [x, y + 0.115, -0.18],
        size: [length + 0.05, 0.146, 0.8],
        rotation: [0, 0, -side * slope],
        color: slate,
      },
    );
  }
  pieces.push({ shape: "box", centre: [gableHalfSpan, rise + 0.176, -0.18], size: [0.19, 0.09, 0.85], color: slate });
  // Staggered brickwork and a projecting chimney pot.
  pieces.push({ shape: "box", centre: [10.85, 0.67, -0.42], size: [0.57, 0.91, 0.44], color: brick });
  for (let row = 0; row < 5; row++) {
    pieces.push({
      shape: "box",
      centre: [10.85 + (row % 2 ? 0.115 : -0.145), 0.61 + 0.1 * row, -0.19],
      size: [0.24, 0.08, 0.025],
      color: row % 2 ? "#d98059" : "#9c4539",
    });
  }
  pieces.push(
    { shape: "box", centre: [10.85, 1.14, -0.42], size: [0.67, 0.1, 0.53], color: "#d7855f" },
    { shape: "box", centre: [10.85, 1.192, -0.42], size: [0.44, 0.01, 0.34], color: "#503548" },
  );
  return buildMergedColouredGeometry(pieces);
})();

export function RoofModel() {
  return (
    <>
      <MergedColouredMesh geometry={roof} />
      <group position={[gableHalfSpan, 0.48, 0.1]}>
        <ToyCylinder radius={0.33} height={0.062} color={cream} rotation={[Math.PI / 2, 0, 0]} radialSegments={24} />
        <ToyCylinder radius={0.257} height={0.067} color={slate} rotation={[Math.PI / 2, 0, 0]} radialSegments={24} />
        <ToyBlock size={[0.56, 0.04, 0.04]} position={[0, 0, 0.035]} color={cream} />
        <ToyBlock size={[0.04, 0.56, 0.04]} position={[0, 0, 0.035]} color={cream} />
      </group>
    </>
  );
}

/** A framed mountain print over the couch and a little oak clock by the bookcase. */
export function LivingRoomWallArt() {
  return (
    <>
      <group position={[1.57, 1.5, 0.03]}>
        <ToyBlock size={[1.51, 0.83, 0.06]} cornerRadius={0.018} color={oak} />
        <ToyBlock size={[1.44, 0.76, 0.018]} position={[0, 0, 0.029]} color={cream} />
        <ToyBlock size={[1.28, 0.6, 0.007]} position={[0, 0, 0.04]} color="#f1ae76" />
        <ToyCylinder
          radius={0.13}
          height={0.008}
          position={[0.32, 0.115, 0.044]}
          rotation={[Math.PI / 2, 0, 0]}
          color="#fff7c3"
          radialSegments={24}
        />
        {(
          [
            [-0.25, 0.78, 0.44, "#759492"],
            [0.16, 0.75, 0.385, "#50898a"],
            [-0.35, 0.58, 0.26, "#366471"],
            [0.33, 0.62, 0.21, "#295362"],
          ] as const
        ).map(([x, span, rise, color], index) => (
          <ToyCylinder
            key={color}
            radius={span / 1.732}
            height={0.003}
            color={color}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[x, rise / 3 - 0.3, 0.05 + index * 0.003]}
            radialSegments={3}
            stretchAlongZ={(rise * 0.866) / (span * 0.75)}
          />
        ))}
      </group>
      <group position={[5.54, 1.766, 0.04]}>
        <ToyCylinder radius={0.208} height={0.075} rotation={[Math.PI / 2, 0, 0]} color={oak} radialSegments={28} />
        <ToyCylinder radius={0.175} height={0.081} rotation={[Math.PI / 2, 0, 0]} color={cream} radialSegments={28} />
        <ToyBlock size={[0.02, 0.099, 0.013]} position={[-0.039, 0.026, 0.044]} rotation={[0, 0, 1]} color={slate} />
        <ToyBlock size={[0.014, 0.139, 0.013]} position={[0.032, 0.055, 0.045]} rotation={[0, 0, -0.55]} color={slate} />
      </group>
    </>
  );
}
