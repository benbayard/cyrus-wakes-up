import type { FloorPosition } from "./index.ts";

/**
 * Loose items: everything small that ends up on the floor. Crayons, socks, laundry,
 * dishes, blocks…
 *
 * Every loose item has a home (the toy box, the laundry hamper, the trash can…). The
 * parent tidies by carrying items home one at a time. Cyrus makes mess by taking things
 * back out and carrying them off, and some items (the "mouthable" ones) he can grab and try to eat. When the
 * parent takes one off him, it ends up in the parent's hands, ready to put away. That's
 * the chase loop the whole round is built around.
 */

/**
 * Where items get put away. Each identifier is an object in interactive-objects.ts, so
 * the home's position and size come from that object's footprint.
 */
export type LooseItemHomeIdentifier =
  | "nurseryToyBox"
  | "nurseryLaundryHamper"
  | "livingRoomBookshelf"
  | "kitchenTrashCan"
  | "kitchenSink"
  | "kitchenSinkCabinet"
  | "bathroomVanityCabinet"
  | "hallwayFrontDoor";

export interface LooseItemHomeDefinition {
  readonly homeIdentifier: LooseItemHomeIdentifier;
  /** Used in button labels: "Put it in the toy box". */
  readonly displayName: string;
  /**
   * Whether Cyrus can take things back out of it. The sink is up on the counter where he
   * can't reach. Cabinets have to be opened (and not baby-locked) first.
   */
  readonly cyrusCanReachInside: boolean;
}

export const looseItemHomeDefinitions: readonly LooseItemHomeDefinition[] = [
  { homeIdentifier: "nurseryToyBox", displayName: "toy box", cyrusCanReachInside: true },
  { homeIdentifier: "nurseryLaundryHamper", displayName: "hamper", cyrusCanReachInside: true },
  { homeIdentifier: "livingRoomBookshelf", displayName: "bookshelf", cyrusCanReachInside: true },
  { homeIdentifier: "kitchenTrashCan", displayName: "trash", cyrusCanReachInside: true },
  { homeIdentifier: "kitchenSink", displayName: "sink", cyrusCanReachInside: false },
  { homeIdentifier: "kitchenSinkCabinet", displayName: "sink cabinet", cyrusCanReachInside: true },
  { homeIdentifier: "bathroomVanityCabinet", displayName: "bathroom cabinet", cyrusCanReachInside: true },
  { homeIdentifier: "hallwayFrontDoor", displayName: "shoe rack", cyrusCanReachInside: true },
];

export interface LooseItemDefinition {
  readonly looseItemIdentifier: string;
  readonly displayName: string;
  readonly homeIdentifier: LooseItemHomeIdentifier;
  /** Mouthable items are the dangerous ones: Cyrus can grab them and try to eat them. */
  readonly cyrusCanPutItInHisMouth: boolean;
  /**
   * Where it is when the round starts. Items that start put away (the sponge in the sink
   * cabinet) only become a danger once Cyrus opens their home and takes them out.
   */
  readonly startsOut: { readonly where: "onFloor"; readonly position: FloorPosition } | { readonly where: "putAway" };
  /**
   * Random clutter only appears in some rounds (a seeded pick, so rounds still replay
   * exactly). Items that aren't random are in every round.
   */
  readonly isRandomClutter: boolean;
  /** Greybox colour, used for the fallback model and the item's glow. */
  readonly greyboxColor: string;
}

