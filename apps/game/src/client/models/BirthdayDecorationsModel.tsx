import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { blockLetterRowCount, buildBlockLetterPieces } from "./block-letters.ts";
import { requireSolidFurnitureDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCapsule,
  ToyCylinder,
} from "./toy-primitives.tsx";

/**
 * First-birthday party decorations in the living room. Pure dressing: nothing here is in
 * the shared object list, so it's all placed away from walking routes (on the wall, in
 * corners, on the coffee table).
 *
 * - A bunting banner spelling HAPPY 1ST BIRTHDAY CYRUS on the north wall, one block
 *   letter per pennant, tilted back so the high follow cameras see the letters face-on-ish.
 * - Two balloon bunches in the living room's south corners, gently swaying; one has a big
 *   gold "1" foil balloon.
 * - A two-tier cake with a single candle on the coffee table.
 */

const bannerMessage = "HAPPY 1ST BIRTHDAY CYRUS";
const pennantSpacingInMetres = 0.232;
const pennantWidthInMetres = 0.21;
const pennantHeightInMetres = 0.3;
const pennantThicknessInMetres = 0.012;
/** Just under the cornice, clear of the curtains. */
const bannerStringEndHeightInMetres = 2.39;
const bannerStringSagInMetres = 0.1;
const bannerLeftEndX = 0.3;
const bannerRightEndX = 5.7;
const pennantColors = [
  toyPalette.partyRed,
  toyPalette.partyBlue,
  toyPalette.partyYellow,
  toyPalette.partyGreen,
  toyPalette.partyPurple,
  toyPalette.partyOrange,
];
/** Letters are dark on the yellow pennant and white on the others, for contrast. */
const letterPixelSizeInMetres = 0.027;

function bannerStringHeightAt(positionAlongX: number): number {
  const middleX = (bannerLeftEndX + bannerRightEndX) / 2;
  const halfSpan = (bannerRightEndX - bannerLeftEndX) / 2;
  const fractionFromMiddle = (positionAlongX - middleX) / halfSpan;
  return bannerStringEndHeightInMetres - bannerStringSagInMetres * (1 - fractionFromMiddle * fractionFromMiddle);
}

