import { SeatCushion } from "./FurnitureProfiles.tsx";
import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  requireClimbableDefinition,
} from "./model-palette-and-definitions.ts";
import { DrapedThrow, Pillow } from "./Textiles.tsx";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * Three-seat sofa against the north wall, facing +z. The piping rolls away just below
 * Cyrus's walking plane. Arms sit outside the climbable area, within the player radius.
 * The upholstered back fits into the 20 cm between the footprint and the wall.
 */
const { footprint, heightInMetres: seatHeight } = requireClimbableDefinition("livingRoomCouch");
const { widthAlongX: width, depthAlongZ: depth } = footprint;
const seatWidth = width / 3;
const seatThickness = 0.16;
const frameTop = seatHeight - seatThickness;
const armWidth = 0.17;
const armHeight = 0.67;
const frameWidth = width + 2 * armWidth;
const frame = "#276372";
const upholstery = "#488f98";
const wood = "#91563f";

export function CouchModel({ isCyrusClimbingOnIt }: ClimbableModelProps) {
  const highlight = isCyrusClimbingOnIt
    ? {
        color: gameplayHighlightColors.cyrusIsClimbingHere,
        strength: gameplayHighlightColors.cyrusIsClimbingHereGlowStrength,
      }
    : undefined;

  return (
    <group>
      {/* Recessed wood plinth on splayed feet. */}
      <ToyBlock size={[frameWidth - 0.13, 0.045, depth + 0.03]} position={[0, 0.123, -0.08]} color={wood} cornerRadius={0.014} />
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <ToyCylinder
            key={`${x},${z}`}
            radius={0.028}
            topRadius={0.046}
            radialSegments={8}
            height={0.12}
            rotation={[-z * 0.15, 0, x * 0.2]}
            position={[x * (frameWidth / 2 - 0.14), 0.056, z * (depth / 2 - 0.065) - 0.07]}
            color="#643b32"
          />
        )),
      )}
      <ToyBlock
        size={[frameWidth, frameTop - 0.12, depth + 0.17]}
        position={[0, (frameTop + 0.14) / 2, -0.105]}
        cornerRadius={0.05}
        color={frame}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[frameWidth, 0.62, 0.145]}
        position={[0, frameTop + 0.29, -depth / 2 - 0.122]}
        cornerRadius={0.065}
        color={frame}
        castShadow
        receiveShadow
      />
      {[-1, 0, 1].map((index) => (
        <group key={index} position={[index * seatWidth, 0, 0]}>
          <SeatCushion
            size={[seatWidth - 0.008, seatThickness, depth]}
            position={[0, seatHeight - seatThickness / 2, 0]}
            color={upholstery}
            highlight={highlight}
          />
          <group position={[0, seatHeight + 0.227, -depth / 2 - 0.005]} rotation={[-0.16, 0, 0]}>
            <SeatCushion
              size={[seatWidth - 0.008, 0.168, 0.49]}
              position={[0, 0, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              color="#438691"
            />
            {[-0.17, 0.17].map((x) => (
              <ToyBall key={x} radius={0.022} isTiny position={[x, 0.022, 0.083]} stretch={[1, 1, 0.42]} color={frame} />
            ))}
          </group>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <ToyBlock
          key={side}
          size={[armWidth, armHeight - frameTop + 0.03, depth + 0.1]}
          position={[(side * (width + armWidth)) / 2, (armHeight + frameTop - 0.03) / 2, -0.063]}
          cornerRadius={0.079}
          color="#347883"
          castShadow
          receiveShadow
        />
      ))}
      <group position={[-width / 2 + 0.195, seatHeight + 0.138, -depth / 2 + 0.214]} rotation={[-0.34, 0.31, 0.22]}>
        <Pillow color="#d65f48" embroidery="daisy" />
      </group>
      <group position={[width / 2 - 0.205, seatHeight + 0.138, -depth / 2 + 0.21]} rotation={[-0.38, -0.27, -0.21]}>
        <Pillow color="#f1aa38" embroidery="stripes" />
      </group>
      <group position={[(width + armWidth) / 2, armHeight, 0.135]} rotation={[0, Math.PI / 2, 0]}>
        <DrapedThrow width={0.416} railDepth={armWidth} color="#db8068" />
      </group>
    </group>
  );
}
