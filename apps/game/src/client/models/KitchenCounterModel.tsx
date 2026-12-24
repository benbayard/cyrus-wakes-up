import { interactiveObjectDefinitions } from "@cyrus/shared/apartment";
import { brass, CabinetPanel, kitchenPaint, porcelain } from "./FixtureDetails.tsx";
import {
  requireOpenableDefinition,
  requireSolidFurnitureDefinition,
  requireStationDefinition,
  requireTippableDefinition,
} from "./model-palette-and-definitions.ts";
import {
  buildMergedColouredGeometry,
  type ColouredPieceDescription,
  MergedColouredMesh,
  ToyBall,
  ToyBlock,
  ToyCylinder,
} from "./toy-primitives.tsx";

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

const carcassColor = "#275551";
export const kitchenWorktopColor = "#e3b480";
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

/**
 * Plain base cabinets (toe kick, carcass and doors) from `leftEdgeX` to `rightEdgeX`,
 * for a counter `depthInMetres` deep whose front is at +depth/2. No worktop.
 */
export function CounterBaseCabinets(props: {
  readonly leftEdgeX: number;
  readonly rightEdgeX: number;
  readonly depthInMetres: number;
  readonly underSink?: boolean;
}) {
  const { leftEdgeX, rightEdgeX, depthInMetres } = props;
  const runWidth = rightEdgeX - leftEdgeX;
  const carcassHeight = carcassTopHeightInMetres - toeKickHeightInMetres - (props.underSink ? 0.11 : 0);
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
        size={[runWidth, carcassHeight, carcassDepth]}
        position={[(leftEdgeX + rightEdgeX) / 2, toeKickHeightInMetres + carcassHeight / 2, -carcassFrontInsetInMetres / 2]}
        color={carcassColor}
        castShadow
        receiveShadow
      />
      {props.underSink && (
        <ToyBlock
          size={[runWidth, 0.11, 0.06]}
          position={[(leftEdgeX + rightEdgeX) / 2, carcassTopHeightInMetres - 0.055, carcassFrontZ - 0.03]}
          color={carcassColor}
        />
      )}
      {runWidth >= 0.12 &&
        Array.from({ length: doorCount }, (_unused, doorIndex) => leftEdgeX + doorIndex * doorWidth).map(
          (doorLeftEdgeX, doorIndexFromLeft) => (
            <CabinetPanel
              key={doorLeftEdgeX}
              width={doorWidth - 0.009}
              height={doorTopHeightInMetres - doorBottomHeightInMetres}
              position={[
                doorLeftEdgeX + doorWidth / 2,
                (doorTopHeightInMetres + doorBottomHeightInMetres) / 2,
                carcassFrontZ + doorThicknessInMetres,
              ]}
              handle={doorCount > 1 && doorIndexFromLeft % 2 === 0 ? "right" : "left"}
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

// Staggered subway tiles, cut around the kitchen window and the refrigerator.
const sinkX = toCounterLocalX(requireStationDefinition("kitchenSink").footprint.centre.x);
const stoveX = toCounterLocalX(requireStationDefinition("kitchenStove").footprint.centre.x);
const fridge = requireStationDefinition("kitchenFridge").footprint;
const leftOfTiles = toCounterLocalX(fridge.centre.x + fridge.widthAlongX / 2);
const backsplash = (() => {
  const pieces: ColouredPieceDescription[] = [];
  const glazes = ["#ebe6d8", "#fffdf3", "#f4f4eb", "#f9f7e8"];
  const tileWidth = 0.24;
  const tileHeight = 0.1;
  for (let row = 0; row < 6; row++) {
    const start = leftOfTiles - ((row % 2) * tileWidth) / 2;
    for (let col = 0; start + tileWidth * col < counterRightEdgeX; col++) {
      const x = start + tileWidth * col;
      const span = { fromX: Math.max(x, leftOfTiles), toX: Math.min(x + tileWidth, counterRightEdgeX) };
      const slices = row < 2 ? [span] : subtractIntervals(span, [{ fromX: sinkX - 0.8, toX: sinkX + 0.8 }]);
      for (const { fromX, toX } of slices) {
        if (toX - fromX < 0.008) continue;
        pieces.push({
          shape: "floorQuad",
          rotation: [Math.PI / 2, 0, 0],
          size: [toX - fromX - 0.005, 0, tileHeight - 0.005],
          centre: [(fromX + toX) / 2, counterTopHeightInMetres + (row + 0.5) * tileHeight, -counterDepthInMetres / 2 + 0.013],
          color: glazes[(row * 3 + col * 5 + Math.floor(col / 3)) % glazes.length] ?? porcelain,
        });
      }
    }
  }
  return buildMergedColouredGeometry(pieces);
})();

const upperPaint = { frame: "#fff3d9", inset: "#ebdaba" };

function WallCupboard({ left, right }: { readonly left: number; readonly right: number }) {
  const width = right - left;
  return (
    <group position={[(left + right) / 2, 1.87, 0]}>
      <ToyBlock size={[width, 0.76, 0.293]} position={[0, 0, 0.147]} color="#998166" castShadow />
      {[-1, 1].map((side) => (
        <CabinetPanel
          key={side}
          width={width / 2 - 0.009}
          height={0.75}
          position={[(side * width) / 4, 0, 0.318]}
          handle={side < 0 ? "lowerRight" : "lowerLeft"}
          paint={upperPaint}
        />
      ))}
      <ToyBlock size={[width + 0.028, 0.049, 0.342]} position={[0, 0.4, 0.171]} color={upperPaint.frame} />
      <ToyBlock size={[width + 0.012, 0.025, 0.327]} position={[0, -0.39, 0.164]} color={upperPaint.inset} />
    </group>
  );
}

/** The two open shelves leave a break between the sink window and the cooker. */
function KitchenShelves() {
  return (
    <group position={[sinkX + 1.305, 1.445, 0.144]}>
      {[0, 0.423].map((y) => (
        <group key={y} position={[0, y, 0]}>
          <ToyBlock size={[0.79, 0.043, 0.285]} position={[0, -0.022, 0]} color={kitchenWorktopColor} castShadow />
          {[-0.31, 0.31].map((x) => (
            <ToyBlock key={x} size={[0.035, 0.12, 0.087]} position={[x, -0.101, -0.09]} color="#af7748" />
          ))}
        </group>
      ))}
      {["#e7805b", "#7eafb8", "#d9a145"].map((color, index) => {
        const height = 0.23 - index * 0.04;
        return (
          <group key={color} position={[-0.28 + index * 0.166, 0.423, 0.012]}>
            <ToyCylinder radius={0.07} height={height} position={[0, height / 2, 0]} color={color} />
            <ToyCylinder radius={0.069} height={0.031} position={[0, height + 0.015, 0]} color="#aa7144" />
            <ToyBlock size={[0.072, 0.032, 0.005]} position={[0, height / 2, 0.07]} color={porcelain} />
          </group>
        );
      })}
      {["#44807a", "#cd6343", "#f3c758", "#3f5d6e"].map((color, index) => (
        <group key={color} position={[0.14 + index * 0.052, 0.423, 0]}>
          <ToyBlock size={[0.05, 0.23 + index * 0.02, 0.198]} position={[0, 0.115 + index * 0.01, 0]} color={color} />
          <ToyBlock size={[0.038, 0.016, 0.004]} position={[0, 0.052, 0.1]} color={porcelain} />
        </group>
      ))}
      {["#518790", porcelain, "#f6bb64"].map((color, index) => (
        <group key={color} position={[-0.21, 0.053 * index, 0.018]}>
          <ToyCylinder radius={0.074} topRadius={0.124} height={0.091} position={[0, 0.046, 0]} color={color} />
          <ToyCylinder radius={0.116} height={0.003} position={[0, 0.092, 0]} color="#cba38b" />
        </group>
      ))}
      {[0.048, 0.205].map((x, index) => (
        <group key={x} position={[x, 0, 0.025]}>
          <ToyCylinder
            radius={0.057}
            topRadius={0.065}
            height={0.141}
            position={[0, 0.071, 0]}
            color={index === 0 ? "#dc775c" : porcelain}
          />
          <ToyCylinder radius={0.056} height={0.004} position={[0, 0.142, 0]} color="#b99d82" />
          <ToyBall
            radius={0.038}
            position={[0.063, 0.076, 0]}
            stretch={[1, 1.3, 0.52]}
            color={index === 0 ? "#dc775c" : porcelain}
            isTiny
          />
        </group>
      ))}
    </group>
  );
}

function KitchenWall() {
  return (
    <group position={[0, 0, -counterDepthInMetres / 2]}>
      <WallCupboard left={leftOfTiles + 0.03} right={sinkX - 0.85} />
      <WallCupboard left={sinkX + 1.74} right={stoveX - 0.435} />
      <KitchenShelves />
      {/* Enamel canopy, brass lip and chimney above the range. */}
      <group position={[stoveX, 1.596, 0]}>
        <ToyBlock size={[0.334, 0.55, 0.24]} position={[0, 0.51, 0.12]} color="#407472" castShadow />
        <group position={[0, 0.163, 0.222]} scale={[1, 1, 0.56]}>
          <ToyCylinder
            rotation={[0, Math.PI / 4, 0]}
            radius={0.538}
            topRadius={0.239}
            radialSegments={4}
            height={0.235}
            color="#3d7676"
          />
        </group>
        <ToyBlock size={[0.786, 0.086, 0.45]} position={[0, 0.036, 0.225]} color="#305d60" castShadow />
        <ToyBlock size={[0.79, 0.021, 0.454]} position={[0, 0, 0.227]} {...brass} />
      </group>
      <group position={[sinkX - 0.612, counterTopHeightInMetres, 0.302]}>
        <ToyCylinder radius={0.069} topRadius={0.094} height={0.153} position={[0, 0.077, 0]} color="#c66a43" castShadow />
        <ToyCylinder radius={0.1} height={0.036} position={[0, 0.144, 0]} color="#ea8c5e" />
        <ToyCylinder radius={0.088} height={0.003} position={[0, 0.162, 0]} color="#684539" />
        {Array.from({ length: 9 }, (_, i) => i * 2.4).map((yaw, i) => (
          <group key={yaw} rotation={[0, yaw, 0]}>
            <ToyBall
              radius={0.05}
              stretch={[1, 2.4, 0.43]}
              position={[0, 0.225 + i * 0.008, 0.058]}
              rotation={[0.52 + (i % 3) * 0.28, 0, 0]}
              color={["#426738", "#789d49", "#9dbd56"][i % 3] ?? "#426738"}
              isTiny
            />
          </group>
        ))}
      </group>
    </group>
  );
}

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
            <CabinetPanel
              width={unitWidth - 0.01}
              height={drawerTopHeight - 0.16 - doorBottomHeightInMetres}
              position={[
                unitCentreX,
                (doorBottomHeightInMetres + drawerTopHeight - 0.16) / 2,
                carcassFrontZ + doorThicknessInMetres,
              ]}
              handle="top"
            />
            <ToyBlock
              size={[unitWidth - 0.01, doorTopHeightInMetres - drawerTopHeight, doorThicknessInMetres]}
              position={[
                unitCentreX,
                (doorTopHeightInMetres + drawerTopHeight) / 2 + 0.005,
                carcassFrontZ + doorThicknessInMetres / 2,
              ]}
              color={kitchenPaint.frame}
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
              size={[unitWidth, toeKickHeightInMetres, carcassDepth - 0.06]}
              position={[unitCentreX, toeKickHeightInMetres / 2, carcassCentreZ - 0.03]}
              color="#4b5a57"
            />
            <ToyBlock
              size={[unitWidth, 0.03, carcassDepth]}
              position={[unitCentreX, toeKickHeightInMetres + 0.015, carcassCentreZ]}
              color={carcassColor}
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
            <CabinetPanel
              width={unitWidth - 0.01}
              height={doorTopHeightInMetres - sinkCupboardTopHeight - 0.02}
              position={[
                unitCentreX,
                (doorTopHeightInMetres + sinkCupboardTopHeight + 0.02) / 2,
                carcassFrontZ + doorThicknessInMetres,
              ]}
              handle="top"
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
      <MergedColouredMesh geometry={backsplash} receiveShadow />
      <KitchenWall />
    </group>
  );
}
