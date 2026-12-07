import { describe, expect, it } from "vitest";
import { createInitialGameState } from "../game-rules/game-state.ts";
import { gameTuning } from "../game-rules/tuning.ts";
import {
  apartmentOuterBounds,
  distanceFromPositionToFootprint,
  doorDefinitions,
  findRoomAtPosition,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  getLooseItemDefinition,
  interactiveObjectDefinitions,
  interiorWallFootprints,
  isGoodOpenFloorForStartingClutter,
  isPositionInsideFootprint,
  looseItemHomeDefinitions,
  planWalkingRoute,
  roleStartingPositions,
} from "./index.ts";

/**
 * Catches layout mistakes when furniture gets moved around: a starting spot inside the
 * couch, clutter nobody can reach, or a sock under the bookshelf.
 */
// Every door open: these checks are about the furniture and walls, not about which doors happen to be shut.
const blockingFootprints = getBlockingFootprints({ exceptClimbableIdentifier: null, closedDoorIdentifiers: new Set() });
const avatarRadiusInMetres = 0.25;

function isStandingRoom(position: { x: number; z: number }): boolean {
  const { minimumCorner, maximumCorner } = apartmentOuterBounds;
  const isInsideWalls =
    position.x >= minimumCorner.x + avatarRadiusInMetres &&
    position.x <= maximumCorner.x - avatarRadiusInMetres &&
    position.z >= minimumCorner.z + avatarRadiusInMetres &&
    position.z <= maximumCorner.z - avatarRadiusInMetres;
  return (
    isInsideWalls &&
    blockingFootprints.every((footprint) => !isPositionInsideFootprint(position, footprint, avatarRadiusInMetres))
  );
}

/** True if a straight reach from `from` to `to` doesn't go through an interior wall. */
function isReachClearOfWalls(from: { x: number; z: number }, to: { x: number; z: number }): boolean {
  for (let fraction = 0; fraction <= 1; fraction += 0.02) {
    const pointAlongTheReach = { x: from.x + (to.x - from.x) * fraction, z: from.z + (to.z - from.z) * fraction };
    if (interiorWallFootprints.some((wallFootprint) => isPositionInsideFootprint(pointAlongTheReach, wallFootprint))) {
      return false;
    }
  }
  return true;
}

/** True if some free floor spot within reach exists, on the same side of the walls (checked on a 10 cm grid around the target). */
function canSomeoneStandWithinReachOf(target: { x: number; z: number }): boolean {
  const reach = gameTuning.interactionReachInMetres;
  for (let offsetAlongX = -reach; offsetAlongX <= reach; offsetAlongX += 0.1) {
    for (let offsetAlongZ = -reach; offsetAlongZ <= reach; offsetAlongZ += 0.1) {
      const candidatePosition = { x: target.x + offsetAlongX, z: target.z + offsetAlongZ };
      if (
        Math.hypot(offsetAlongX, offsetAlongZ) <= reach &&
        isStandingRoom(candidatePosition) &&
        isReachClearOfWalls(candidatePosition, target)
      ) {
        return true;
      }
    }
  }
  return false;
}

function nearestEdgePoint(
  position: { x: number; z: number },
  footprint: { centre: { x: number; z: number }; widthAlongX: number; depthAlongZ: number },
) {
  return {
    x: Math.min(
      footprint.centre.x + footprint.widthAlongX / 2,
      Math.max(footprint.centre.x - footprint.widthAlongX / 2, position.x),
    ),
    z: Math.min(
      footprint.centre.z + footprint.depthAlongZ / 2,
      Math.max(footprint.centre.z - footprint.depthAlongZ / 2, position.z),
    ),
  };
}

function objectKindIsDoor(footprint: { centre: { x: number; z: number } }): boolean {
  return doorDefinitions.some((door) => door.footprint.centre === footprint.centre);
}

