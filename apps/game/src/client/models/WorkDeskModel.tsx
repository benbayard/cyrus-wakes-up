import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * The parent's work desk in the living room (a station: answering emails between baby
 * emergencies). The desk top fills the 1.0 m × 0.6 m footprint exactly at the station
 * height (0.75 m). On it: a glowing monitor facing +z (towards the cameras), keyboard,
 * coffee mug and a little plant; a chair is tucked in at the front edge.
 */
const workDeskDefinition = requireStationDefinition("livingRoomWorkDesk");
const deskWidthInMetres = workDeskDefinition.footprint.widthAlongX;
const deskDepthInMetres = workDeskDefinition.footprint.depthAlongZ;
const deskTopHeightInMetres = workDeskDefinition.heightInMetres;
const deskTopThicknessInMetres = 0.04;

export function WorkDeskModel() {
  const legHeight = deskTopHeightInMetres - deskTopThicknessInMetres;
  const topY = deskTopHeightInMetres;
  return (
    <group>
      <ToyBlock
        size={[deskWidthInMetres, deskTopThicknessInMetres, deskDepthInMetres]}
        cornerRadius={0.012}
        position={[0, topY - deskTopThicknessInMetres / 2, 0]}
        color={toyPalette.honeyWood}
        castShadow
        receiveShadow
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.025}
            height={legHeight}
            position={[sideAlongX * (deskWidthInMetres / 2 - 0.05), legHeight / 2, sideAlongZ * (deskDepthInMetres / 2 - 0.05)]}
            color={toyPalette.white}
          />
        )),
      )}
      {/* Monitor on a stand at the back, screen glowing towards +z. */}
      <ToyBlock size={[0.14, 0.012, 0.1]} position={[0, topY + 0.006, -0.18]} color={toyPalette.darkSteel} />
      <ToyBlock size={[0.03, 0.16, 0.03]} position={[0, topY + 0.09, -0.2]} color={toyPalette.darkSteel} />
      <ToyBlock size={[0.5, 0.3, 0.03]} cornerRadius={0.01} position={[0, topY + 0.3, -0.19]} color="#2c3138" castShadow />
      <ToyBlock
        size={[0.46, 0.26, 0.004]}
        position={[0, topY + 0.3, -0.173]}
        color="#9fe0ff"
        glowColor="#9fe0ff"
        glowStrength={0.8}
        roughness={0.3}
      />
      <ToyBlock size={[0.34, 0.015, 0.12]} cornerRadius={0.005} position={[-0.02, topY + 0.008, 0.08]} color={toyPalette.white} />
      <ToyCylinder
        radius={0.035}
        height={0.09}
        position={[0.32, topY + 0.045, 0.06]}
        color={toyPalette.partyYellow}
        roughness={0.35}
      />
      <ToyCylinder radius={0.03} height={0.004} position={[0.32, topY + 0.089, 0.06]} color="#6b4226" />
      <ToyCylinder
        radius={0.045}
        topRadius={0.055}
        height={0.08}
        position={[-0.38, topY + 0.04, -0.15]}
        color={toyPalette.partyOrange}
      />
      {[-0.03, 0.03, 0].map((leafOffsetX) => (
        <ToyBall
          key={leafOffsetX}
          radius={0.045}
          position={[-0.38 + leafOffsetX, topY + 0.12 + Math.abs(leafOffsetX), -0.15]}
          color={toyPalette.partyGreen}
        />
      ))}
      {/* Chair pushed in at the front edge. */}
      <group position={[0, 0, deskDepthInMetres / 2 - 0.05]}>
        <ToyBlock size={[0.42, 0.06, 0.4]} cornerRadius={0.025} position={[0, 0.46, 0]} color={toyPalette.partyTeal} castShadow />
        <ToyBlock
          size={[0.42, 0.36, 0.05]}
          cornerRadius={0.025}
          position={[0, 0.68, 0.2]}
          color={toyPalette.partyTeal}
          castShadow
        />
        <ToyCylinder radius={0.03} height={0.4} position={[0, 0.23, 0]} color={toyPalette.darkSteel} />
        <ToyCylinder radius={0.2} height={0.03} radialSegments={10} position={[0, 0.03, 0]} color={toyPalette.darkSteel} />
      </group>
    </group>
  );
}
