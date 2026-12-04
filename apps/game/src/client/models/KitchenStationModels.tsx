import {
  CounterBaseCabinets,
  CounterWorktop,
  counterTopHeightInMetres,
  kitchenWorktopColor,
  worktopThicknessInMetres,
} from "./KitchenCounterModel.tsx";
import { requireStationDefinition, toyPalette } from "./model-palette-and-definitions.ts";
import { ToyBall, ToyBlock, ToyCylinder } from "./toy-primitives.tsx";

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

const steelLook = { color: toyPalette.steel, metalness: 0.5, roughness: 0.3 } as const;

/** Cabinets plus worktop spanning a station's whole footprint, shared by the sink and chopping-board stations. */
function StationCounterUnit({
  widthInMetres,
  depthInMetres,
}: {
  readonly widthInMetres: number;
  readonly depthInMetres: number;
}) {
  return (
    <>
      <CounterBaseCabinets leftEdgeX={-widthInMetres / 2} rightEdgeX={widthInMetres / 2} depthInMetres={depthInMetres} />
      <CounterWorktop leftEdgeX={-widthInMetres / 2} rightEdgeX={widthInMetres / 2} depthInMetres={depthInMetres} />
    </>
  );
}

/** Sink: a steel basin set into the worktop, a curved tap with hot/cold knobs, and a bottle of washing-up liquid. */
export function KitchenSinkStationModel() {
  const { widthAlongX, depthAlongZ } = sinkStationDefinition.footprint;
  const topHeight = counterTopHeightInMetres;
  return (
    <group>
      <StationCounterUnit widthInMetres={widthAlongX} depthInMetres={depthAlongZ} />
      <ToyBlock
        size={[widthAlongX - 0.16, 0.006, 0.44]}
        cornerRadius={0.002}
        position={[0, topHeight + 0.003, 0.03]}
        {...steelLook}
      />
      <ToyBlock
        size={[widthAlongX - 0.24, 0.004, 0.36]}
        position={[0, topHeight + 0.007, 0.03]}
        color="#8d99a6"
        metalness={0.4}
        roughness={0.25}
      />
      <ToyCylinder radius={0.018} height={0.24} position={[0, topHeight + 0.12, -depthAlongZ / 2 + 0.08]} {...steelLook} />
      <ToyCylinder
        radius={0.015}
        height={0.14}
        position={[0, topHeight + 0.235, -depthAlongZ / 2 + 0.14]}
        rotation={[Math.PI / 2, 0, 0]}
        {...steelLook}
      />
      {[-1, 1].map((sideSign) => (
        <ToyCylinder
          key={sideSign}
          radius={0.02}
          height={0.04}
          isTiny
          position={[sideSign * 0.09, topHeight + 0.02, -depthAlongZ / 2 + 0.07]}
          color={sideSign < 0 ? "#ff7b7b" : "#7bb8ff"}
        />
      ))}
      <ToyCylinder
        radius={0.03}
        height={0.14}
        position={[widthAlongX / 2 - 0.06, topHeight + 0.07, -0.18]}
        color={toyPalette.partyGreen}
        roughness={0.3}
      />
      <ToyCylinder
        radius={0.01}
        height={0.03}
        position={[widthAlongX / 2 - 0.06, topHeight + 0.155, -0.18]}
        color={toyPalette.white}
      />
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
      <ToyBlock
        size={[widthAlongX - 0.16, 0.022, 0.025]}
        cornerRadius={0.008}
        position={[0, carcassTopHeight - 0.13, frontFaceZ + 0.015]}
        color={toyPalette.darkSteel}
      />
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
      <StationCounterUnit widthInMetres={widthAlongX} depthInMetres={depthAlongZ} />
      <ToyBlock
        size={[0.42, 0.025, 0.3]}
        cornerRadius={0.01}
        position={[0, counterTopHeightInMetres + 0.0125, 0.04]}
        color="#f0c98d"
      />
      <group position={[-0.08, boardTopHeight + 0.02, 0.02]} rotation={[0, 0.3, Math.PI / 2]}>
        <ToyCylinder radius={0.02} topRadius={0.004} radialSegments={10} height={0.16} color={toyPalette.partyOrange} />
      </group>
      <ToyBall radius={0.035} stretch={[1, 0.85, 1]} position={[0.1, boardTopHeight + 0.03, -0.05]} color={toyPalette.partyRed} />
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
      <ToyBlock
        size={[widthAlongX - 0.2, 0.018, 0.02]}
        position={[0, ovenDoorTop - 0.05, frontFaceZ + 0.012]}
        color={toyPalette.darkSteel}
      />
      {[-0.27, -0.09, 0.09, 0.27].map((knobOffsetX) => (
        <ToyCylinder
          key={knobOffsetX}
          radius={0.022}
          height={0.025}
          isTiny
          position={[knobOffsetX * (widthAlongX / 0.8), carcassTopHeight - 0.065, frontFaceZ + 0.012]}
          rotation={[Math.PI / 2, 0, 0]}
          color={toyPalette.white}
        />
      ))}
      <ToyBlock
        size={[widthAlongX, worktopThicknessInMetres, depthAlongZ + 0.02]}
        cornerRadius={0.008}
        position={[0, counterTopHeightInMetres - worktopThicknessInMetres / 2, 0.01]}
        color={kitchenWorktopColor}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[widthAlongX - 0.12, 0.008, depthAlongZ - 0.14]}
        cornerRadius={0.003}
        position={[0, counterTopHeightInMetres + 0.004, 0]}
        color="#1f2328"
        roughness={0.2}
      />
      {[-1, 1].flatMap((sideAlongX) =>
        [-1, 1].map((sideAlongZ) => (
          <ToyCylinder
            key={`${sideAlongX},${sideAlongZ}`}
            radius={sideAlongZ > 0 ? 0.08 : 0.065}
            height={0.004}
            position={[sideAlongX * 0.16, counterTopHeightInMetres + 0.009, sideAlongZ * 0.12]}
            color="#8a3434"
            roughness={0.4}
          />
        )),
      )}
      {/* A pot of something for dinner on the back-left ring. */}
      <ToyCylinder
        radius={0.09}
        height={0.11}
        position={[-0.16, counterTopHeightInMetres + 0.065, -0.12]}
        color={toyPalette.partyRed}
        roughness={0.35}
        castShadow
      />
      <ToyCylinder
        radius={0.093}
        height={0.012}
        position={[-0.16, counterTopHeightInMetres + 0.124, -0.12]}
        color={toyPalette.darkSteel}
      />
      <ToyBall radius={0.015} isTiny position={[-0.16, counterTopHeightInMetres + 0.135, -0.12]} color={toyPalette.white} />
    </group>
  );
}