describe("apartment layout", () => {
  it("both players start on open floor", () => {
    expect(isStandingRoom(roleStartingPositions.parent)).toBe(true);
    expect(isStandingRoom(roleStartingPositions.cyrus)).toBe(true);
  });

  it("scatters the starting clutter onto open floor, far from where each item belongs, in every round", () => {
    for (let randomSeed = 0; randomSeed < 300; randomSeed += 1) {
      const gameState = createInitialGameState({ randomSeed });
      const startingSpots = gameState.looseItems.flatMap((looseItem) =>
        looseItem.whereabouts.kind === "onFloor" ? [{ ...looseItem, position: looseItem.whereabouts.position }] : [],
      );
      for (const { looseItemIdentifier, position } of startingSpots) {
        expect(isStandingRoom(position), `${looseItemIdentifier} with seed ${randomSeed}`).toBe(true);
        expect(isGoodOpenFloorForStartingClutter(position)).toBe(true);
        const homeObject = getInteractiveObjectDefinition(getLooseItemDefinition(looseItemIdentifier)!.homeIdentifier);
        if (homeObject && "footprint" in homeObject) {
          expect(distanceFromPositionToFootprint(position, homeObject.footprint)).toBeGreaterThanOrEqual(3.5);
        }
      }
    }
  });

  it("spreads the starting clutter around the whole apartment, not one room", () => {
    const roomsWithClutter = new Set<string>();
    for (let randomSeed = 0; randomSeed < 50; randomSeed += 1) {
      for (const looseItem of createInitialGameState({ randomSeed }).looseItems) {
        if (looseItem.whereabouts.kind === "onFloor") {
          roomsWithClutter.add(findRoomAtPosition(looseItem.whereabouts.position));
        }
      }
    }
    expect([...roomsWithClutter].sort()).toEqual(["bathroom", "kitchen", "livingRoom", "nursery"]);
  });

  it("puts the same clutter in the same places for the same seed, and somewhere else for another seed", () => {
    const floorSpots = (randomSeed: number) =>
      createInitialGameState({ randomSeed }).looseItems.map((looseItem) => JSON.stringify(looseItem.whereabouts));
    expect(floorSpots(7)).toEqual(floorSpots(7));
    expect(floorSpots(7)).not.toEqual(floorSpots(8));
  });

  it("cuts every doorway out of the walls, so an open door really is a way through", () => {
    for (const door of doorDefinitions) {
      expect(
        interiorWallFootprints.some((wallFootprint) => isPositionInsideFootprint(door.footprint.centre, wallFootprint)),
        door.objectIdentifier,
      ).toBe(false);
      // Room on both sides of the doorway to stand in and walk through.
      const wallRunsAlongX = door.footprint.widthAlongX > door.footprint.depthAlongZ;
      const oneSide = wallRunsAlongX
        ? { x: door.footprint.centre.x, z: door.footprint.centre.z - 0.45 }
        : { x: door.footprint.centre.x - 0.45, z: door.footprint.centre.z };
      const otherSide = wallRunsAlongX
        ? { x: door.footprint.centre.x, z: door.footprint.centre.z + 0.45 }
        : { x: door.footprint.centre.x + 0.45, z: door.footprint.centre.z };
      expect(isStandingRoom(oneSide), `${door.objectIdentifier} near side`).toBe(true);
      expect(isStandingRoom(otherSide), `${door.objectIdentifier} far side`).toBe(true);
    }
  });

  it("a shut door blocks the doorway", () => {
    const nurseryDoor = doorDefinitions.find((door) => door.objectIdentifier === "nurseryDoor")!;
    const withNurseryDoorShut = getBlockingFootprints({
      exceptClimbableIdentifier: null,
      closedDoorIdentifiers: new Set(["nurseryDoor"]),
    });
    expect(withNurseryDoorShut.some((footprint) => isPositionInsideFootprint(nurseryDoor.footprint.centre, footprint))).toBe(
      true,
    );
  });

  it("finds a walking route between every pair of rooms, through doorways rather than walls", () => {
    const spotInEachRoom = {
      livingRoom: roleStartingPositions.parent,
      kitchen: { x: 9, z: 2.5 },
      nursery: roleStartingPositions.cyrus,
      bathroom: { x: 10, z: 7.5 },
    };
    for (const [fromRoom, from] of Object.entries(spotInEachRoom)) {
      for (const [toRoom, to] of Object.entries(spotInEachRoom)) {
        const route = planWalkingRoute(from, to);
        expect(route.at(-1)?.position, `${fromRoom} → ${toRoom}`).toEqual(to);
        // Each leg is a straight walk that never crosses a wall.
        let legStart = from;
        for (const waypoint of route) {
          for (let fraction = 0; fraction <= 1; fraction += 0.02) {
            const pointOnLeg = {
              x: legStart.x + (waypoint.position.x - legStart.x) * fraction,
              z: legStart.z + (waypoint.position.z - legStart.z) * fraction,
            };
            expect(
              interiorWallFootprints.some((wallFootprint) => isPositionInsideFootprint(pointOnLeg, wallFootprint)),
              `${fromRoom} → ${toRoom} crosses a wall at ${JSON.stringify(pointOnLeg)}`,
            ).toBe(false);
          }
          legStart = waypoint.position;
        }
      }
    }
  });

  it.each(
    interactiveObjectDefinitions.flatMap((objectDefinition) =>
      objectDefinition.objectKind === "tippable" ? [[objectDefinition.objectIdentifier, objectDefinition.position] as const] : [],
    ),
  )("%s can be reached from open floor", (_objectIdentifier, position) => {
    expect(canSomeoneStandWithinReachOf(position)).toBe(true);
  });

  it.each(looseItemHomeDefinitions.map((homeDefinition) => [homeDefinition.homeIdentifier] as const))(
    "loose item home %s is a real object you can walk up to",
    (homeIdentifier) => {
      const homeObject = getInteractiveObjectDefinition(homeIdentifier);
      expect(homeObject && "footprint" in homeObject).toBe(true);
    },
  );

  it.each(
    interactiveObjectDefinitions.flatMap((objectDefinition) =>
      objectDefinition.objectKind === "openable" ||
      objectDefinition.objectKind === "climbable" ||
      objectDefinition.objectKind === "door" ||
      objectDefinition.objectKind === "station"
        ? [[objectDefinition.objectIdentifier, objectDefinition.footprint] as const]
        : [],
    ),
  )("%s can be reached from open floor", (_objectIdentifier, footprint) => {
    const someNearbyFreeSpotExists = [
      { x: footprint.centre.x, z: footprint.centre.z + footprint.depthAlongZ / 2 + 0.4 },
      { x: footprint.centre.x, z: footprint.centre.z - footprint.depthAlongZ / 2 - 0.4 },
      { x: footprint.centre.x + footprint.widthAlongX / 2 + 0.4, z: footprint.centre.z },
      { x: footprint.centre.x - footprint.widthAlongX / 2 - 0.4, z: footprint.centre.z },
    ].some(
      (candidatePosition) =>
        isStandingRoom(candidatePosition) &&
        distanceFromPositionToFootprint(candidatePosition, footprint) <= gameTuning.interactionReachInMetres &&
        // Doors sit in the wall itself, so for them only the doorway's own centre counts.
        isReachClearOfWalls(
          candidatePosition,
          objectKindIsDoor(footprint) ? footprint.centre : nearestEdgePoint(candidatePosition, footprint),
        ),
    );
    expect(someNearbyFreeSpotExists).toBe(true);
  });
});
