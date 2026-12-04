import { interactiveObjectDefinitions } from "@cyrus/shared/apartment";
import {
  requireOpenableDefinition,
  requireSolidFurnitureDefinition,
  requireTippableDefinition,
  toyPalette,
} from "./model-palette-and-definitions.ts";
import { buildMergedColouredGeometry, type ColouredPieceDescription, MergedColouredMesh, ToyBlock } from "./toy-primitives.tsx";

/**
 * The kitchen counter run along the north wall (solid furniture): 5.3 m × 0.7 m and
 * exactly 0.9 m to the top of the worktop (also the cereal box's resting height). Front
 * faces +z.
 *
 * The counter shares its length with other objects that have their own models:
 * - task stations standing in the run (dishwasher, sink, cutting board, stove, and the
 *   edge of the fridge). Wherever a station's footprint overlaps the counter, the counter
 *   draws nothing at all, so the station's own model shows. New stations added to the
 *   shared list along the counter are cut out automatically.
 * - the utensil drawer: its slot at the top of its cabinet is left open for the drawer.
 * - the cupboard under the sink cabinet doors: drawn hollow here (dark back wall and
 *   floor), so it looks like a real cupboard when the sink cabinet's doors swing open.
 *
 * `CounterBaseCabinets` and `CounterWorktop` are exported so station models (sink,
 * cutting board, dishwasher…) can match the counter exactly.
 */
const counterDefinition = requireSolidFurnitureDefinition("kitchenCounter");
const utensilDrawerDefinition = requireOpenableDefinition("kitchenUtensilDrawer");
const sinkCabinetDefinition = requireOpenableDefinition("kitchenSinkCabinet");
const cerealBoxDefinition = requireTippableDefinition("kitchenCerealBox");

const counterWidthInMetres = counterDefinition.footprint.widthAlongX;
const counterDepthInMetres = counterDefinition.footprint.depthAlongZ;
export const counterTopHeightInMetres = counterDefinition.heightInMetres;
if (cerealBoxDefinition.restingHeightInMetres !== counterTopHeightInMetres) {
  throw new Error("The cereal box should rest on the counter top; the counter model assumes they're the same height");
}

export const worktopThicknessInMetres = 0.04;
const toeKickHeightInMetres = 0.08;
const doorThicknessInMetres = 0.025;
/** The cabinet carcass stops 2 cm short of the footprint's front edge, where the door fronts sit. */
const carcassFrontInsetInMetres = 0.02;
const carcassTopHeightInMetres = counterTopHeightInMetres - worktopThicknessInMetres;
const doorBottomHeightInMetres = toeKickHeightInMetres + 0.02;
const doorTopHeightInMetres = carcassTopHeightInMetres - 0.02;
/** Doors wider than this are split into a pair, like real kitchen units. */
const widestSingleDoorInMetres = 0.65;

export const kitchenCabinetDoorColor = "#7cc6b6";
const carcassColor = "#e9f3ef";
export const kitchenWorktopColor = "#e2b07a";
const cupboardInsideColor = "#6b5d52";

const counterLeftEdgeX = -counterWidthInMetres / 2;
const counterRightEdgeX = counterWidthInMetres / 2;

/** Converts a world x position into the counter's local x. */
const toCounterLocalX = (worldX: number) => worldX - counterDefinition.footprint.centre.x;

interface IntervalAlongX {
  readonly fromX: number;
  readonly toX: number;
}

/** Removes the `holes` from `whole`, returning what's left as sorted intervals (ignores slivers under 2 cm). */
function subtractIntervals(whole: IntervalAlongX, holes: readonly IntervalAlongX[]): IntervalAlongX[] {
  let remaining: IntervalAlongX[] = [whole];
  for (const hole of holes) {
    remaining = remaining.flatMap((interval) => {
      if (hole.toX <= interval.fromX || hole.fromX >= interval.toX) {
        return [interval];
      }
      return [
        { fromX: interval.fromX, toX: Math.max(interval.fromX, hole.fromX) },
        { fromX: Math.min(interval.toX, hole.toX), toX: interval.toX },
      ].filter((piece) => piece.toX - piece.fromX > 0.02);
    });
  }
  return remaining.sort((first, second) => first.fromX - second.fromX);
}