/** A retro pastel fridge-freezer with chunky handles and Cyrus's "artwork" on the door. */
export function FridgeStationModel() {
  const { widthAlongX, depthAlongZ } = fridgeStationDefinition.footprint;
  const fridgeHeight = fridgeStationDefinition.heightInMetres;
  const frontFaceZ = depthAlongZ / 2;
  const freezerSplitHeight = fridgeHeight * 0.68;
  const fridgeColor = "#a8d8ea";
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
      {/* Handles near the split: the bottom of the freezer door and the top of the fridge door. */}
      {[
        { handleCentreY: freezerSplitHeight + 0.15, handleLength: 0.2 },
        { handleCentreY: freezerSplitHeight - 0.3, handleLength: 0.4 },
      ].map(({ handleCentreY, handleLength }) => (
        <ToyBlock
          key={handleCentreY}
          size={[0.035, handleLength, 0.035]}
          cornerRadius={0.015}
          position={[widthAlongX / 2 - 0.08, handleCentreY, frontFaceZ + 0.02]}
          color={toyPalette.white}
        />
      ))}
      {/* A crayon drawing and a few magnets. */}
      <ToyBlock
        size={[0.2, 0.15, 0.004]}
        position={[-0.08, freezerSplitHeight - 0.25, frontFaceZ + 0.002]}
        rotation={[0, 0, 0.08]}
        color={toyPalette.white}
      />
      <ToyBlock
        size={[0.12, 0.015, 0.003]}
        position={[-0.08, freezerSplitHeight - 0.24, frontFaceZ + 0.005]}
        rotation={[0, 0, 0.5]}
        color={toyPalette.partyRed}
      />
      <ToyBlock
        size={[0.1, 0.015, 0.003]}
        position={[-0.1, freezerSplitHeight - 0.27, frontFaceZ + 0.005]}
        rotation={[0, 0, -0.4]}
        color={toyPalette.partyBlue}
      />
      {[toyPalette.partyYellow, toyPalette.partyPink, toyPalette.partyGreen].map((magnetColor, magnetOrder) => (
        <ToyCylinder
          key={magnetColor}
          radius={0.022}
          height={0.012}
          isTiny
          position={[-0.18 + magnetOrder * 0.1, freezerSplitHeight + 0.15 + (magnetOrder % 2) * 0.06, frontFaceZ + 0.006]}
          rotation={[Math.PI / 2, 0, 0]}
          color={magnetColor}
        />
      ))}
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
        color="#5fa36b"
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
        color="#5fa36b"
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