/** Banner geometry, in "banner space": x along the wall, y up, pennants facing +z. Tilted when drawn. */
const bannerGeometry = (() => {
  const bannerPieces: ColouredPieceDescription[] = [];
  const firstPennantX = (bannerLeftEndX + bannerRightEndX) / 2 - ((bannerMessage.length - 1) * pennantSpacingInMetres) / 2;
  [...bannerMessage].forEach((character, characterIndex) => {
    if (character === " ") {
      return;
    }
    const pennantX = firstPennantX + characterIndex * pennantSpacingInMetres;
    const pennantTopY = bannerStringHeightAt(pennantX) - 0.01;
    const pennantColor = pennantColors[characterIndex % pennantColors.length] ?? toyPalette.partyRed;
    // The 3-sided prism's triangle has its widest edge at 1/4 of its size above its centre; its tip points down after the tilt.
    bannerPieces.push({
      shape: "triangle",
      size: [pennantWidthInMetres / 0.866, pennantThicknessInMetres, pennantHeightInMetres / 0.75],
      centre: [pennantX, pennantTopY - (pennantHeightInMetres / 0.75) * 0.25, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: pennantColor,
    });
    bannerPieces.push(
      ...buildBlockLetterPieces({
        character,
        letterCentre: [
          pennantX,
          pennantTopY - 0.025 - (blockLetterRowCount * letterPixelSizeInMetres) / 2,
          pennantThicknessInMetres / 2,
        ],
        pixelSizeInMetres: letterPixelSizeInMetres,
        pixelDepthInMetres: 0.008,
        color: pennantColor === toyPalette.partyYellow ? "#5a3d12" : "#ffffff",
      }),
    );
  });
  // The string, as short straight pieces following the sag.
  const stringSegmentCount = 24;
  for (let segmentIndex = 0; segmentIndex < stringSegmentCount; segmentIndex += 1) {
    const segmentStartX = bannerLeftEndX + ((bannerRightEndX - bannerLeftEndX) * segmentIndex) / stringSegmentCount;
    const segmentEndX = bannerLeftEndX + ((bannerRightEndX - bannerLeftEndX) * (segmentIndex + 1)) / stringSegmentCount;
    const segmentStartY = bannerStringHeightAt(segmentStartX);
    const segmentEndY = bannerStringHeightAt(segmentEndX);
    bannerPieces.push({
      shape: "box",
      size: [Math.hypot(segmentEndX - segmentStartX, segmentEndY - segmentStartY), 0.012, 0.012],
      centre: [(segmentStartX + segmentEndX) / 2, (segmentStartY + segmentEndY) / 2, 0],
      rotation: [0, 0, Math.atan2(segmentEndY - segmentStartY, segmentEndX - segmentStartX)],
      color: "#ffffff",
    });
  }
  return buildMergedColouredGeometry(bannerPieces);
})();

/** How far the banner leans back (top towards the wall), so it faces up towards the cameras. */
const bannerBackwardTiltInRadians = 0.4;

interface BalloonDescription {
  readonly offset: [number, number, number];
  readonly color: string;
}

function BalloonBunch(props: {
  readonly floorPosition: [number, number, number];
  readonly balloons: readonly BalloonDescription[];
  readonly hasGoldNumberOne: boolean;
  readonly swayPhase: number;
}) {
  const swayingGroupRef = useRef<Group>(null);
  useFrame((frameState) => {
    const swayingGroup = swayingGroupRef.current;
    if (swayingGroup) {
      const animationTimeInSeconds = frameState.clock.elapsedTime + props.swayPhase;
      swayingGroup.rotation.z = Math.sin(animationTimeInSeconds * 0.9) * 0.04;
      swayingGroup.rotation.x = Math.sin(animationTimeInSeconds * 0.7 + 1) * 0.03;
    }
  });
  return (
    <group position={props.floorPosition}>
      {/* A little gift box weighs the strings down. */}
      <ToyBlock size={[0.16, 0.12, 0.16]} cornerRadius={0.015} position={[0, 0.06, 0]} color={toyPalette.partyPink} castShadow />
      <ToyBlock size={[0.165, 0.125, 0.03]} position={[0, 0.06, 0]} color={toyPalette.partyYellow} />
      <ToyBlock size={[0.03, 0.125, 0.165]} position={[0, 0.06, 0]} color={toyPalette.partyYellow} />
      <group ref={swayingGroupRef} position={[0, 0.12, 0]}>
        {props.balloons.map((balloon) => {
          const stringLength = Math.hypot(...balloon.offset) - 0.15;
          return (
            <group key={balloon.color}>
              <ToyBall
                radius={0.13}
                stretch={[1, 1.18, 1]}
                position={balloon.offset}
                color={balloon.color}
                roughness={0.25}
                castShadow
              />
              <ToyBall
                radius={0.02}
                isTiny
                position={[balloon.offset[0], balloon.offset[1] - 0.155, balloon.offset[2]]}
                color={balloon.color}
              />
              {/* String from the gift box up to the balloon's knot. */}
              <group
                rotation={[
                  Math.atan2(balloon.offset[2], balloon.offset[1]),
                  0,
                  -Math.atan2(balloon.offset[0], balloon.offset[1]),
                ]}
              >
                <ToyCylinder radius={0.003} height={stringLength} isTiny position={[0, stringLength / 2, 0]} color="#ffffff" />
              </group>
            </group>
          );
        })}
        {props.hasGoldNumberOne && (
          <group position={[0.02, 1.15, 0.12]}>
            <ToyCapsule
              radius={0.07}
              length={0.42}
              position={[0, 0, 0]}
              color={toyPalette.gold}
              metalness={0.5}
              roughness={0.25}
              castShadow
            />
            <ToyCapsule
              radius={0.06}
              length={0.14}
              position={[-0.08, 0.2, 0]}
              rotation={[0, 0, -0.9]}
              color={toyPalette.gold}
              metalness={0.5}
              roughness={0.25}
            />
            <ToyCylinder
              radius={0.003}
              height={1.0}
              isTiny
              position={[-0.01, -0.62, -0.06]}
              rotation={[0.1, 0, 0]}
              color="#ffffff"
            />
          </group>
        )}
      </group>
    </group>
  );
}

const coffeeTableDefinition = requireSolidFurnitureDefinition("livingRoomCoffeeTable");

/** Two-tier birthday cake with one candle (he's one!), sitting on the coffee table away from the laptop. */
function BirthdayCake() {
  return (
    <group
      position={[
        coffeeTableDefinition.footprint.centre.x - 0.35,
        coffeeTableDefinition.heightInMetres,
        coffeeTableDefinition.footprint.centre.z,
      ]}
    >
      <ToyCylinder radius={0.17} height={0.012} position={[0, 0.006, 0]} color={toyPalette.white} />
      <ToyCylinder radius={0.13} height={0.09} position={[0, 0.057, 0]} color="#ffb3cf" castShadow />
      <ToyCylinder radius={0.135} height={0.015} position={[0, 0.1, 0]} color={toyPalette.white} />
      <ToyCylinder radius={0.085} height={0.07} position={[0, 0.142, 0]} color={toyPalette.white} />
      {[0, 1, 2, 3, 4, 5].map((sprinkleIndex) => (
        <ToyBall
          key={sprinkleIndex}
          radius={0.012}
          isTiny
          position={[Math.cos(sprinkleIndex * 1.05) * 0.11, 0.09, Math.sin(sprinkleIndex * 1.05) * 0.11]}
          color={pennantColors[sprinkleIndex] ?? toyPalette.partyRed}
        />
      ))}
      <ToyCylinder radius={0.008} height={0.07} position={[0, 0.212, 0]} color={toyPalette.partyBlue} />
      <ToyBall
        radius={0.014}
        stretch={[1, 1.6, 1]}
        position={[0, 0.26, 0]}
        color="#ffcf5a"
        glowColor="#ffb02e"
        glowStrength={1.2}
      />
    </group>
  );
}

/** The parts that never move (banner and cake), safe to bake into merged meshes. */
export function BirthdayBannerAndCakeModel() {
  return (
    <group>
      {/* Tilt around the string's end height (not the floor), so the banner stays on the wall. */}
      <group position={[0, bannerStringEndHeightInMetres, 0.06]} rotation={[-bannerBackwardTiltInRadians, 0, 0]}>
        <MergedColouredMesh geometry={bannerGeometry} position={[0, -bannerStringEndHeightInMetres, 0]} />
      </group>
      {/* Brass pins hold the cord out from the wall. */}
      {[bannerLeftEndX, bannerRightEndX].map((poleX) => (
        <ToyCylinder
          key={poleX}
          radius={0.02}
          height={0.12}
          rotation={[Math.PI / 2, 0, 0]}
          position={[poleX, bannerStringEndHeightInMetres, 0.05]}
          color={toyPalette.gold}
        />
      ))}
      <BirthdayCake />
    </group>
  );
}

/** The two swaying balloon bunches (animated, so never baked). */
export function BirthdayBalloonBunchesModel() {
  return (
    <group>
      <BalloonBunch
        floorPosition={[1.15, 0, 4.75]}
        hasGoldNumberOne
        swayPhase={0}
        balloons={[
          { offset: [0.05, 1.35, -0.05], color: toyPalette.partyRed },
          { offset: [0.22, 1.25, 0.05], color: toyPalette.partyYellow },
          { offset: [0.12, 1.55, 0.12], color: toyPalette.partyBlue },
        ]}
      />
      <BalloonBunch
        floorPosition={[5.65, 0, 4.6]}
        hasGoldNumberOne={false}
        swayPhase={2}
        balloons={[
          { offset: [-0.05, 1.3, -0.05], color: toyPalette.partyGreen },
          { offset: [-0.22, 1.45, 0.05], color: toyPalette.partyPink },
          { offset: [0.05, 1.6, 0.1], color: toyPalette.partyPurple },
          { offset: [-0.12, 1.15, 0.15], color: toyPalette.partyOrange },
        ]}
      />
    </group>
  );
}

export function BirthdayDecorationsModel() {
  return (
    <group>
      <BirthdayBannerAndCakeModel />
      <BirthdayBalloonBunchesModel />
    </group>
  );
}