/** Stretches of the counter taken over by station models (any station whose footprint overlaps the counter's). */
const stationIntervals: IntervalAlongX[] = interactiveObjectDefinitions.flatMap((objectDefinition) => {
  if (objectDefinition.objectKind !== "station") {
    return [];
  }
  const { centre, widthAlongX, depthAlongZ } = objectDefinition.footprint;
  const overlapsAlongZ =
    Math.abs(centre.z - counterDefinition.footprint.centre.z) < (depthAlongZ + counterDepthInMetres) / 2 - 0.05;
  const fromX = Math.max(counterLeftEdgeX, toCounterLocalX(centre.x - widthAlongX / 2));
  const toX = Math.min(counterRightEdgeX, toCounterLocalX(centre.x + widthAlongX / 2));
  return overlapsAlongZ && toX > fromX ? [{ fromX, toX }] : [];
});

const utensilDrawerInterval: IntervalAlongX = {
  fromX: toCounterLocalX(utensilDrawerDefinition.footprint.centre.x - utensilDrawerDefinition.footprint.widthAlongX / 2),
  toX: toCounterLocalX(utensilDrawerDefinition.footprint.centre.x + utensilDrawerDefinition.footprint.widthAlongX / 2),
};
const sinkCupboardInterval: IntervalAlongX = {
  fromX: toCounterLocalX(sinkCabinetDefinition.footprint.centre.x - sinkCabinetDefinition.footprint.widthAlongX / 2),
  toX: toCounterLocalX(sinkCabinetDefinition.footprint.centre.x + sinkCabinetDefinition.footprint.widthAlongX / 2),
};
const wholeCounterInterval: IntervalAlongX = { fromX: counterLeftEdgeX, toX: counterRightEdgeX };
const plainCabinetIntervals = subtractIntervals(wholeCounterInterval, [
  ...stationIntervals,
  utensilDrawerInterval,
  sinkCupboardInterval,
]);
const worktopIntervals = subtractIntervals(wholeCounterInterval, stationIntervals);
const drawerUnitIntervals = subtractIntervals(utensilDrawerInterval, stationIntervals);
const sinkCupboardIntervals = subtractIntervals(sinkCupboardInterval, stationIntervals);

/** One cabinet door with a bar handle near its opening edge (or along the top). */
export function CabinetDoor(props: {
  readonly leftEdgeX: number;
  readonly rightEdgeX: number;
  readonly bottomHeight: number;
  readonly topHeight: number;
  readonly frontFaceZ: number;
  readonly handleSide: "left" | "right" | "top";
  readonly color?: string;
}) {
  const doorWidth = props.rightEdgeX - props.leftEdgeX - 0.01;
  const doorHeight = props.topHeight - props.bottomHeight;
  const doorCentreX = (props.leftEdgeX + props.rightEdgeX) / 2;
  const handleX =
    props.handleSide === "left" ? props.leftEdgeX + 0.05 : props.handleSide === "right" ? props.rightEdgeX - 0.05 : doorCentreX;
  const handleY = props.handleSide === "top" ? props.topHeight - 0.05 : props.topHeight - 0.12;
  return (
    <group>
      <ToyBlock
        size={[doorWidth, doorHeight, doorThicknessInMetres]}
        cornerRadius={0.012}
        position={[doorCentreX, (props.bottomHeight + props.topHeight) / 2, props.frontFaceZ - doorThicknessInMetres / 2]}
        color={props.color ?? kitchenCabinetDoorColor}
      />
      <ToyBlock
        size={props.handleSide === "top" ? [0.14, 0.018, 0.018] : [0.018, 0.12, 0.018]}
        position={[handleX, handleY, props.frontFaceZ + 0.012]}
        color={toyPalette.steel}
        metalness={0.4}
        roughness={0.35}
      />
    </group>
  );
}

/**
 * Plain base cabinets (toe kick, carcass and doors) from `leftEdgeX` to `rightEdgeX`,
 * for a counter `depthInMetres` deep whose front is at +depth/2. No worktop.
 */
