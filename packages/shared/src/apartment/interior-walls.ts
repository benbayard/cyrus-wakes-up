import type { FloorPosition } from "./index.ts";
import {
  type DoorObjectDefinition,
  type FloorFootprint,
  interactiveObjectDefinitions,
  interiorWallThicknessInMetres,
} from "./interactive-objects.ts";

/**
 * The walls between rooms. They're solid: nobody walks through them, so the only ways
 * between rooms are the doorways (each filled by a door, see interactive-objects.ts) and
 * the open-plan gap between the living room and kitchen.
 *
 * Each wall line is written once, end to end; the doorways are cut out of it automatically
 * from the door list, so moving a door is a one-line change there and the walls follow.
 */

interface InteriorWallLine {
  /** "x": the wall runs east–west at z = fixedCoordinate. "z": it runs north–south at x = fixedCoordinate. */
  readonly runsAlongAxis: "x" | "z";
  readonly fixedCoordinate: number;
  readonly from: number;
  readonly to: number;
  /** Openings with no door at all (the open-plan kitchen). */
  readonly openGaps: readonly { readonly from: number; readonly to: number }[];
}

const interiorWallLines: readonly InteriorWallLine[] = [
  // Living room & kitchen | nursery & bathroom.
  { runsAlongAxis: "x", fixedCoordinate: 5, from: 0, to: 12, openGaps: [] },
  // Living room | kitchen: open plan, just a short stub at each end.
  { runsAlongAxis: "z", fixedCoordinate: 6, from: 0, to: 5, openGaps: [{ from: 0.9, to: 4.1 }] },
  // Nursery | bathroom.
  { runsAlongAxis: "z", fixedCoordinate: 7, from: 5, to: 9, openGaps: [] },
];

/** One straight piece of interior wall, between doorways. Used for collisions here and drawn by the 3D client. */
export interface InteriorWallSegment {
  readonly runsAlongAxis: "x" | "z";
  readonly fixedCoordinate: number;
  readonly from: number;
  readonly to: number;
}

export const doorDefinitions: readonly DoorObjectDefinition[] = interactiveObjectDefinitions.filter(
  (objectDefinition): objectDefinition is DoorObjectDefinition => objectDefinition.objectKind === "door",
);

/** Where a door's doorway sits along its wall line, if the door is in that wall. */
function getDoorwaySpanOnWallLine(door: DoorObjectDefinition, wallLine: InteriorWallLine): { from: number; to: number } | null {
  const { centre, widthAlongX, depthAlongZ } = door.footprint;
  if (wallLine.runsAlongAxis === "x" && Math.abs(centre.z - wallLine.fixedCoordinate) < 1e-6) {
    return { from: centre.x - widthAlongX / 2, to: centre.x + widthAlongX / 2 };
  }
  if (wallLine.runsAlongAxis === "z" && Math.abs(centre.x - wallLine.fixedCoordinate) < 1e-6) {
    return { from: centre.z - depthAlongZ / 2, to: centre.z + depthAlongZ / 2 };
  }
  return null;
}

/** Every wall line with its doorways and open gaps cut out. */
export const interiorWallSegments: readonly InteriorWallSegment[] = interiorWallLines.flatMap((wallLine) => {
  const openings = [
    ...wallLine.openGaps,
    ...doorDefinitions.flatMap((door) => {
      const doorwaySpan = getDoorwaySpanOnWallLine(door, wallLine);
      return doorwaySpan ? [doorwaySpan] : [];
    }),
  ].sort((firstOpening, secondOpening) => firstOpening.from - secondOpening.from);

  const segments: InteriorWallSegment[] = [];
  let segmentStart = wallLine.from;
  for (const opening of openings) {
    if (opening.from > segmentStart) {
      segments.push({ ...wallLine, from: segmentStart, to: opening.from });
    }
    segmentStart = Math.max(segmentStart, opening.to);
  }
  if (segmentStart < wallLine.to) {
    segments.push({ ...wallLine, from: segmentStart, to: wallLine.to });
  }
  return segments.map(({ runsAlongAxis, fixedCoordinate, from, to }) => ({ runsAlongAxis, fixedCoordinate, from, to }));
});

