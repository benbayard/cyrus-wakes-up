import { RingGeometry } from "three";
import { BrassRail, brass, InsetSink, PumpSoap, porcelain } from "./FixtureDetails.tsx";
import {
  CounterBaseCabinets,
  CounterWorktop,
  counterTopHeightInMetres,
  kitchenWorktopColor,
  worktopThicknessInMetres,
} from "./KitchenCounterModel.tsx";
import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { getCachedGeometry, getToyMaterial, ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

/**
 * Kitchen task stations (the parent holds the button at these to do chores). The ones
 * in the counter run reuse the counter's own cabinets and worktop so the kitchen reads
 * as one fitted kitchen, and each adds the thing that says what the job is: a sink with
 * a tap, a dishwasher, a chopping board with veg, a cooker with a pot. All are drawn
 * around their footprint centre, front facing +z, with the footprint's exact size and
 * the station height as the worktop height. The fridge and the bin stand on their own.
 */

const sinkStationDefinition = requireStationDefinition("kitchenSink");
const dishwasherStationDefinition = requireStationDefinition("kitchenDishwasher");
const cuttingBoardStationDefinition = requireStationDefinition("kitchenCuttingBoard");
const stoveStationDefinition = requireStationDefinition("kitchenStove");
const fridgeStationDefinition = requireStationDefinition("kitchenFridge");
const trashCanStationDefinition = requireStationDefinition("kitchenTrashCan");

for (const counterStation of [
  sinkStationDefinition,
  dishwasherStationDefinition,
  cuttingBoardStationDefinition,
  stoveStationDefinition,
]) {
  if (counterStation.heightInMetres !== counterTopHeightInMetres) {
    throw new Error(`${counterStation.objectIdentifier} is modelled as part of the counter run, so it must be counter height`);
  }
}

const steelLook = { color: "#d7e1e3", metalness: 0.28, roughness: 0.35 } as const;

/** Recessed enamel sink, with the spout directly over the dish-rinsing animation. */
export function KitchenSinkStationModel() {
  const { widthAlongX, depthAlongZ } = sinkStationDefinition.footprint;
  return (
    <group>
      <CounterBaseCabinets leftEdgeX={-widthAlongX / 2} rightEdgeX={widthAlongX / 2} depthInMetres={depthAlongZ} underSink />
      <group position={[0, counterTopHeightInMetres, 0.01]}>
        <InsetSink
          width={widthAlongX}
          depth={depthAlongZ + 0.02}
          surfaceColor={kitchenWorktopColor}
          bowlWidth={widthAlongX - 0.18}
          bowlDepth={0.442}
        />
        <PumpSoap position={[widthAlongX / 2 - 0.093, 0, -0.244]} color="#539893" />
      </group>
    </group>
  );
}

/** Dishwasher: a steel front with a control strip and bar handle, under the shared worktop. */
export function DishwasherStationModel() {
  const { widthAlongX, depthAlongZ } = dishwasherStationDefinition.footprint;
  const carcassTopHeight = counterTopHeightInMetres - worktopThicknessInMetres;
  const frontFaceZ = depthAlongZ / 2;
  return (
    <group>
      <ToyBlock size={[widthAlongX, 0.08, depthAlongZ - 0.1]} position={[0, 0.04, -0.05]} color="#4b5a57" />
      <ToyBlock
        size={[widthAlongX - 0.01, carcassTopHeight - 0.08, depthAlongZ - 0.03]}
        position={[0, (carcassTopHeight + 0.08) / 2, -0.015]}
        color="#dfe4e8"
        castShadow
      />
      <ToyBlock
        size={[widthAlongX - 0.02, carcassTopHeight - 0.2, 0.02]}
        cornerRadius={0.008}
        position={[0, (carcassTopHeight - 0.2) / 2 + 0.09, frontFaceZ - 0.01]}
        {...steelLook}
      />
      <ToyBlock
        size={[widthAlongX - 0.02, 0.08, 0.022]}
        position={[0, carcassTopHeight - 0.055, frontFaceZ - 0.01]}
        color="#2c3138"
      />
      <ToyBall
        radius={0.008}
        isTiny
        position={[widthAlongX / 2 - 0.08, carcassTopHeight - 0.055, frontFaceZ + 0.003]}
        color="#6dff8a"
        glowColor="#6dff8a"
        glowStrength={1}
      />
      <BrassRail position={[0, carcassTopHeight - 0.136, frontFaceZ]} length={widthAlongX - 0.14} />
      {[-0.22, -0.17, -0.12].map((x) => (
        <ToyCylinder
          key={x}
          position={[x, carcassTopHeight - 0.055, frontFaceZ + 0.007]}
          rotation={[Math.PI / 2, 0, 0]}
          height={0.017}
          radius={0.017}
          color={porcelain}
        />
      ))}
      <ToyBlock size={[0.225, 0.327, 0.019]} position={[-0.055, carcassTopHeight - 0.285, frontFaceZ + 0.044]} color="#faf0d9" />
      {[-0.33, -0.295, -0.155, -0.12].map((y) => (
        <ToyBlock
          key={y}
          size={[0.224, 0.016, 0.003]}
          position={[-0.055, carcassTopHeight - 0.1 + y, frontFaceZ + 0.055]}
          color="#bb543e"
        />
      ))}

      <CounterWorktop leftEdgeX={-widthAlongX / 2} rightEdgeX={widthAlongX / 2} depthInMetres={depthAlongZ} />
    </group>
  );
}

/** Chopping board station: a wooden board with a carrot, a tomato and a (toy-chunky) knife. */
export function CuttingBoardStationModel() {
  const { widthAlongX, depthAlongZ } = cuttingBoardStationDefinition.footprint;
  const boardTopHeight = counterTopHeightInMetres + 0.025;
  return (
    <group>
      <CounterBaseCabinets leftEdgeX={-widthAlongX / 2} rightEdgeX={widthAlongX / 2} depthInMetres={depthAlongZ} />
      <CounterWorktop leftEdgeX={-widthAlongX / 2} rightEdgeX={widthAlongX / 2} depthInMetres={depthAlongZ} />
      <ToyBlock
        size={[0.46, 0.025, 0.34]}
        cornerRadius={0.01}
        position={[0, counterTopHeightInMetres + 0.0125, 0.04]}
        color="#a66436"
      />
      <group position={[-0.08, boardTopHeight + 0.025, 0.02]} rotation={[0, 0.3, Math.PI / 2]}>
        <ToyCylinder radius={0.031} topRadius={0.005} radialSegments={10} height={0.197} color={toyPalette.partyOrange} />
      </group>
      <ToyBall radius={0.051} stretch={[1, 0.88, 1]} position={[0.116, boardTopHeight + 0.043, -0.043]} color="#f34628" />
      {[0, 1.1, 2.2].map((yaw) => (
        <ToyBall
          key={yaw}
          radius={0.033}
          stretch={[1, 0.19, 0.2]}
          position={[0.116, boardTopHeight + 0.088, -0.043]}
          rotation={[0, yaw, 0]}
          color="#54943e"
          isTiny
        />
      ))}
      {[-0.4, 0, 0.4].map((yaw) => (
        <ToyBall
          key={yaw}
          radius={0.055}
          stretch={[1, 0.26, 0.2]}
          position={[0.049, boardTopHeight + 0.024, -0.008 + yaw * 0.03]}
          rotation={[0, yaw, -0.19]}
          color="#66a747"
          isTiny
        />
      ))}
      <ToyCylinder
        radius={0.08}
        topRadius={0.074}
        height={0.146}
        position={[0.154, counterTopHeightInMetres + 0.073, -0.216]}
        color="#f6e7d1"
      />
      <ToyCylinder radius={0.069} height={0.004} position={[0.154, counterTopHeightInMetres + 0.146, -0.216]} color="#907358" />
      {[-0.31, 0.08, 0.41].map((angle, index) => (
        <group key={angle} position={[0.156, counterTopHeightInMetres + 0.055, -0.236 + index * 0.027]} rotation={[0, 0, angle]}>
          <ToyCylinder radius={0.011} height={0.222} position={[0, 0.111, 0]} isTiny color="#99562b" />
          <ToyBall radius={0.03} stretch={[1, 1.46, 0.36]} position={[0, 0.235, 0]} color="#bb783b" isTiny />
        </group>
      ))}
      <ToyBlock
        size={[0.16, 0.006, 0.035]}
        position={[0.06, boardTopHeight + 0.004, 0.1]}
        rotation={[0, -0.2, 0]}
        {...steelLook}
      />
      <ToyBlock
        size={[0.09, 0.02, 0.025]}
        cornerRadius={0.008}
        position={[0.18, boardTopHeight + 0.01, 0.125]}
        rotation={[0, -0.2, 0]}
        color={toyPalette.darkWood}
      />
    </group>
  );
}

/** Cooker: oven below with a window, black ceramic hob with four rings, and a pot on the back ring. */
export function StoveStationModel() {
  const { widthAlongX, depthAlongZ } = stoveStationDefinition.footprint;
  const carcassTopHeight = counterTopHeightInMetres - worktopThicknessInMetres;
  const frontFaceZ = depthAlongZ / 2;
  const ovenDoorBottom = 0.1;
  const ovenDoorTop = carcassTopHeight - 0.13;
  return (
    <group>
      <ToyBlock size={[widthAlongX, 0.08, depthAlongZ - 0.1]} position={[0, 0.04, -0.05]} color="#4b5a57" />
      <ToyBlock
        size={[widthAlongX - 0.01, carcassTopHeight - 0.08, depthAlongZ - 0.03]}
        position={[0, (carcassTopHeight + 0.08) / 2, -0.015]}
        color="#3a4048"
        castShadow
      />
      <ToyBlock
        size={[widthAlongX - 0.04, ovenDoorTop - ovenDoorBottom, 0.025]}
        cornerRadius={0.012}
        position={[0, (ovenDoorTop + ovenDoorBottom) / 2, frontFaceZ - 0.0125]}
        {...steelLook}
      />
      <ToyBlock
        size={[widthAlongX - 0.2, 0.28, 0.006]}
        position={[0, (ovenDoorTop + ovenDoorBottom) / 2 - 0.03, frontFaceZ + 0.002]}
        color="#2c3138"
        roughness={0.2}
      />
      {[-0.12, 0.005].map((y) => (
        <ToyBlock
          key={y}
          size={[widthAlongX - 0.24, 0.011, 0.005]}
          position={[0, (ovenDoorTop + ovenDoorBottom) / 2 + y, frontFaceZ + 0.006]}
          color="#505865"
        />
      ))}
      <BrassRail position={[0, ovenDoorTop - 0.056, frontFaceZ]} length={widthAlongX - 0.16} />
      {[-0.27, -0.09, 0.09, 0.27].map((knobOffsetX) => (
        <ToyCylinder
          key={knobOffsetX}
          radius={0.034}
          height={0.061}
          position={[knobOffsetX * (widthAlongX / 0.8), carcassTopHeight - 0.065, frontFaceZ]}
          rotation={[Math.PI / 2, 0, 0]}
          {...brass}
        />
      ))}
      <CounterWorktop leftEdgeX={-widthAlongX / 2} rightEdgeX={widthAlongX / 2} depthInMetres={depthAlongZ} />
      <ToyBlock
        size={[widthAlongX - 0.12, 0.008, depthAlongZ - 0.14]}
        cornerRadius={0.003}
        position={[0, counterTopHeightInMetres + 0.004, 0]}
        color="#1f2328"
        roughness={0.2}
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <group
            key={`${sideAlongX},${sideAlongZ}`}
            position={[sideAlongX * 0.158, counterTopHeightInMetres + 0.009, sideAlongZ * 0.139]}
          >
            <ToyCylinder radius={0.112} height={0.006} radialSegments={16} color="#828693" />
            <ToyCylinder radius={0.095} height={0.011} radialSegments={16} color="#373b43" />
            <ToyCylinder radius={0.063} height={0.022} color="#101820" />
          </group>
        )),
      )}
      <group position={[-0.158, counterTopHeightInMetres + 0.019, -0.139]}>
        <ToyCylinder
          radius={0.107}
          topRadius={0.134}
          height={0.151}
          position={[0, 0.076, 0]}
          color="#d8442f"
          radialSegments={18}
          castShadow
        />
        {[-1, 1].map((side) => (
          <ToyBlock
            key={side}
            size={[0.094, 0.029, 0.047]}
            position={[side * 0.151, 0.121, 0]}
            color="#802d23"
            cornerRadius={0.012}
          />
        ))}
        <ToyCylinder radius={0.14} height={0.015} position={[0, 0.155, 0]} color="#8e1f1b" radialSegments={18} />
        <ToyBall radius={0.137} stretch={[1, 0.32, 1]} position={[0, 0.159, 0]} color="#f65d3a" />
        <ToyBall radius={0.029} stretch={[1, 0.65, 1]} position={[0, 0.212, 0]} {...brass} />
      </group>
    </group>
  );
}

