import {
  getInteractiveObjectDefinition,
  type InteractiveObjectDefinition,
  interactiveObjectDefinitions,
} from "@cyrus/shared/apartment";
import type { GameState, InteractiveObjectState } from "@cyrus/shared/game-rules";
import { useFrame } from "@react-three/fiber";
import { memo, type ReactNode, useRef } from "react";
import type { Group } from "three";
import { BakedStaticModel } from "../models/BakedStaticModel.tsx";
import { InteriorDoorModel } from "../models/InteriorDoorModel.tsx";
import { InteractiveObjectLocalModel } from "../models/interactive-object-models.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { HighlightOutline } from "./HighlightOutline.tsx";

/**
 * Every interactive object from the shared object list, drawn with its model (see
 * ../models) in its current state, so every change (drawer open, vase smashed on the
 * floor, cabinet left open) is visible to both players. The name is from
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
    case "door":
      // Before the first game state arrives, draw each door the way it starts the round.
      return {
        ...drawnNormally,
        isOpen: objectState?.objectKind === "door" ? objectState.isOpen : !objectDefinition.startsClosed,
      };
    case "tippable":
      // Hidden until the first game state arrives, and once the parent has cleaned it up.
      if (objectState?.objectKind !== "tippable" || objectState.tippableStatus === "cleanedUp") {
        return { ...drawnNormally, isVisible: false };
      }
      return { ...drawnNormally, isKnockedOntoFloor: objectState.tippableStatus === "onFloor" };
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
  if (objectDefinition.objectKind === "door") {
    // Doors aren't baked: they swing on their hinges, animated every frame.
    return (
      <group position={[objectDefinition.footprint.centre.x, 0, objectDefinition.footprint.centre.z]}>
        <HighlightOutline highlightKey={`object:${objectDefinition.objectIdentifier}`}>
          <InteriorDoorModel door={objectDefinition} isOpen={isOpen} />
        </HighlightOutline>
      </group>
    );
  }
  // Each object is baked into a few merged meshes (see BakedStaticModel) and re-baked when its state changes.
  // Outlined in yellow when your button would act on it, mint when it's where you're headed.
  const bakedModel = (
    <HighlightOutline highlightKey={`object:${objectDefinition.objectIdentifier}`}>
      <BakedStaticModel bakeKey={`${isOpen}|${isKnockedOntoFloor}|${isCyrusClimbingOnIt}`}>
        <InteractiveObjectLocalModel objectDefinition={objectDefinition} visualState={visualState} />
      </BakedStaticModel>
    </HighlightOutline>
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
    default:
      return (
        <group position={[objectDefinition.footprint.centre.x, 0, objectDefinition.footprint.centre.z]}>
          {isCyrusClimbingOnIt ? <RockingWithCyrusWobble>{bakedModel}</RockingWithCyrusWobble> : bakedModel}
        </group>
      );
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

/**
 * Furniture Cyrus is standing on rocks back and forth, harder as his wobble meter fills,
 * so both players can see a tumble coming without reading the HUD.
 */
function RockingWithCyrusWobble({ children }: { readonly children: ReactNode }) {
  const rockingGroupRef = useRef<Group>(null);
  useFrame((frameState) => {
    const rockingGroup = rockingGroupRef.current;
    if (!rockingGroup) {
      return;
    }
    const wobbleMeterFraction = useGameClientStore.getState().latestGameState?.cyrusStatus.wobbleMeterFraction ?? 0;
    const rockingAngleInRadians =
      (0.01 + wobbleMeterFraction * 0.05) * Math.sin(frameState.clock.elapsedTime * (7 + wobbleMeterFraction * 8));
    rockingGroup.rotation.z = rockingAngleInRadians;
  });
  return <group ref={rockingGroupRef}>{children}</group>;
}