function wallSegmentToFootprint(segment: InteriorWallSegment): FloorFootprint {
  const middle = (segment.from + segment.to) / 2;
  const length = segment.to - segment.from;
  return segment.runsAlongAxis === "x"
    ? {
        centre: { x: middle, z: segment.fixedCoordinate },
        widthAlongX: length,
        depthAlongZ: interiorWallThicknessInMetres,
      }
    : {
        centre: { x: segment.fixedCoordinate, z: middle },
        widthAlongX: interiorWallThicknessInMetres,
        depthAlongZ: length,
      };
}

export const interiorWallFootprints: readonly FloorFootprint[] = interiorWallSegments.map(wallSegmentToFootprint);

/**
 * Footprints you can't walk through: interior walls, doors that are shut, solid furniture,
 * stations, counters and climbables (unless you're the one standing on that climbable).
 *
 * Which doors are shut changes during the round, so callers pass them in (game-rules has
 * `getBlockingFootprintsInGameState` to work it out from a game state).
 */
export function getBlockingFootprints(options: {
  readonly exceptClimbableIdentifier: string | null;
  readonly closedDoorIdentifiers: ReadonlySet<string>;
}): FloorFootprint[] {
  const furnitureFootprints = interactiveObjectDefinitions.flatMap((objectDefinition): FloorFootprint[] => {
    switch (objectDefinition.objectKind) {
      case "solidFurniture":
      case "station":
        return [objectDefinition.footprint];
      case "climbable":
        return objectDefinition.objectIdentifier === options.exceptClimbableIdentifier ? [] : [objectDefinition.footprint];
      case "door":
        return options.closedDoorIdentifiers.has(objectDefinition.objectIdentifier) ? [objectDefinition.footprint] : [];
      case "openable":
      case "tippable":
        return [];
      default:
        return [];
    }
  });
  return [...interiorWallFootprints, ...furnitureFootprints];
}

/** The doors that are shut at the start of every round (before any game state exists). */
export const doorsClosedAtTheStartOfTheRound: ReadonlySet<string> = new Set(
  doorDefinitions.filter((door) => door.startsClosed).map((door) => door.objectIdentifier),
);

// ── Finding a way between rooms ─────────────────────────────────────────────

type RoomIdentifier = "livingRoom" | "kitchen" | "bathroom" | "nursery";

/**
 * Every way through a wall: through a door, or the open-plan gap. `stepThroughPoints` are
 * a spot just inside each room, lined up with the opening, so walking from one to the other
 * goes straight through without clipping the frame.
 */
interface WayBetweenRooms {
  readonly rooms: readonly [RoomIdentifier, RoomIdentifier];
  readonly doorIdentifier: string | null;
  readonly stepThroughPoints: Readonly<Partial<Record<RoomIdentifier, FloorPosition>>>;
}

/** How far into each room the step-through points sit, measured from the wall. */
const stepThroughDistanceFromWallInMetres = 0.45;

function describeWayThroughDoor(door: DoorObjectDefinition, rooms: readonly [RoomIdentifier, RoomIdentifier]): WayBetweenRooms {
  const { centre } = door.footprint;
  const wallRunsAlongX = door.footprint.widthAlongX > door.footprint.depthAlongZ;
  const [roomOnLowSide, roomOnHighSide] = rooms;
  return {
    rooms,
    doorIdentifier: door.objectIdentifier,
    stepThroughPoints: wallRunsAlongX
      ? {
          [roomOnLowSide]: { x: centre.x, z: centre.z - stepThroughDistanceFromWallInMetres },
          [roomOnHighSide]: { x: centre.x, z: centre.z + stepThroughDistanceFromWallInMetres },
        }
      : {
          [roomOnLowSide]: { x: centre.x - stepThroughDistanceFromWallInMetres, z: centre.z },
          [roomOnHighSide]: { x: centre.x + stepThroughDistanceFromWallInMetres, z: centre.z },
        },
  };
}