export function CounterBaseCabinets(props: {
  readonly leftEdgeX: number;
  readonly rightEdgeX: number;
  readonly depthInMetres: number;
}) {
  const { leftEdgeX, rightEdgeX, depthInMetres } = props;
  const runWidth = rightEdgeX - leftEdgeX;
  const carcassFrontZ = depthInMetres / 2 - carcassFrontInsetInMetres;
  const carcassDepth = depthInMetres - carcassFrontInsetInMetres;
  const doorCount = Math.max(1, Math.ceil(runWidth / widestSingleDoorInMetres));
  const doorWidth = runWidth / doorCount;
  return (
    <group>
      <ToyBlock
        size={[runWidth, toeKickHeightInMetres, carcassDepth - 0.06]}
        position={[(leftEdgeX + rightEdgeX) / 2, toeKickHeightInMetres / 2, -carcassFrontInsetInMetres / 2 - 0.03]}
        color="#4b5a57"
      />
      <ToyBlock
        size={[runWidth, carcassTopHeightInMetres - toeKickHeightInMetres, carcassDepth]}
        position={[
          (leftEdgeX + rightEdgeX) / 2,
          (carcassTopHeightInMetres + toeKickHeightInMetres) / 2,
          -carcassFrontInsetInMetres / 2,
        ]}
        color={carcassColor}
        castShadow
        receiveShadow
      />
      {Array.from({ length: doorCount }, (_unused, doorIndex) => leftEdgeX + doorIndex * doorWidth).map(
        (doorLeftEdgeX, doorIndexFromLeft) => (
          <CabinetDoor
            key={doorLeftEdgeX}
            leftEdgeX={doorLeftEdgeX}
            rightEdgeX={doorLeftEdgeX + doorWidth}
            bottomHeight={doorBottomHeightInMetres}
            topHeight={doorTopHeightInMetres}
            frontFaceZ={carcassFrontZ + doorThicknessInMetres}
            // Pairs open from the middle: handles on the inner edges.
            handleSide={doorCount > 1 && doorIndexFromLeft % 2 === 0 ? "right" : "left"}
          />
        ),
      )}
    </group>
  );
}

/** The wooden worktop over a stretch of counter, with a small front overhang. */
export function CounterWorktop(props: {
  readonly leftEdgeX: number;
  readonly rightEdgeX: number;
  readonly depthInMetres: number;
}) {
  return (
    <ToyBlock
      size={[props.rightEdgeX - props.leftEdgeX, worktopThicknessInMetres, props.depthInMetres + 0.02]}
      cornerRadius={0.008}
      position={[(props.leftEdgeX + props.rightEdgeX) / 2, counterTopHeightInMetres - worktopThicknessInMetres / 2, 0.01]}
      color={kitchenWorktopColor}
      castShadow
      receiveShadow
    />
  );
}

/** Splashback tiles on the wall along the whole counter, alternating white and pale mint. One merged mesh. */
const splashbackTileSizeInMetres = 0.15;
const splashbackGeometry = (() => {
  const tileColumnCount = Math.floor(counterWidthInMetres / splashbackTileSizeInMetres);
  const tilePieces: ColouredPieceDescription[] = [];
  for (let rowIndex = 0; rowIndex < 2; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex < tileColumnCount; columnIndex += 1) {
      tilePieces.push({
        shape: "box",
        size: [splashbackTileSizeInMetres - 0.008, splashbackTileSizeInMetres - 0.008, 0.012],
        centre: [
          counterLeftEdgeX + (columnIndex + 0.5) * splashbackTileSizeInMetres + 0.02,
          counterTopHeightInMetres + (rowIndex + 0.5) * splashbackTileSizeInMetres,
          -counterDepthInMetres / 2 + 0.006,
        ],
        color: (rowIndex + columnIndex) % 2 === 0 ? "#ffffff" : "#cdeee4",
      });
    }
  }
  return buildMergedColouredGeometry(tilePieces);
})();

