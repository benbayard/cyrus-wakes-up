import {
  type ClimbableObjectDefinition,
  getInteractiveObjectDefinition,
  type InteractiveObjectDefinition,
  type MouthableObjectDefinition,
  type OpenableObjectDefinition,
  type SolidFurnitureDefinition,
  type StationObjectDefinition,
  type TippableObjectDefinition,
} from "@cyrus/shared/apartment";

/**
 * Colours that mean something in gameplay, kept in one place so every model uses the
 * same "language": players learn once that orange-glowing means "Cyrus opened this" and
 * yellow-glowing means "Cyrus is up on this".
 */
export const gameplayHighlightColors = {
  /** Inside of an opened drawer / door: a warm orange, bright against the pastel kitchen and bathroom. */
  openedByCyrus: "#ff9a3c",
  openedByCyrusGlowStrength: 0.45,
  /** Top of furniture Cyrus is standing on: sunny yellow, the same as the old greybox so testers recognise it. */
  cyrusIsClimbingHere: "#ffd23f",
  cyrusIsClimbingHereGlowStrength: 0.55,
  /** The pulsing ring under small things Cyrus could put in his mouth. */
  mouthableWarningRing: "#fff1a8",
} as const;

/** A shared, friendly palette for the "bright, toy-like" art direction. */
export const toyPalette = {
  skin: "#f2c39b",
  babySkin: "#f7cfae",
  cheekBlush: "#f59a8c",
  eyeDark: "#2b2233",
  white: "#fbf8f2",
  creamWood: "#f3e6cc",
  honeyWood: "#d9a066",
  walnutWood: "#9b6a43",
  darkWood: "#6e4a31",
  steel: "#b9c2cc",
  darkSteel: "#5a6470",
  partyRed: "#ff5d5d",
  partyYellow: "#ffd23f",
  partyBlue: "#4fa3ff",
  partyGreen: "#5fd17a",
  partyPurple: "#b07cf2",
  partyPink: "#ff8fc7",
  partyOrange: "#ff9f43",
  partyTeal: "#3cc6b8",
  gold: "#f2c14e",
} as const;

/**
 * Looks up an object's shared definition and checks its kind, so each model reads its
 * size straight from the gameplay data (collisions and reach use the same numbers) and
 * a typo in an identifier fails loudly at load instead of drawing nothing.
 */
function requireDefinitionOfKind<Kind extends InteractiveObjectDefinition["objectKind"]>(
  objectIdentifier: string,
  expectedKind: Kind,
): Extract<InteractiveObjectDefinition, { objectKind: Kind }> {
  const objectDefinition = getInteractiveObjectDefinition(objectIdentifier);
  if (objectDefinition?.objectKind !== expectedKind) {
    throw new Error(`Model expects "${objectIdentifier}" to be a ${expectedKind} in the shared object list`);
  }
  return objectDefinition as Extract<InteractiveObjectDefinition, { objectKind: Kind }>;
}

export const requireClimbableDefinition = (objectIdentifier: string): ClimbableObjectDefinition =>
  requireDefinitionOfKind(objectIdentifier, "climbable");
export const requireOpenableDefinition = (objectIdentifier: string): OpenableObjectDefinition =>
  requireDefinitionOfKind(objectIdentifier, "openable");
export const requireTippableDefinition = (objectIdentifier: string): TippableObjectDefinition =>
  requireDefinitionOfKind(objectIdentifier, "tippable");
export const requireMouthableDefinition = (objectIdentifier: string): MouthableObjectDefinition =>
  requireDefinitionOfKind(objectIdentifier, "mouthable");
export const requireSolidFurnitureDefinition = (objectIdentifier: string): SolidFurnitureDefinition =>
  requireDefinitionOfKind(objectIdentifier, "solidFurniture");

/** What a model needs to know about each kind's state (the gallery sets these directly; the game derives them). */
export interface ClimbableModelProps {
  readonly isCyrusClimbingOnIt: boolean;
}
export interface OpenableModelProps {
  readonly isOpen: boolean;
}
/**
 * Tippable models are drawn with their origin where they currently are: on the surface
 * when upright, or at the landing spot on the floor when knocked down (the placement
 * code moves them). Breakable ones draw broken pieces when on the floor.
 */
export interface TippableModelProps {
  readonly isKnockedOntoFloor: boolean;
}
export const requireStationDefinition = (objectIdentifier: string): StationObjectDefinition =>
  requireDefinitionOfKind(objectIdentifier, "station");