function requireDoor(doorIdentifier: string): DoorObjectDefinition {
  const door = doorDefinitions.find((candidate) => candidate.objectIdentifier === doorIdentifier);
  if (!door) {
    throw new Error(`No door called "${doorIdentifier}" in the interactive object list`);
  }
  return door;
}

/** Rooms on the low side (north or west) of each wall first. */
const waysBetweenRooms: readonly WayBetweenRooms[] = [
  describeWayThroughDoor(requireDoor("nurseryDoor"), ["livingRoom", "nursery"]),
  describeWayThroughDoor(requireDoor("bathroomDoor"), ["kitchen", "bathroom"]),
  describeWayThroughDoor(requireDoor("nurseryBathroomDoor"), ["nursery", "bathroom"]),
  {
    rooms: ["livingRoom", "kitchen"],
    doorIdentifier: null,
    stepThroughPoints: { livingRoom: { x: 5.4, z: 2.5 }, kitchen: { x: 6.6, z: 2.5 } },
  },
];

/** Which room a floor position is in. */
export function findRoomAtPosition(position: FloorPosition): RoomIdentifier {
  if (position.z < 5) {
    return position.x < 6 ? "livingRoom" : "kitchen";
  }
  return position.x < 7 ? "nursery" : "bathroom";
}

/** One leg of a walk between rooms: head for `position`, passing through `doorIdentifier` (if any) to get there. */
export interface WalkingRouteWaypoint {
  readonly position: FloorPosition;
  /** The door this leg walks through, so a walker can open it first if it's shut. */
  readonly throughDoorIdentifier: string | null;
}

/**
 * A walking route from one spot to another that goes through doorways instead of walls:
 * the fewest rooms crossed, then the destination itself. Used by the end-to-end test bots
 * (and handy for anything else that needs to find its way around the apartment).
 */
export function planWalkingRoute(from: FloorPosition, to: FloorPosition): WalkingRouteWaypoint[] {
  const startRoom = findRoomAtPosition(from);
  const destinationRoom = findRoomAtPosition(to);
  // Breadth-first search over rooms: few enough that this is instant.
  const howWeReachedEachRoom = new Map<RoomIdentifier, { previousRoom: RoomIdentifier; way: WayBetweenRooms } | null>([
    [startRoom, null],
  ]);
  const roomsToVisit: RoomIdentifier[] = [startRoom];
  while (roomsToVisit.length > 0 && !howWeReachedEachRoom.has(destinationRoom)) {
    const currentRoom = roomsToVisit.shift()!;
    for (const way of waysBetweenRooms) {
      if (!way.rooms.includes(currentRoom)) {
        continue;
      }
      const neighbouringRoom = way.rooms[0] === currentRoom ? way.rooms[1] : way.rooms[0];
      if (!howWeReachedEachRoom.has(neighbouringRoom)) {
        howWeReachedEachRoom.set(neighbouringRoom, { previousRoom: currentRoom, way });
        roomsToVisit.push(neighbouringRoom);
      }
    }
  }

  const waypointsBackwards: WalkingRouteWaypoint[] = [{ position: to, throughDoorIdentifier: null }];
  let roomOnTheWay = destinationRoom;
  for (let stepIndex = 0; stepIndex < 10; stepIndex += 1) {
    const howWeGotHere = howWeReachedEachRoom.get(roomOnTheWay);
    if (!howWeGotHere) {
      break;
    }
    const { previousRoom, way } = howWeGotHere;
    // Line up on this side of the opening, then step through to the far side.
    waypointsBackwards.push({ position: way.stepThroughPoints[roomOnTheWay]!, throughDoorIdentifier: way.doorIdentifier });
    waypointsBackwards.push({ position: way.stepThroughPoints[previousRoom]!, throughDoorIdentifier: null });
    roomOnTheWay = previousRoom;
  }
  return waypointsBackwards.reverse();
}
