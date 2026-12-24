import {
  type ApartmentRoomArea,
  apartmentOuterBounds,
  apartmentRoomAreas,
  interactiveObjectDefinitions,
  interiorWallFootprints,
} from "@cyrus/shared/apartment";
import { CanvasTexture, SRGBColorSpace } from "three";
import { requireOpenableDefinition } from "./model-palette-and-definitions.ts";
import { createDecorationRandom } from "./toy-primitives.tsx";

type Brush = CanvasRenderingContext2D;
const pixelsPerMetre = 128;
const { maximumCorner: farCorner } = apartmentOuterBounds;

// Draw in metres, with north at the top. Fine grain, bevels and grout can then mipmap away
// cleanly on a phone instead of flickering in the distance like separate geometry.
function oakBoards(brush: Brush, width: number, depth: number, random: () => number) {
  const board = 1.85;
  const row = depth / Math.round(depth / 0.195);
  const oak = ["#d99d6d", "#e4af7d", "#e9b880", "#dfaa76", "#e4b180", "#eabe90"];
  brush.fillStyle = "#956240";
  brush.fillRect(0, 0, width, depth);
  for (let y = 0; y < depth; y += row) {
    for (let x = -board * random(); x < width; x += board) {
      brush.fillStyle = oak[Math.floor(random() * oak.length)]!;
      brush.fillRect(x, y, board - 0.006, row - 0.007);
      brush.fillStyle = "#fff2be88";
      brush.fillRect(x, y, board, 0.008);
      const knotX = x + 0.3 + random() * (board - 0.6);
      const knotY = y + row * (0.27 + random() * 0.46);
      for (let grain = 0; grain < 9; grain++) {
        const level = y + row * random();
        const arc = 0.045 * Math.sign(level - knotY) * Math.exp(-Math.abs(level - knotY) * 22);
        brush.beginPath();
        brush.moveTo(x, level);
        brush.bezierCurveTo(knotX - 0.16, level, knotX - 0.19, level + arc, knotX, level + arc);
        brush.bezierCurveTo(knotX + 0.17, level + arc, knotX + 0.11, level, x + board, level);
        brush.strokeStyle = random() < 0.5 ? "#96562d21" : "#fff3c336";
        brush.lineWidth = 0.004 + random() * 0.006;
        brush.stroke();
      }
      if (random() < 0.36) {
        brush.fillStyle = "#93542e50";
        brush.beginPath();
        brush.ellipse(knotX, knotY, 0.055, 0.014, 0, 0, Math.PI * 2);
        brush.fill();
      }
    }
  }
}

/** Large warm limestone tiles in the kitchen, smaller blue and white mosaics in the bath. */
function tiles(brush: Brush, width: number, depth: number, bathroom: boolean) {
  brush.fillStyle = bathroom ? "#92b4b8" : "#bdab91";
  brush.fillRect(0, 0, width, depth);
  const size = bathroom ? 0.25 : 0.5;
  for (let row = 0; row < depth / size; row++) {
    for (let col = 0; col < width / size; col++) {
      const x = col * size;
      const y = row * size;
      const light = (row + col) % 2 === 0;
      brush.fillStyle = bathroom ? (light ? "#e7f5f0" : "#c1dfe0") : light ? "#e9d9be" : "#f6e8cf";
      brush.beginPath();
      brush.roundRect(x + 0.004, y + 0.004, size - 0.008, size - 0.008, 0.018);
      brush.fill();
      brush.fillStyle = "#ffffff90";
      brush.fillRect(x + 0.018, y + 0.005, size - 0.036, 0.01);
      brush.save();
      brush.translate(x, y);
      brush.rotate(Math.PI / 4);
      const half = bathroom ? 0.025 : 0.047;
      brush.fillStyle = bathroom ? "#598697" : "#719b90";
      brush.fillRect(-half, -half, 2 * half, 2 * half);
      brush.strokeStyle = "#fff7e9";
      brush.lineWidth = 0.008;
      brush.strokeRect(-half, -half, 2 * half, 2 * half);
      brush.restore();
    }
  }
}

/** A flat, striped cotton bath mat just in front of the vanity. */
function bathMat(brush: Brush) {
  brush.save();
  const { centre, widthAlongX } = requireOpenableDefinition("bathroomVanityCabinet").footprint;
  brush.translate(centre.x - widthAlongX / 2 - 0.4, centre.z);
  brush.beginPath();
  brush.roundRect(-0.3, -0.55, 0.6, 1.1, 0.064);
  brush.fillStyle = "#448683";
  brush.shadowColor = "#17374966";
  brush.shadowBlur = 6;
  brush.fill();
  brush.shadowBlur = 0;
  for (const end of [-1, 1]) {
    brush.fillStyle = "#ffebcf";
    brush.fillRect(-0.3, end * 0.445 - 0.02, 0.6, 0.04);
    brush.fillRect(-0.3, end * 0.38 - 0.01, 0.6, 0.02);
  }
  brush.restore();
}

