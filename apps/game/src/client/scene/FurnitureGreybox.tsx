import {
  getInteractiveObjectDefinition,
  type InteractiveObjectDefinition,
  interactiveObjectDefinitions,
} from "@cyrus/shared/apartment";
import type { GameState, InteractiveObjectState } from "@cyrus/shared/game-rules";
import { memo } from "react";
import { BakedStaticModel } from "../models/BakedStaticModel.tsx";
import { InteractiveObjectLocalModel, MouthableWarningRing } from "../models/interactive-object-models.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * Every interactive object from the shared object list, drawn with its model (see
 * ../models) in its current state, so every change (drawer open, vase smashed on the
 * floor, crayon gone into Cyrus's mouth) is visible to both players. The name is from
 * the greybox milestone and is kept so GameScene doesn't need to change.
 *
 * This file decides *where* and *whether* an object is drawn from the game state; the
 * models decide what each state looks like. Objects added to the shared list later
 * (e.g. new stations) are drawn automatically, with a stand-in model until they get one.
 */

/** Tippables land this far south of where they stood (towards the cameras, so the mess is visible). */
const knockedOverLandingOffsetAlongZInMetres = 0.6;

export function FurnitureGreybox() {
  const objectStates = useGameClientStore((state) => state.latestGameState?.objectStates);
  const climbingObjectIdentifier = useGameClientStore(
    (state) => state.latestGameState?.cyrusStatus.climbingObjectIdentifier ?? null,
  );

  return (
    <group>
      {interactiveObjectDefinitions.map((objectDefinition) => {
        const drawing = describeHowToDrawObject(objectDefinition, objectStates, climbingObjectIdentifier);
        return drawing.isVisible ? (
          <PlacedInteractiveObject
            key={objectDefinition.objectIdentifier}
            objectDefinition={objectDefinition}
            isOpen={drawing.isOpen}
            isKnockedOntoFloor={drawing.isKnockedOntoFloor}
            isCyrusClimbingOnIt={drawing.isCyrusClimbingOnIt}
          />
        ) : null;
      })}
    </group>
  );
}

interface ObjectDrawingDecision {
  readonly isVisible: boolean;
  readonly isOpen: boolean;
  readonly isKnockedOntoFloor: boolean;
  readonly isCyrusClimbingOnIt: boolean;
}

function describeHowToDrawObject(
  objectDefinition: InteractiveObjectDefinition,
  objectStates: GameState["objectStates"] | undefined,
  climbingObjectIdentifier: string | null,
): ObjectDrawingDecision {
  const objectState: InteractiveObjectState | undefined = objectStates?.[objectDefinition.objectIdentifier];
  const drawnNormally = { isVisible: true, isOpen: false, isKnockedOntoFloor: false, isCyrusClimbingOnIt: false };
  switch (objectDefinition.objectKind) {
    case "solidFurniture":
    case "station":
      return drawnNormally;
    case "climbable":
      return { ...drawnNormally, isCyrusClimbingOnIt: climbingObjectIdentifier === objectDefinition.objectIdentifier };
    case "openable":
      return { ...drawnNormally, isOpen: objectState?.objectKind === "openable" && objectState.isOpen };
    case "tippable":
      // Hidden until the first game state arrives, and once the parent has cleaned it up.
      if (objectState?.objectKind !== "tippable" || objectState.tippableStatus === "cleanedUp") {
        return { ...drawnNormally, isVisible: false };
      }
      return { ...drawnNormally, isKnockedOntoFloor: objectState.tippableStatus === "onFloor" };
    case "mouthable": {
      // Only drawn while lying around (not in Cyrus's mouth, put away or eaten), and not while tucked in a closed cupboard.
      const isLyingAround = objectState?.objectKind === "mouthable" && objectState.mouthableStatus === "lyingAround";
      const hidingContainer = objectDefinition.hiddenInsideObjectIdentifier
        ? objectStates?.[objectDefinition.hiddenInsideObjectIdentifier]
        : undefined;
      const isHiddenAway = hidingContainer?.objectKind === "openable" && !hidingContainer.isOpen;
      return { ...drawnNormally, isVisible: isLyingAround && !isHiddenAway };
    }
  }
}

/** Puts an object's model where it belongs. Memoised on plain booleans, so a game-state tick only re-renders what changed. */
const PlacedInteractiveObject = memo(function PlacedInteractiveObject(props: {
  readonly objectDefinition: InteractiveObjectDefinition;
  readonly isOpen: boolean;
  readonly isKnockedOntoFloor: boolean;
  readonly isCyrusClimbingOnIt: boolean;
}) {
  const { objectDefinition, isOpen, isKnockedOntoFloor, isCyrusClimbingOnIt } = props;
  const visualState = { isOpen, isKnockedOntoFloor, isCyrusClimbingOnIt };
  // Each object is baked into a few merged meshes (see BakedStaticModel) and re-baked when its state changes.
  const bakedModel = (
    <BakedStaticModel bakeKey={`${isOpen}|${isKnockedOntoFloor}|${isCyrusClimbingOnIt}`}>
      <InteractiveObjectLocalModel objectDefinition={objectDefinition} visualState={visualState} />
    </BakedStaticModel>
  );

  switch (objectDefinition.objectKind) {
    case "tippable": {
      const { position, restingHeightInMetres } = objectDefinition;
      return (
        <group
          position={
            isKnockedOntoFloor
              ? [position.x, 0, position.z + knockedOverLandingOffsetAlongZInMetres]
              : [position.x, restingHeightInMetres, position.z]
          }
        >
          {bakedModel}
        </group>
      );
    }
    case "mouthable":
      return (
        <group position={[objectDefinition.position.x, 0, objectDefinition.position.z]}>
          <MouthableWarningRing />
          {bakedModel}
        </group>
      );
    default:
      return <group position={[objectDefinition.footprint.centre.x, 0, objectDefinition.footprint.centre.z]}>{bakedModel}</group>;
  }
});

/** How high Cyrus should be drawn: on top of the furniture he's climbing, otherwise on the floor. */
export function getCyrusStandingHeight(climbingObjectIdentifier: string | null): number {
  if (!climbingObjectIdentifier) {
    return 0;
  }
  const climbedObject = getInteractiveObjectDefinition(climbingObjectIdentifier);
  return climbedObject?.objectKind === "climbable" ? climbedObject.heightInMetres : 0;
}
