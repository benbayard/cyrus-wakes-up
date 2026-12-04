import { requireTippableDefinition, type TippableModelProps, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBlock } from "./toy-primitives.tsx";

/**
 * The laptop on the coffee table (tippable, breaks when it falls).
 *
 * Upright: open, screen glowing a friendly blue and facing +z (towards the follow
 * cameras, which always look north) so it's obvious from across the room.
 * On the floor: broken. The lid has snapped off and lies screen-up beside the base, the
 * screen is dark with white crack lines, and a few keys have scattered. Origin is the
 * spot it's sitting on (table top) or where it landed (floor).
 */
const laptopDefinition = requireTippableDefinition("livingRoomLaptop");
if (!laptopDefinition.breaksWhenItFalls) {
  throw new Error("The laptop model draws broken pieces on the floor; update it if the laptop no longer breaks");
}

const laptopWidthInMetres = 0.34;
const laptopDepthInMetres = 0.23;
const laptopBaseThicknessInMetres = 0.02;
const laptopLidThicknessInMetres = 0.012;
const laptopCaseColor = "#3a3f4a";
const laptopKeyboardColor = "#22262e";
const glowingScreenColor = "#7fd3ff";
const crackedScreenColor = "#1d2330";
/** Lid tilted back to about 105°, like someone just stepped away from it. */
const openLidAngleInRadians = -1.83;

function LaptopLid({ isScreenBroken }: { readonly isScreenBroken: boolean }) {
  return (
    <group>
      <ToyBlock
        size={[laptopWidthInMetres, laptopLidThicknessInMetres, laptopDepthInMetres]}
        cornerRadius={0.005}
        position={[0, laptopLidThicknessInMetres / 2, laptopDepthInMetres / 2]}
        color={laptopCaseColor}
      />
      {/* The screen is on the lid's underside, which faces the viewer once the lid is up. */}
      <ToyBlock
        size={[laptopWidthInMetres - 0.03, 0.003, laptopDepthInMetres - 0.04]}
        position={[0, -0.001, laptopDepthInMetres / 2]}
        color={isScreenBroken ? crackedScreenColor : glowingScreenColor}
        {...(isScreenBroken ? {} : { glowColor: glowingScreenColor, glowStrength: 0.9 })}
        roughness={0.3}
      />
      {/* A star sticker on the back of the lid. */}
      <ToyBlock
        size={[0.05, 0.003, 0.05]}
        position={[0, laptopLidThicknessInMetres + 0.001, laptopDepthInMetres / 2]}
        rotation={[0, Math.PI / 4, 0]}
        color={toyPalette.partyYellow}
      />
    </group>
  );
}

export function LaptopModel({ isKnockedOntoFloor }: TippableModelProps) {
  if (isKnockedOntoFloor) {
    return (
      <group>
        <group rotation={[0, 0.5, 0]} position={[-0.08, 0, -0.03]}>
          <ToyBlock
            size={[laptopWidthInMetres, laptopBaseThicknessInMetres, laptopDepthInMetres]}
            cornerRadius={0.006}
            position={[0, laptopBaseThicknessInMetres / 2, 0]}
            color={laptopCaseColor}
          />
          <ToyBlock
            size={[laptopWidthInMetres - 0.04, 0.003, 0.11]}
            position={[0, laptopBaseThicknessInMetres, 0.02]}
            color={laptopKeyboardColor}
          />
        </group>
        {/* Snapped-off lid lying screen-up with crack lines across it. */}
        <group position={[0.14, 0, 0.1]} rotation={[0, -0.35, 0]}>
          {/* Flipped over so the screen (the lid's underside) faces up, and re-centred on this spot. */}
          <group position={[0, laptopLidThicknessInMetres + 0.002, 0]} rotation={[Math.PI, 0, 0]}>
            <group position={[0, 0, -laptopDepthInMetres / 2]}>
              <LaptopLid isScreenBroken />
            </group>
          </group>
          {[
            { crackLength: 0.2, crackAngle: 0.5, crackOffsetX: -0.02 },
            { crackLength: 0.14, crackAngle: -0.7, crackOffsetX: 0.04 },
            { crackLength: 0.1, crackAngle: 1.4, crackOffsetX: 0.07 },
          ].map(({ crackLength, crackAngle, crackOffsetX }) => (
            <ToyBlock
              key={crackAngle}
              size={[crackLength, 0.002, 0.006]}
              position={[crackOffsetX, laptopLidThicknessInMetres + 0.004, 0]}
              rotation={[0, crackAngle, 0]}
              color="#ffffff"
              glowColor="#ffffff"
              glowStrength={0.3}
            />
          ))}
        </group>
        {[
          [0.05, -0.18],
          [-0.22, 0.12],
          [0.24, -0.1],
          [-0.05, 0.2],
          [0.3, 0.18],
        ].map(([keyOffsetX = 0, keyOffsetZ = 0]) => (
          <ToyBlock
            key={`${keyOffsetX},${keyOffsetZ}`}
            size={[0.022, 0.01, 0.022]}
            position={[keyOffsetX, 0.005, keyOffsetZ]}
            rotation={[0, keyOffsetX * 10, 0]}
            color={laptopKeyboardColor}
          />
        ))}
      </group>
    );
  }

  return (
    <group>
      <ToyBlock
        size={[laptopWidthInMetres, laptopBaseThicknessInMetres, laptopDepthInMetres]}
        cornerRadius={0.006}
        position={[0, laptopBaseThicknessInMetres / 2, 0]}
        color={laptopCaseColor}
        castShadow
      />
      <ToyBlock
        size={[laptopWidthInMetres - 0.04, 0.003, 0.11]}
        position={[0, laptopBaseThicknessInMetres, -0.02]}
        color={laptopKeyboardColor}
      />
      <ToyBlock size={[0.09, 0.002, 0.05]} position={[0, laptopBaseThicknessInMetres, 0.075]} color="#4b515e" />
      {/* Hinge along the back edge (-z); the lid swings up and back from there. */}
      <group position={[0, laptopBaseThicknessInMetres, -laptopDepthInMetres / 2]} rotation={[openLidAngleInRadians, 0, 0]}>
        <LaptopLid isScreenBroken={false} />
      </group>
    </group>
  );
}
