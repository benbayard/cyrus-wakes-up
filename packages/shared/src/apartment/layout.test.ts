import { describe, expect, it } from "vitest";
import { gameTuning } from "../game-rules/tuning.ts";
import {
  apartmentOuterBounds,
  distanceFromPositionToFootprint,
  getBlockingFootprints,
  getInteractiveObjectDefinition,
  interactiveObjectDefinitions,
  isPositionInsideFootprint,
  looseItemDefinitions,
  looseItemHomeDefinitions,
  roleStartingPositions,
} from "./index.ts";

/**
 * Catches layout mistakes when furniture gets moved around: a starting spot inside the
 * couch, clutter nobody can reach, or a sock under the bookshelf.
 */
const blockingFootprints = getBlockingFootprints({ exceptClimbableIdentifier: null });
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

/** True if some free floor spot within reach exists (checked on a 10 cm grid around the target). */
function canSomeoneStandWithinReachOf(target: { x: number; z: number }): boolean {
  const reach = gameTuning.interactionReachInMetres;
  for (let offsetAlongX = -reach; offsetAlongX <= reach; offsetAlongX += 0.1) {
    for (let offsetAlongZ = -reach; offsetAlongZ <= reach; offsetAlongZ += 0.1) {
      const candidatePosition = { x: target.x + offsetAlongX, z: target.z + offsetAlongZ };
      if (Math.hypot(offsetAlongX, offsetAlongZ) <= reach && isStandingRoom(candidatePosition)) {
        return true;
      }
    }
  }
  return false;
}

describe("apartment layout", () => {
  it("both players start on open floor", () => {
    expect(isStandingRoom(roleStartingPositions.parent)).toBe(true);
    expect(isStandingRoom(roleStartingPositions.cyrus)).toBe(true);
  });

  it.each(
    looseItemDefinitions.flatMap((looseItemDefinition) =>
      looseItemDefinition.startsOut.where === "onFloor"
        ? [[looseItemDefinition.looseItemIdentifier, looseItemDefinition.startsOut.position] as const]
        : [],
    ),
  )("loose item %s starts on open floor", (_spawnPointIdentifier, position) => {
    expect(isStandingRoom(position)).toBe(true);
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
        distanceFromPositionToFootprint(candidatePosition, footprint) <= gameTuning.interactionReachInMetres,
    );
    expect(someNearbyFreeSpotExists).toBe(true);
  });
});
