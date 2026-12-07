import type { FloorPosition } from "./index.ts";

/**
 * Every piece of furniture and every object the players can interact with, as data.
 *
 * Each object is one of a few kinds (see "The apartment" in the game plan doc), and the
 * kind decides what can be done with it. Adding a new object is usually just a new entry
 * here: the rules, the server and the 3D client all read this list.
 *
 * Footprints are axis-aligned rectangles on the floor (centre + size in metres).
 */

export interface FloorFootprint {
  readonly centre: FloorPosition;
  readonly widthAlongX: number;
  readonly depthAlongZ: number;
}

interface InteractiveObjectBase {
  readonly objectIdentifier: string;
  readonly displayName: string;
  /** Greybox colour until real models exist. */
  readonly greyboxColor: string;
}

/** Drawers, cabinets, lids. Opening one lets Cyrus dump out anything put away inside (see loose-items.ts). */
export interface OpenableObjectDefinition extends InteractiveObjectBase {
  readonly objectKind: "openable";
  readonly footprint: FloorFootprint;
  readonly heightInMetres: number;
  /** Which baby-proofing power-up locks it: cabinet locks for doors and lids, latches for drawers. */
  readonly lockedBy: "cabinetLock" | "drawerLatch";
}

/** Things sitting on a surface that Cyrus can pull down. Breakable ones shatter; others just make a mess. */
export interface TippableObjectDefinition extends InteractiveObjectBase {
  readonly objectKind: "tippable";
  readonly position: FloorPosition;
  readonly restingHeightInMetres: number;
  readonly breaksWhenItFalls: boolean;
}

/** Low furniture Cyrus can climb onto. Standing on it fills his wobble meter. */
export interface ClimbableObjectDefinition extends InteractiveObjectBase {
  readonly objectKind: "climbable";
  readonly footprint: FloorFootprint;
  readonly heightInMetres: number;
}

/**
 * Places where the parent does something by holding the button: the changing table now,
 * task stations (sink, cutting board…) in milestone 5b. Solid: you can't walk through them.
 */
export interface StationObjectDefinition extends InteractiveObjectBase {
  readonly objectKind: "station";
  readonly footprint: FloorFootprint;
  readonly heightInMetres: number;
}

/**
 * A door between two rooms. Its footprint is the doorway: the gap in the interior wall that
 * the door fills when it's shut, and that blocks everyone while it is. The parent opens or
 * shuts it with one press; Cyrus can't reach the handle, so he has to push and push.
 */
export interface DoorObjectDefinition extends InteractiveObjectBase {
  readonly objectKind: "door";
  readonly footprint: FloorFootprint;
  /** Full-size doors, taller than the cut-down walls (the client fades them when they're in your camera's way). */
  readonly heightInMetres: number;
  /** Which end of the doorway the hinges are on (west/east for doors in an east–west wall, north/south otherwise). */
  readonly hingeEnd: "west" | "east" | "north" | "south";
  /** Which way it swings open, into the room on that side. */
  readonly swingsTowards: "north" | "south" | "east" | "west";
  /** Shut when the round starts (the nursery doors: Cyrus is napping). */
  readonly startsClosed: boolean;
}

/** Furniture that's just in the way: you can't walk through it, but it does nothing (yet). */
export interface SolidFurnitureDefinition extends InteractiveObjectBase {
  readonly objectKind: "solidFurniture";
  readonly footprint: FloorFootprint;
  readonly heightInMetres: number;
}

export type InteractiveObjectDefinition =
  | OpenableObjectDefinition
  | TippableObjectDefinition
  | ClimbableObjectDefinition
  | StationObjectDefinition
  | DoorObjectDefinition
  | SolidFurnitureDefinition;

export type InteractiveObjectKind = InteractiveObjectDefinition["objectKind"];

/** Interior walls (see interior-walls.ts) are this thick, and so are the doors that fill their doorways. */
export const interiorWallThicknessInMetres = 0.1;
/**
 * Interior walls are as tall as the outer walls (a dollhouse cut-down height, so the
 * cameras see over them into the next room). The 3D client fades any wall standing
 * between your camera and you.
 */
export const interiorWallHeightInMetres = 1.2;
/** Doors are full size, a little taller than the parent, like the front door. */
export const interiorDoorHeightInMetres = 2.0;
/** Wide enough for the parent to walk through without snagging the frame, narrow enough to read as a door. */
export const doorwayWidthInMetres = 1.3;

/** Helper so each entry below is checked against its own kind's shape. */
function defineObjects<const ObjectList extends readonly InteractiveObjectDefinition[]>(objectList: ObjectList): ObjectList {
  return objectList;
}