export function KitchenCounterModel() {
  const carcassFrontZ = counterDepthInMetres / 2 - carcassFrontInsetInMetres;
  const carcassDepth = counterDepthInMetres - carcassFrontInsetInMetres;
  const carcassCentreZ = -carcassFrontInsetInMetres / 2;
  const sinkCupboardTopHeight = sinkCabinetDefinition.heightInMetres;
  const drawerTopHeight = utensilDrawerDefinition.heightInMetres;
  return (
    <group>
      {plainCabinetIntervals.map((interval) => (
        <CounterBaseCabinets
          key={interval.fromX}
          leftEdgeX={interval.fromX}
          rightEdgeX={interval.toX}
          depthInMetres={counterDepthInMetres}
        />
      ))}

      {/* Utensil drawer unit: a carcass, a door below the drawer, a strip above it. The drawer is its own model. */}
      {drawerUnitIntervals.map((interval) => {
        const unitWidth = interval.toX - interval.fromX;
        const unitCentreX = (interval.fromX + interval.toX) / 2;
        return (
          <group key={interval.fromX}>
            <ToyBlock
              size={[unitWidth, carcassTopHeightInMetres - toeKickHeightInMetres, carcassDepth]}
              position={[unitCentreX, (carcassTopHeightInMetres + toeKickHeightInMetres) / 2, carcassCentreZ]}
              color={carcassColor}
              castShadow
            />
            <ToyBlock
              size={[unitWidth, toeKickHeightInMetres, carcassDepth - 0.06]}
              position={[unitCentreX, toeKickHeightInMetres / 2, carcassCentreZ - 0.03]}
              color="#4b5a57"
            />
            <CabinetDoor
              leftEdgeX={interval.fromX}
              rightEdgeX={interval.toX}
              bottomHeight={doorBottomHeightInMetres}
              topHeight={drawerTopHeight - 0.16}
              frontFaceZ={carcassFrontZ + doorThicknessInMetres}
              handleSide="top"
            />
            <ToyBlock
              size={[unitWidth - 0.01, doorTopHeightInMetres - drawerTopHeight, doorThicknessInMetres]}
              position={[
                unitCentreX,
                (doorTopHeightInMetres + drawerTopHeight) / 2 + 0.005,
                carcassFrontZ + doorThicknessInMetres / 2,
              ]}
              color={kitchenCabinetDoorColor}
            />
          </group>
        );
      })}

      {/* Hollow cupboard behind the sink cabinet's doors: floor, dark back wall, and the solid band above. */}
      {sinkCupboardIntervals.map((interval) => {
        const unitWidth = interval.toX - interval.fromX;
        const unitCentreX = (interval.fromX + interval.toX) / 2;
        return (
          <group key={interval.fromX}>
            <ToyBlock
              size={[unitWidth, toeKickHeightInMetres + 0.03, carcassDepth]}
              position={[unitCentreX, (toeKickHeightInMetres + 0.03) / 2, carcassCentreZ]}
              color={cupboardInsideColor}
            />
            <ToyBlock
              size={[unitWidth, sinkCupboardTopHeight - toeKickHeightInMetres, 0.02]}
              position={[unitCentreX, (sinkCupboardTopHeight + toeKickHeightInMetres) / 2, -counterDepthInMetres / 2 + 0.1]}
              color={cupboardInsideColor}
            />
            {[interval.fromX + 0.01, interval.toX - 0.01].map((sideWallX) => (
              <ToyBlock
                key={sideWallX}
                size={[0.02, sinkCupboardTopHeight - toeKickHeightInMetres, carcassDepth]}
                position={[sideWallX, (sinkCupboardTopHeight + toeKickHeightInMetres) / 2, carcassCentreZ]}
                color={carcassColor}
              />
            ))}
            <ToyBlock
              size={[unitWidth, carcassTopHeightInMetres - sinkCupboardTopHeight, carcassDepth]}
              position={[unitCentreX, (carcassTopHeightInMetres + sinkCupboardTopHeight) / 2, carcassCentreZ]}
              color={carcassColor}
            />
            <CabinetDoor
              leftEdgeX={interval.fromX}
              rightEdgeX={interval.toX}
              bottomHeight={sinkCupboardTopHeight + 0.02}
              topHeight={doorTopHeightInMetres}
              frontFaceZ={carcassFrontZ + doorThicknessInMetres}
              handleSide="top"
            />
          </group>
        );
      })}

      {worktopIntervals.map((interval) => (
        <CounterWorktop
          key={interval.fromX}
          leftEdgeX={interval.fromX}
          rightEdgeX={interval.toX}
          depthInMetres={counterDepthInMetres}
        />
      ))}
      <MergedColouredMesh geometry={splashbackGeometry} receiveShadow />
    </group>
  );
}