function FridgeArt() {
  return (
    <group rotation={[0, 0, 0.137]}>
      <ToyBlock size={[0.32, 0.25, 0.005]} position={[0, 0, 0.003]} color={porcelain} />
      <ToyCylinder
        radius={0.023}
        height={0.005}
        position={[0.105, 0.071, 0.006]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#ffb123"
      />
      {["#e75942", "#f8af32", "#76b75a", "#4d97cb"].map((color, i) => (
        <mesh
          key={color}
          geometry={getCachedGeometry(
            `fridge-art-${i}`,
            () => new RingGeometry(0.094 - i * 0.019, 0.113 - i * 0.019, 16, 1, 0, Math.PI),
          )}
          position={[-0.007, -0.062, 0.007]}
          material={getToyMaterial({ color })}
        />
      ))}
      {[-0.093, 0.091].map((x) => (
        <ToyBall key={x} radius={0.044} stretch={[1, 0.46, 0.06]} position={[x, -0.067, 0.01]} color="#abddf0" />
      ))}
      <ToyCylinder
        radius={0.029}
        height={0.024}
        position={[-0.023, 0.106, 0.013]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#e4493f"
      />
    </group>
  );
}

/** A retro pastel fridge-freezer with chunky handles and Cyrus's "artwork" on the door. */
export function FridgeStationModel() {
  const { widthAlongX, depthAlongZ } = fridgeStationDefinition.footprint;
  const fridgeHeight = fridgeStationDefinition.heightInMetres;
  const frontFaceZ = depthAlongZ / 2;
  const freezerSplitHeight = fridgeHeight * 0.68;
  const fridgeColor = "#8ac4db";
  return (
    <group>
      <ToyBlock
        size={[widthAlongX - 0.02, fridgeHeight - 0.04, depthAlongZ - 0.06]}
        cornerRadius={0.06}
        position={[0, fridgeHeight / 2 + 0.02, -0.03]}
        color={fridgeColor}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[widthAlongX - 0.04, freezerSplitHeight - 0.06, 0.05]}
        cornerRadius={0.025}
        position={[0, (freezerSplitHeight + 0.04) / 2, frontFaceZ - 0.025]}
        color={fridgeColor}
      />
      <ToyBlock
        size={[widthAlongX - 0.04, fridgeHeight - freezerSplitHeight - 0.04, 0.05]}
        cornerRadius={0.025}
        position={[0, (fridgeHeight + freezerSplitHeight) / 2, frontFaceZ - 0.025]}
        color={fridgeColor}
      />
      <ToyBlock
        size={[widthAlongX - 0.045, 0.019, 0.05]}
        position={[0, freezerSplitHeight, frontFaceZ - 0.045]}
        color="#416982"
      />
      <ToyBlock size={[widthAlongX - 0.09, 0.06, depthAlongZ - 0.09]} position={[0, 0.03, 0]} color="#38536a" />
      <ToyBlock size={[0.195, 0.05, 0.01]} position={[0, fridgeHeight - 0.123, frontFaceZ + 0.004]} color="#477b90" />
      <ToyBlock size={[0.15, 0.013, 0.008]} position={[0, fridgeHeight - 0.123, frontFaceZ + 0.011]} color={porcelain} />
      {[0.18, -0.26].map((y) => (
        <group key={y} rotation={[0, 0, Math.PI / 2]} position={[widthAlongX / 2 - 0.092, freezerSplitHeight + y, frontFaceZ]}>
          <BrassRail position={[0, 0, 0]} length={Math.abs(y) * 1.7} />
        </group>
      ))}
      <group position={[-0.062, freezerSplitHeight - 0.287, frontFaceZ]}>
        <FridgeArt />
      </group>
      <group position={[-0.082, freezerSplitHeight + 0.199, frontFaceZ]} rotation={[0, 0, -0.17]}>
        <ToyBlock size={[0.165, 0.177, 0.004]} position={[0, 0, 0.003]} color="#ffe495" />
        <ToyCylinder radius={0.026} height={0.02} position={[0, 0.072, 0.013]} rotation={[Math.PI / 2, 0, 0]} color="#5aab51" />
        {[-0.053, -0.017, 0.019].map((y) => (
          <ToyBlock key={y} size={[0.12, 0.009, 0.005]} position={[0, y, 0.006]} color="#c88a55" />
        ))}
      </group>
      <ToyCylinder
        radius={0.032}
        height={0.02}
        position={[-0.222, freezerSplitHeight + 0.125, frontFaceZ + 0.011]}
        rotation={[Math.PI / 2, 0, 0]}
        color="#f26e50"
      />
    </group>
  );
}

/** Pedal bin: a tapered green bin with a domed lid and a pedal at the front. */
export function TrashCanStationModel() {
  const { widthAlongX } = trashCanStationDefinition.footprint;
  const binHeight = trashCanStationDefinition.heightInMetres;
  const binRadius = widthAlongX / 2 - 0.03;
  return (
    <group>
      <ToyCylinder
        radius={binRadius - 0.03}
        topRadius={binRadius}
        radialSegments={18}
        height={binHeight - 0.08}
        position={[0, (binHeight - 0.08) / 2, 0]}
        color="#538f80"
        roughness={0.4}
        castShadow
      />
      <ToyCylinder
        radius={binRadius + 0.01}
        height={0.03}
        radialSegments={18}
        position={[0, binHeight - 0.065, 0]}
        color={toyPalette.darkSteel}
      />
      <ToyBall
        radius={binRadius + 0.005}
        stretch={[1, 0.25, 1]}
        position={[0, binHeight - 0.05, 0]}
        color="#538f80"
        roughness={0.4}
      />
      <ToyBlock
        size={[0.12, 0.025, 0.08]}
        cornerRadius={0.01}
        position={[0, 0.03, binRadius + 0.02]}
        color={toyPalette.darkSteel}
      />
    </group>
  );
}