/** The nursery's quilted play mat. Keep the middle low contrast so loose toys stand out. */
function playMat(brush: Brush) {
  brush.save();
  brush.translate(3.25, 2.06);
  const disc = (radius: number, color: string) => {
    brush.beginPath();
    brush.arc(0, 0, radius, 0, Math.PI * 2);
    brush.fillStyle = color;
    brush.fill();
  };
  brush.shadowColor = "#75442577";
  brush.shadowBlur = 8;
  disc(1.21, "#a26048");
  brush.shadowBlur = 0;
  disc(1.2, "#fff0c6");
  disc(1.17, "#d38067");
  disc(1.1, "#f7dfb2");
  for (let ray = 0; ray < 32; ray++) {
    brush.rotate(Math.PI / 16);
    brush.fillStyle = ray % 2 ? "#eda65f" : "#f6c570";
    brush.beginPath();
    brush.moveTo(-0.068, 0.65);
    brush.lineTo(0, ray % 2 ? 1.02 : 0.91);
    brush.lineTo(0.068, 0.65);
    brush.fill();
  }
  disc(0.665, "#f9c66c");
  brush.lineWidth = 0.012;
  brush.strokeStyle = "#fff5d9";
  brush.setLineDash([0.035, 0.025]);
  for (const radius of [0.62, 1.135]) {
    brush.beginPath();
    brush.arc(0, 0, radius, 0, Math.PI * 2);
    brush.stroke();
  }
  brush.restore();
}

/** Gentle static occlusion at floor level, including the furniture which never moves. */
function contactShadows(brush: Brush) {
  brush.save();
  brush.beginPath();
  for (const { centre, widthAlongX, depthAlongZ } of interiorWallFootprints) {
    brush.rect(centre.x - widthAlongX / 2, centre.z - depthAlongZ / 2, widthAlongX, depthAlongZ);
  }
  brush.fillStyle = "#56312d44";
  brush.shadowColor = "#43211c";
  brush.shadowBlur = 0.14 * pixelsPerMetre;
  brush.fill();
  brush.fillStyle = "#45221e42";
  brush.shadowColor = "#38152abb";
  brush.shadowBlur = 0.18 * pixelsPerMetre;
  brush.beginPath();
  for (const object of interactiveObjectDefinitions) {
    // Skip movable objects and thin drawer fronts mounted on other furniture.
    if (object.objectKind === "door" || object.objectKind === "tippable") continue;
    if (object.objectKind === "openable" && object.footprint.depthAlongZ < 0.2) continue;
    const { centre, widthAlongX, depthAlongZ } = object.footprint;
    brush.roundRect(centre.x - widthAlongX / 2, centre.z - depthAlongZ / 2, widthAlongX, depthAlongZ, 0.095);
  }
  brush.fill();
  brush.restore();
}

function paintRoom(brush: Brush, room: ApartmentRoomArea, random: () => number) {
  const { minimumCorner, maximumCorner, roomIdentifier } = room;
  const width = maximumCorner.x - minimumCorner.x;
  const depth = maximumCorner.z - minimumCorner.z;
  brush.save();
  brush.translate(minimumCorner.x, minimumCorner.z);
  brush.beginPath();
  brush.rect(0, 0, width, depth);
  brush.clip();
  if (roomIdentifier === "livingRoom" || roomIdentifier === "nursery") {
    oakBoards(brush, width, depth, random);
    if (roomIdentifier === "nursery") playMat(brush);
  } else {
    tiles(brush, width, depth, roomIdentifier === "bathroom");
  }
  brush.restore();
}

function outsideWallShadows(brush: Brush) {
  brush.save();
  for (const span of [farCorner.x, farCorner.z, farCorner.x, farCorner.z]) {
    const edge = brush.createLinearGradient(0, 0, 0, 0.36);
    edge.addColorStop(0, "#57262664");
    edge.addColorStop(0.4, "#70332720");
    edge.addColorStop(1, "#70332700");
    brush.fillStyle = edge;
    brush.fillRect(0, 0, span, 0.36);
    brush.translate(span, 0);
    brush.rotate(Math.PI / 2);
  }
  brush.restore();
}

let floorMap: CanvasTexture | undefined;

/** All four rooms share one texture and one plane. Build only when a 3D scene actually mounts. */
export function getFloorMap(): CanvasTexture {
  if (floorMap) return floorMap;
  const canvas = document.createElement("canvas");
  canvas.width = farCorner.x * pixelsPerMetre;
  canvas.height = farCorner.z * pixelsPerMetre;
  const brush = canvas.getContext("2d", { alpha: false })!;
  brush.scale(pixelsPerMetre, pixelsPerMetre);
  const random = createDecorationRandom(28);
  for (const room of apartmentRoomAreas) paintRoom(brush, room, random);
  outsideWallShadows(brush);
  bathMat(brush);
  contactShadows(brush);
  floorMap = new CanvasTexture(canvas);
  floorMap.colorSpace = SRGBColorSpace;
  floorMap.anisotropy = 4;
  return floorMap;
}
