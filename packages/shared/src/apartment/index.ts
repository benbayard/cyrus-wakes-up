/**
 * The apartment's layout, shared by the 3D client (to draw it), the game room server
 * (to validate movement) and tests.
 *
 * Coordinates are in metres on the floor plane: x runs west→east, z runs north→south,
 * matching three.js where y is "up". This is the greybox layout for milestone 2; real
 * furniture and interactive objects get added to this same file later.
 */

export interface FloorPosition {
  readonly x: number;
  readonly z: number;
}

export interface ApartmentRoomArea {
  readonly roomIdentifier: "livingRoom" | "kitchen" | "bathroom" | "nursery" | "hallway";
  readonly displayName: string;
  /** Inclusive rectangle on the floor plane. */
  readonly minimumCorner: FloorPosition;
  readonly maximumCorner: FloorPosition;
  /** Greybox floor colour so rooms are easy to tell apart before real art exists. */
  readonly greyboxFloorColor: string;
}

/**
 * Five rooms laid out on a 12 m × 9 m footprint. Small on purpose: the parent should be
 * able to cross the whole apartment in about 5 seconds at normal speed (see the plan).
 */
export const apartmentRoomAreas: readonly ApartmentRoomArea[] = [
  {
    roomIdentifier: "livingRoom",
    displayName: "Living room",
    minimumCorner: { x: 0, z: 0 },
    maximumCorner: { x: 6, z: 5 },
    greyboxFloorColor: "#d9c7a7",
  },
  {
    roomIdentifier: "kitchen",
    displayName: "Kitchen",
    minimumCorner: { x: 6, z: 0 },
    maximumCorner: { x: 12, z: 5 },
    greyboxFloorColor: "#c9d6df",
  },
  {
    roomIdentifier: "hallway",
    displayName: "Hallway",
    minimumCorner: { x: 0, z: 5 },
    maximumCorner: { x: 12, z: 6 },
    greyboxFloorColor: "#bdb6aa",
  },
  {
    roomIdentifier: "nursery",
    displayName: "Nursery",
    minimumCorner: { x: 0, z: 6 },
    maximumCorner: { x: 7, z: 9 },
    greyboxFloorColor: "#e7cfe0",
  },
  {
    roomIdentifier: "bathroom",
    displayName: "Bathroom",
    minimumCorner: { x: 7, z: 6 },
    maximumCorner: { x: 12, z: 9 },
    greyboxFloorColor: "#cfe9e3",
  },
];

export const apartmentOuterBounds = {
  minimumCorner: { x: 0, z: 0 },
  maximumCorner: { x: 12, z: 9 },
} as const;

/** Where each role appears when the round starts: parent in the living room, Cyrus by his crib. */
export const roleStartingPositions = {
  parent: { x: 3.4, z: 3.2 },
  cyrus: { x: 2, z: 8 },
} as const satisfies Record<"parent" | "cyrus", FloorPosition>;

/**
 * Spots where clutter can appear at the start of a round. Each round picks a random
 * subset (seeded), so the tidy-up rush is different every game but replayable in tests.
 */
export const clutterSpawnPoints: readonly { readonly spawnPointIdentifier: string; readonly position: FloorPosition }[] = [
  { spawnPointIdentifier: "livingRoomRugToys", position: { x: 2, z: 3 } },
  { spawnPointIdentifier: "livingRoomCouchLaundry", position: { x: 1.2, z: 1.6 } },
  { spawnPointIdentifier: "livingRoomCoffeeTableCrayons", position: { x: 3.6, z: 1.6 } },
  { spawnPointIdentifier: "kitchenCounterDishes", position: { x: 8.6, z: 1.3 } },
  { spawnPointIdentifier: "kitchenFloorDogBowl", position: { x: 10.5, z: 4 } },
  { spawnPointIdentifier: "hallwayShoes", position: { x: 6, z: 5.5 } },
  { spawnPointIdentifier: "nurseryBlocks", position: { x: 4, z: 7.5 } },
  { spawnPointIdentifier: "bathroomToiletPaper", position: { x: 9, z: 8 } },
];

/** Keeps a position inside the apartment walls (with a small margin for the avatar's radius). */
export function clampPositionToApartmentBounds(requestedPosition: FloorPosition, avatarRadiusInMetres = 0.2): FloorPosition {
  const { minimumCorner, maximumCorner } = apartmentOuterBounds;
  return {
    x: Math.min(maximumCorner.x - avatarRadiusInMetres, Math.max(minimumCorner.x + avatarRadiusInMetres, requestedPosition.x)),
    z: Math.min(maximumCorner.z - avatarRadiusInMetres, Math.max(minimumCorner.z + avatarRadiusInMetres, requestedPosition.z)),
  };
}

export function distanceBetweenFloorPositions(firstPosition: FloorPosition, secondPosition: FloorPosition): number {
  return Math.hypot(firstPosition.x - secondPosition.x, firstPosition.z - secondPosition.z);
}

export * from "./interactive-objects.ts";
