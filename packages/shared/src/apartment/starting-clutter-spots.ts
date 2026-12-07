import { apartmentOuterBounds, distanceBetweenFloorPositions, type FloorPosition, roleStartingPositions } from "./index.ts";
import {
  distanceFromPositionToFootprint,
  getInteractiveObjectDefinition,
  isPositionInsideFootprint,
} from "./interactive-objects.ts";
import { doorDefinitions, getBlockingFootprints } from "./interior-walls.ts";
import type { LooseItemDefinition } from "./loose-items.ts";

/**
 * Where the clutter lies when the round starts: a fresh random spot for every item each
 * round, anywhere in the apartment, so tidying up means a trek rather than a shuffle.
 *
 * Spots are picked with the round's seeded random numbers, so the same seed always gives
 * the same messy apartment (replays and tests depend on that).
 */

/** Rules for a good starting spot. */
const clutterSpotRules = {
  /** At least this far from the item's home, so putting it away is a real trip. */
  minimumDistanceFromHomeInMetres: 3.5,
  /** Clear of walls and furniture by this much, so you can always stand right next to it. */
  clearanceFromWallsAndFurnitureInMetres: 0.4,
  /** Not in a doorway (a door swinging shut over a sock looks wrong), nor right in front of one. */
  clearanceFromDoorwaysInMetres: 0.8,
  /** Spread out: items never start in a pile. */
  minimumDistanceBetweenItemsInMetres: 1.0,
  /** Nothing right where a player starts, so nobody tidies something up on the very first step. */
  minimumDistanceFromStartingPositionsInMetres: 1.2,
  /** Give up on the rules above (bar walls and furniture) after this many tries; in practice it takes a few. */
  maximumTriesPerItem: 400,
} as const;

/** Every wall, piece of furniture and doorway (open or shut), for the "is this open floor?" check. */
const footprintsToKeepClutterOffOf = getBlockingFootprints({
  exceptClimbableIdentifier: null,
  closedDoorIdentifiers: new Set(doorDefinitions.map((door) => door.objectIdentifier)),
});

function isOpenFloorForClutter(position: FloorPosition): boolean {
  const clearance = clutterSpotRules.clearanceFromWallsAndFurnitureInMetres;
  const { minimumCorner, maximumCorner } = apartmentOuterBounds;
  const isInsideOuterWalls =
    position.x >= minimumCorner.x + clearance &&
    position.x <= maximumCorner.x - clearance &&
    position.z >= minimumCorner.z + clearance &&
    position.z <= maximumCorner.z - clearance;
  return (
    isInsideOuterWalls &&
    footprintsToKeepClutterOffOf.every((footprint) => !isPositionInsideFootprint(position, footprint, clearance)) &&
    doorDefinitions.every(
      (door) => distanceFromPositionToFootprint(position, door.footprint) > clutterSpotRules.clearanceFromDoorwaysInMetres,
    )
  );
}

function getHomeFootprint(looseItemDefinition: LooseItemDefinition) {
  const homeObject = getInteractiveObjectDefinition(looseItemDefinition.homeIdentifier);
  return homeObject && "footprint" in homeObject ? homeObject.footprint : null;
}

/**
 * Picks a starting spot for each item, in order. `nextRandomNumber` returns numbers in
 * [0, 1) (the round's seeded generator), and is called a fixed number of times per try, so
 * the result depends only on the seed.
 */
export function pickStartingClutterSpots(
  looseItemsToScatter: readonly LooseItemDefinition[],
  nextRandomNumber: () => number,
): Map<string, FloorPosition> {
  const { minimumCorner, maximumCorner } = apartmentOuterBounds;
  const chosenSpots = new Map<string, FloorPosition>();

  for (const looseItemDefinition of looseItemsToScatter) {
    const homeFootprint = getHomeFootprint(looseItemDefinition);
    let bestFallbackSpot: FloorPosition | null = null;
    for (let tryNumber = 0; tryNumber < clutterSpotRules.maximumTriesPerItem; tryNumber += 1) {
      const candidateSpot = {
        x: minimumCorner.x + nextRandomNumber() * (maximumCorner.x - minimumCorner.x),
        z: minimumCorner.z + nextRandomNumber() * (maximumCorner.z - minimumCorner.z),
      };
      if (!isOpenFloorForClutter(candidateSpot)) {
        continue;
      }
      bestFallbackSpot ??= candidateSpot;
      const isFarEnoughFromHome =
        homeFootprint === null ||
        distanceFromPositionToFootprint(candidateSpot, homeFootprint) >= clutterSpotRules.minimumDistanceFromHomeInMetres;
      const isClearOfOtherItems = [...chosenSpots.values()].every(
        (otherSpot) =>
          distanceBetweenFloorPositions(candidateSpot, otherSpot) >= clutterSpotRules.minimumDistanceBetweenItemsInMetres,
      );
      const isClearOfPlayers = Object.values(roleStartingPositions).every(
        (startingPosition) =>
          distanceBetweenFloorPositions(candidateSpot, startingPosition) >=
          clutterSpotRules.minimumDistanceFromStartingPositionsInMetres,
      );
      if (isFarEnoughFromHome && isClearOfOtherItems && isClearOfPlayers) {
        chosenSpots.set(looseItemDefinition.looseItemIdentifier, candidateSpot);
        break;
      }
    }
    if (!chosenSpots.has(looseItemDefinition.looseItemIdentifier)) {
      // Very unlikely, but never leave an item without a spot: the first open floor found will do.
      chosenSpots.set(looseItemDefinition.looseItemIdentifier, bestFallbackSpot ?? roleStartingPositions.parent);
    }
  }
  return chosenSpots;
}

/** Exposed for the layout tests: whether a spot follows the open-floor rules above. */
export function isGoodOpenFloorForStartingClutter(position: FloorPosition): boolean {
  return isOpenFloorForClutter(position);
}