const interactiveObjectDefinitionsWithExactValues = defineObjects([
  // ── Living room (x 0–6, z 0–5) ──────────────────────────────────────────────
  {
    objectKind: "climbable",
    objectIdentifier: "livingRoomCouch",
    displayName: "couch",
    greyboxColor: "#7a8fb8",
    footprint: { centre: { x: 1.6, z: 0.65 }, widthAlongX: 2.4, depthAlongZ: 0.9 },
    heightInMetres: 0.45,
  },
  {
    objectKind: "climbable",
    objectIdentifier: "livingRoomOttoman",
    displayName: "ottoman",
    greyboxColor: "#a3709a",
    footprint: { centre: { x: 4.4, z: 3.9 }, widthAlongX: 0.7, depthAlongZ: 0.7 },
    heightInMetres: 0.4,
  },
  {
    objectKind: "solidFurniture",
    objectIdentifier: "livingRoomCoffeeTable",
    displayName: "coffee table",
    greyboxColor: "#9b7653",
    footprint: { centre: { x: 2.2, z: 2.3 }, widthAlongX: 1.3, depthAlongZ: 0.7 },
    heightInMetres: 0.42,
  },
  {
    objectKind: "tippable",
    objectIdentifier: "livingRoomLaptop",
    displayName: "laptop",
    greyboxColor: "#3a3f4a",
    position: { x: 2.5, z: 2.3 },
    restingHeightInMetres: 0.42,
    breaksWhenItFalls: true,
  },
  {
    objectKind: "solidFurniture",
    objectIdentifier: "livingRoomBookshelf",
    displayName: "bookshelf",
    greyboxColor: "#8a6a4a",
    footprint: { centre: { x: 5.5, z: 0.3 }, widthAlongX: 0.9, depthAlongZ: 0.4 },
    heightInMetres: 1.1,
  },
  {
    objectKind: "tippable",
    objectIdentifier: "livingRoomVase",
    displayName: "vase",
    greyboxColor: "#4aa3a0",
    position: { x: 5.5, z: 0.3 },
    restingHeightInMetres: 0.55,
    breaksWhenItFalls: true,
  },

  // ── Kitchen (x 6–12, z 0–5) ─────────────────────────────────────────────────
  {
    objectKind: "solidFurniture",
    objectIdentifier: "kitchenCounter",
    displayName: "counter",
    greyboxColor: "#d8d2c4",
    footprint: { centre: { x: 9.25, z: 0.35 }, widthAlongX: 5.3, depthAlongZ: 0.7 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "openable",
    objectIdentifier: "kitchenUtensilDrawer",
    displayName: "utensil drawer",
    greyboxColor: "#b9ad97",
    footprint: { centre: { x: 7.6, z: 0.75 }, widthAlongX: 0.6, depthAlongZ: 0.1 },
    heightInMetres: 0.75,
    lockedBy: "drawerLatch",
  },
  {
    objectKind: "openable",
    objectIdentifier: "kitchenSinkCabinet",
    displayName: "cabinet under the sink",
    greyboxColor: "#b9ad97",
    footprint: { centre: { x: 9.4, z: 0.75 }, widthAlongX: 0.8, depthAlongZ: 0.1 },
    heightInMetres: 0.55,
    lockedBy: "cabinetLock",
  },
  {
    objectKind: "tippable",
    objectIdentifier: "kitchenCerealBox",
    displayName: "cereal box",
    greyboxColor: "#e0a030",
    position: { x: 10.8, z: 0.35 },
    restingHeightInMetres: 0.9,
    breaksWhenItFalls: false,
  },

  // ── Nursery (x 0–7, z 5–9) ──────────────────────────────────────────────────
  {
    objectKind: "solidFurniture",
    objectIdentifier: "nurseryCrib",
    displayName: "crib",
    greyboxColor: "#f2e6c9",
    footprint: { centre: { x: 0.8, z: 7.9 }, widthAlongX: 1.4, depthAlongZ: 0.8 },
    heightInMetres: 0.9,
  },
  // ── Task stations (milestone 5b): where the parent does the steps of a task ticket ──
  {
    objectKind: "station",
    objectIdentifier: "kitchenFridge",
    displayName: "fridge",
    greyboxColor: "#e8eef2",
    footprint: { centre: { x: 6.4, z: 0.4 }, widthAlongX: 0.7, depthAlongZ: 0.7 },
    heightInMetres: 1.8,
  },
  {
    objectKind: "station",
    objectIdentifier: "kitchenDishwasher",
    displayName: "dishwasher",
    greyboxColor: "#c7ccd1",
    footprint: { centre: { x: 7.1, z: 0.35 }, widthAlongX: 0.6, depthAlongZ: 0.7 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "station",
    objectIdentifier: "kitchenSink",
    displayName: "sink",
    greyboxColor: "#9fb7c9",
    footprint: { centre: { x: 8.6, z: 0.35 }, widthAlongX: 0.8, depthAlongZ: 0.7 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "station",
    objectIdentifier: "kitchenCuttingBoard",
    displayName: "cutting board",
    greyboxColor: "#c9a26b",
    footprint: { centre: { x: 10.1, z: 0.35 }, widthAlongX: 0.6, depthAlongZ: 0.7 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "station",
    objectIdentifier: "kitchenStove",
    displayName: "stove",
    greyboxColor: "#4a4f57",
    footprint: { centre: { x: 11.5, z: 0.35 }, widthAlongX: 0.8, depthAlongZ: 0.7 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "station",
    objectIdentifier: "kitchenTrashCan",
    displayName: "trash can",
    greyboxColor: "#6b7a5a",
    footprint: { centre: { x: 6.4, z: 4.5 }, widthAlongX: 0.5, depthAlongZ: 0.5 },
    heightInMetres: 0.7,
  },
  {
    objectKind: "station",
    objectIdentifier: "hallwayFrontDoor",
    displayName: "front door",
    greyboxColor: "#8b5a3c",
    // In the kitchen's east wall (the apartment has no hallway).
    footprint: { centre: { x: 11.8, z: 2.6 }, widthAlongX: 0.3, depthAlongZ: 0.8 },
    heightInMetres: 2.0,
  },
  {
    objectKind: "station",
    objectIdentifier: "livingRoomWorkDesk",
    displayName: "work desk",
    greyboxColor: "#b08d6a",
    footprint: { centre: { x: 0.6, z: 4.2 }, widthAlongX: 1.0, depthAlongZ: 0.6 },
    heightInMetres: 0.75,
  },
  {
    objectKind: "station",
    objectIdentifier: "nurseryChangingTable",
    displayName: "changing table",
    greyboxColor: "#e9d7f2",
    footprint: { centre: { x: 3.2, z: 8.6 }, widthAlongX: 1.0, depthAlongZ: 0.5 },
    heightInMetres: 0.9,
  },
  {
    objectKind: "climbable",
    objectIdentifier: "nurseryToyBox",
    displayName: "toy box",
    greyboxColor: "#5fb36b",
    footprint: { centre: { x: 5.2, z: 8.5 }, widthAlongX: 0.9, depthAlongZ: 0.5 },
    heightInMetres: 0.5,
  },
  {
    objectKind: "solidFurniture",
    objectIdentifier: "nurseryLaundryHamper",
    displayName: "laundry hamper",
    greyboxColor: "#c9b28f",
    footprint: { centre: { x: 6.45, z: 8.6 }, widthAlongX: 0.5, depthAlongZ: 0.45 },
    heightInMetres: 0.6,
  },
  {
    objectKind: "tippable",
    objectIdentifier: "nurseryNightLight",
    displayName: "night light",
    greyboxColor: "#f5e27a",
    position: { x: 6.6, z: 6.4 },
    restingHeightInMetres: 0.6,
    breaksWhenItFalls: true,
  },

  // ── Bathroom (x 7–12, z 5–9) ────────────────────────────────────────────────
  {
    objectKind: "openable",
    objectIdentifier: "bathroomToiletLid",
    displayName: "toilet lid",
    greyboxColor: "#f7f7f7",
    footprint: { centre: { x: 9.2, z: 8.55 }, widthAlongX: 0.45, depthAlongZ: 0.6 },
    heightInMetres: 0.45,
    lockedBy: "cabinetLock",
  },
  {
    objectKind: "openable",
    objectIdentifier: "bathroomVanityCabinet",
    displayName: "bathroom cabinet",
    greyboxColor: "#cfd8dc",
    footprint: { centre: { x: 11.6, z: 7.2 }, widthAlongX: 0.5, depthAlongZ: 0.9 },
    heightInMetres: 0.8,
    lockedBy: "cabinetLock",
  },
  // ── Doors between the rooms (the living room and kitchen are open plan, so no door there) ──
  // Each footprint is the doorway in an interior wall (see interior-walls.ts): 1.3 m wide,
  // as thick as the wall. Doors swing into the nursery and bathroom.
  {
    objectKind: "door",
    objectIdentifier: "nurseryDoor",
    displayName: "nursery door",
    greyboxColor: "#f3d9e8",
    // Between the living room and the nursery.
    footprint: { centre: { x: 3.2, z: 5 }, widthAlongX: doorwayWidthInMetres, depthAlongZ: interiorWallThicknessInMetres },
    heightInMetres: interiorDoorHeightInMetres,
    hingeEnd: "west",
    swingsTowards: "south",
    // Shut while he naps, like any parent would; he wakes up having to push his way out.
    startsClosed: true,
  },
  {
    objectKind: "door",
    objectIdentifier: "bathroomDoor",
    displayName: "bathroom door",
    greyboxColor: "#d4ecf2",
    // Between the kitchen and the bathroom.
    footprint: { centre: { x: 9, z: 5 }, widthAlongX: doorwayWidthInMetres, depthAlongZ: interiorWallThicknessInMetres },
    heightInMetres: interiorDoorHeightInMetres,
    hingeEnd: "east",
    swingsTowards: "south",
    startsClosed: false,
  },
  {
    objectKind: "door",
    objectIdentifier: "nurseryBathroomDoor",
    displayName: "door to the bathroom",
    greyboxColor: "#d4ecf2",
    // Between the nursery and the bathroom.
    footprint: { centre: { x: 7, z: 7.2 }, widthAlongX: interiorWallThicknessInMetres, depthAlongZ: doorwayWidthInMetres },
    heightInMetres: interiorDoorHeightInMetres,
    hingeEnd: "south",
    swingsTowards: "east",
    // The nursery's back way out: also shut for the nap, or the shut nursery door would mean nothing.
    startsClosed: true,
  },
] as const);

/** Every object identifier, as a union of string literals (handy for tests and typed lookups). */
export type InteractiveObjectIdentifier = (typeof interactiveObjectDefinitionsWithExactValues)[number]["objectIdentifier"];

/** The same list, typed by kind rather than exact values, which is what game code iterates over. */
export const interactiveObjectDefinitions: readonly InteractiveObjectDefinition[] = interactiveObjectDefinitionsWithExactValues;

const definitionsByIdentifier = new Map<string, InteractiveObjectDefinition>(
  interactiveObjectDefinitions.map((objectDefinition) => [objectDefinition.objectIdentifier, objectDefinition]),
);

export function getInteractiveObjectDefinition(objectIdentifier: string): InteractiveObjectDefinition | undefined {
  return definitionsByIdentifier.get(objectIdentifier);
}

export function isPositionInsideFootprint(position: FloorPosition, footprint: FloorFootprint, extraMarginInMetres = 0): boolean {
  return (
    Math.abs(position.x - footprint.centre.x) <= footprint.widthAlongX / 2 + extraMarginInMetres &&
    Math.abs(position.z - footprint.centre.z) <= footprint.depthAlongZ / 2 + extraMarginInMetres
  );
}

/** Shortest distance from a point to the edge of a footprint (0 if inside it). */
export function distanceFromPositionToFootprint(position: FloorPosition, footprint: FloorFootprint): number {
  const outsideAlongX = Math.max(0, Math.abs(position.x - footprint.centre.x) - footprint.widthAlongX / 2);
  const outsideAlongZ = Math.max(0, Math.abs(position.z - footprint.centre.z) - footprint.depthAlongZ / 2);
  return Math.hypot(outsideAlongX, outsideAlongZ);
}

/**
 * Pushes a round avatar out of any furniture it overlaps, so players slide along the
 * couch instead of walking through it. Used by the client every frame; the server is
 * more forgiving (see movement-validation.ts) so network lag never causes rubber-banding.
 */
export function pushPositionOutOfFurniture(
  position: FloorPosition,
  avatarRadiusInMetres: number,
  blockingFootprints: readonly FloorFootprint[],
): FloorPosition {
  let adjustedPosition = position;
  for (const footprint of blockingFootprints) {
    const halfWidthWithRadius = footprint.widthAlongX / 2 + avatarRadiusInMetres;
    const halfDepthWithRadius = footprint.depthAlongZ / 2 + avatarRadiusInMetres;
    const offsetAlongX = adjustedPosition.x - footprint.centre.x;
    const offsetAlongZ = adjustedPosition.z - footprint.centre.z;
    const overlapAlongX = halfWidthWithRadius - Math.abs(offsetAlongX);
    const overlapAlongZ = halfDepthWithRadius - Math.abs(offsetAlongZ);
    if (overlapAlongX > 0 && overlapAlongZ > 0) {
      // Push out along whichever axis needs the smaller nudge.
      adjustedPosition =
        overlapAlongX < overlapAlongZ
          ? { x: footprint.centre.x + Math.sign(offsetAlongX || 1) * halfWidthWithRadius, z: adjustedPosition.z }
          : { x: adjustedPosition.x, z: footprint.centre.z + Math.sign(offsetAlongZ || 1) * halfDepthWithRadius };
    }
  }
  return adjustedPosition;
}