export const looseItemDefinitions: readonly LooseItemDefinition[] = [
  // ── In every round: the dangerous ones ──────────────────────────────────────
  {
    looseItemIdentifier: "livingRoomCrayon",
    displayName: "crayon",
    homeIdentifier: "nurseryToyBox",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "onFloor", position: { x: 3.4, z: 4.3 } },
    isRandomClutter: false,
    greyboxColor: "#d63a3a",
  },
  {
    looseItemIdentifier: "hallwaySock",
    displayName: "sock",
    homeIdentifier: "nurseryLaundryHamper",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "onFloor", position: { x: 7.5, z: 5.5 } },
    isRandomClutter: false,
    greyboxColor: "#f0f0f0",
  },
  {
    looseItemIdentifier: "kitchenDogKibble",
    displayName: "dog kibble",
    homeIdentifier: "kitchenTrashCan",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "onFloor", position: { x: 11.2, z: 4.3 } },
    isRandomClutter: false,
    greyboxColor: "#8a5a2a",
  },
  {
    looseItemIdentifier: "kitchenDishSponge",
    displayName: "dish sponge",
    homeIdentifier: "kitchenSinkCabinet",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "putAway" },
    isRandomClutter: false,
    greyboxColor: "#e8d84a",
  },
  {
    looseItemIdentifier: "bathroomToothpaste",
    displayName: "toothpaste",
    homeIdentifier: "bathroomVanityCabinet",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "putAway" },
    isRandomClutter: false,
    greyboxColor: "#4a90d9",
  },

  // ── Random clutter: a few of these are lying around each round ──────────────
  {
    looseItemIdentifier: "livingRoomRugToys",
    displayName: "toys",
    homeIdentifier: "nurseryToyBox",
    cyrusCanPutItInHisMouth: false,
    startsOut: { where: "onFloor", position: { x: 2, z: 3.2 } },
    isRandomClutter: true,
    greyboxColor: "#e07a5f",
  },
  {
    looseItemIdentifier: "livingRoomCouchLaundry",
    displayName: "laundry",
    homeIdentifier: "nurseryLaundryHamper",
    cyrusCanPutItInHisMouth: false,
    startsOut: { where: "onFloor", position: { x: 1.2, z: 1.6 } },
    isRandomClutter: true,
    greyboxColor: "#9bb7d4",
  },
  {
    looseItemIdentifier: "livingRoomCoffeeTableCrayons",
    displayName: "crayon box",
    homeIdentifier: "livingRoomBookshelf",
    cyrusCanPutItInHisMouth: false,
    startsOut: { where: "onFloor", position: { x: 3.6, z: 1.6 } },
    isRandomClutter: true,
    greyboxColor: "#f2c14e",
  },
  {
    looseItemIdentifier: "kitchenCounterDishes",
    displayName: "dishes",
    homeIdentifier: "kitchenSink",
    cyrusCanPutItInHisMouth: false,
    startsOut: { where: "onFloor", position: { x: 8.6, z: 1.3 } },
    isRandomClutter: true,
    greyboxColor: "#dfe7ec",
  },
  {
    looseItemIdentifier: "hallwayShoes",
    displayName: "shoes",
    homeIdentifier: "hallwayFrontDoor",
    cyrusCanPutItInHisMouth: false,
    startsOut: { where: "onFloor", position: { x: 6, z: 5.5 } },
    isRandomClutter: true,
    greyboxColor: "#6b4f3a",
  },
  {
    looseItemIdentifier: "nurseryBlocks",
    displayName: "blocks",
    homeIdentifier: "nurseryToyBox",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "onFloor", position: { x: 4, z: 7.5 } },
    isRandomClutter: true,
    greyboxColor: "#5fa8d3",
  },
  {
    looseItemIdentifier: "bathroomToiletPaper",
    displayName: "toilet paper",
    homeIdentifier: "bathroomVanityCabinet",
    cyrusCanPutItInHisMouth: true,
    startsOut: { where: "onFloor", position: { x: 9, z: 8 } },
    isRandomClutter: true,
    greyboxColor: "#f7f3ea",
  },
];

const looseItemDefinitionsByIdentifier = new Map(
  looseItemDefinitions.map((looseItemDefinition) => [looseItemDefinition.looseItemIdentifier, looseItemDefinition]),
);
const looseItemHomeDefinitionsByIdentifier = new Map<string, LooseItemHomeDefinition>(
  looseItemHomeDefinitions.map((homeDefinition) => [homeDefinition.homeIdentifier, homeDefinition]),
);

export function getLooseItemDefinition(looseItemIdentifier: string): LooseItemDefinition | undefined {
  return looseItemDefinitionsByIdentifier.get(looseItemIdentifier);
}

export function getLooseItemHomeDefinition(homeIdentifier: string): LooseItemHomeDefinition | undefined {
  return looseItemHomeDefinitionsByIdentifier.get(homeIdentifier);
}
