import { TorusGeometry } from "three";
import { SeatCushion } from "./FurnitureProfiles.tsx";
import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { PottedPlant } from "./PottedPlant.tsx";
import { getToyMaterial, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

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

const mugHandle = new TorusGeometry(0.023, 0.007, 5, 12);

function OfficeChair() {
  return (
    <group position={[0, 0, deskDepthInMetres / 2 - 0.131]}>
      <SeatCushion size={[0.421, 0.082, 0.383]} position={[0, 0.454, 0]} color="#4c9492" />
      <SeatCushion size={[0.397, 0.077, 0.283]} position={[0, 0.716, 0.208]} rotation={[-1.431, 0, 0]} color="#338080" />
      <ToyBlock size={[0.06, 0.291, 0.036]} position={[0, 0.554, 0.194]} rotation={[0.145, 0, 0]} color="#38444a" />
      <ToyCylinder radius={0.031} height={0.363} position={[0, 0.243, 0]} color="#39454d" />
      <ToyCylinder radius={0.044} height={0.169} position={[0, 0.154, 0]} color="#485462" />
      {[0, 1, 2, 3, 4].map((spoke) => (
        <group key={spoke} rotation={[0, (spoke * 2 * Math.PI) / 5, 0]}>
          <ToyBlock size={[0.034, 0.028, 0.201]} position={[0, 0.071, 0.095]} rotation={[0.137, 0, 0]} color="#455765" />
          <ToyCylinder
            radius={0.031}
            height={0.037}
            position={[0, 0.031, 0.181]}
            rotation={[0, 0, Math.PI / 2]}
            color="#31313b"
            isTiny
          />
        </group>
      ))}
    </group>
  );
}

export function WorkDeskModel() {
  const legHeight = deskTopHeightInMetres - deskTopThicknessInMetres;
  const topY = deskTopHeightInMetres;
  return (
    <group>
      <ToyBlock
        size={[deskWidthInMetres, deskTopThicknessInMetres, deskDepthInMetres]}
        cornerRadius={0.012}
        position={[0, topY - deskTopThicknessInMetres / 2, 0]}
        color="#c7834f"
        castShadow
        receiveShadow
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={0.022}
            topRadius={0.038}
            height={legHeight}
            position={[sideAlongX * (deskWidthInMetres / 2 - 0.05), legHeight / 2, sideAlongZ * (deskDepthInMetres / 2 - 0.05)]}
            color="#8c533a"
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
        color="#5795ad"
        glowColor="#5795ad"
        glowStrength={0.4}
        roughness={0.3}
      />
      <group position={[0, topY + 0.3, -0.169]}>
        {/* The mail task's envelope, large enough to read from either camera. */}
        <ToyBlock size={[0.211, 0.139, 0.005]} position={[0, 0, 0]} color="#fffae7" />
        {[-1, 1].map((side) => (
          <ToyBlock
            key={side}
            size={[0.12, 0.014, 0.006]}
            position={[side * 0.048, 0.026, 0.005]}
            rotation={[0, 0, side * 0.605]}
            color="#336781"
          />
        ))}
        <ToyCylinder
          radius={0.033}
          height={0.01}
          position={[0.101, 0.068, 0.009]}
          rotation={[Math.PI / 2, 0, 0]}
          color="#fb583c"
        />
      </group>
      <ToyBlock size={[0.34, 0.015, 0.12]} cornerRadius={0.005} position={[-0.02, topY + 0.008, 0.08]} color={toyPalette.white} />
      {[0.046, 0.072, 0.098].map((z) => (
        <ToyBlock key={z} size={[0.317, 0.006, 0.017]} position={[-0.02, topY + 0.017, z]} color="#66737e" />
      ))}
      <ToyBlock size={[0.154, 0.006, 0.017]} position={[-0.02, topY + 0.017, 0.125]} color="#66737e" />
      <mesh
        geometry={mugHandle}
        material={getToyMaterial({ color: toyPalette.partyYellow, roughness: 0.35 })}
        position={[0.361, topY + 0.048, 0.06]}
      />
      <ToyCylinder
        radius={0.035}
        height={0.09}
        position={[0.32, topY + 0.045, 0.06]}
        color={toyPalette.partyYellow}
        roughness={0.35}
      />
      <ToyCylinder radius={0.03} height={0.004} position={[0.32, topY + 0.089, 0.06]} color="#6b4226" />
      <group position={[-0.38, topY, -0.138]} scale={0.51}>
        <PottedPlant />
      </group>
      <OfficeChair />
    </group>
  );
}
