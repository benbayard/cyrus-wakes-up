import {
  type FloorFootprint,
  getInteractiveObjectDefinition,
  type InteractiveObjectDefinition,
  interactiveObjectDefinitions,
} from "@cyrus/shared/apartment";
import type { GameState, InteractiveObjectState } from "@cyrus/shared/game-rules";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * Placeholder furniture and objects, drawn from the shared object list and coloured by
 * their current state. Simple boxes and balls until real models arrive in milestone 7;
 * the point for now is that every state change (drawer open, vase on the floor, crayon
 * gone) is visible to both players.
 */
export function FurnitureGreybox() {
  const objectStates = useGameClientStore((state) => state.latestGameState?.objectStates);
  const cyrusStatus = useGameClientStore((state) => state.latestGameState?.cyrusStatus);

  return (
    <group>
      {interactiveObjectDefinitions.map((objectDefinition) => (
        <InteractiveObjectModel
          key={objectDefinition.objectIdentifier}
          objectDefinition={objectDefinition}
          objectState={objectStates?.[objectDefinition.objectIdentifier]}
          allObjectStates={objectStates}
          climbingObjectIdentifier={cyrusStatus?.climbingObjectIdentifier ?? null}
        />
      ))}
    </group>
  );
}

function FootprintBox(props: {
  readonly footprint: FloorFootprint;
  readonly heightInMetres: number;
  readonly color: string;
  readonly offsetAlongZ?: number;
}) {
  const { footprint, heightInMetres, color, offsetAlongZ = 0 } = props;
  return (
    <mesh position={[footprint.centre.x, heightInMetres / 2, footprint.centre.z + offsetAlongZ]} castShadow receiveShadow>
      <boxGeometry args={[footprint.widthAlongX, heightInMetres, footprint.depthAlongZ]} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

function InteractiveObjectModel(props: {
  readonly objectDefinition: InteractiveObjectDefinition;
  readonly objectState: InteractiveObjectState | undefined;
  readonly allObjectStates: GameState["objectStates"] | undefined;
  readonly climbingObjectIdentifier: string | null;
}) {
  const { objectDefinition, objectState, allObjectStates, climbingObjectIdentifier } = props;

  switch (objectDefinition.objectKind) {
    case "solidFurniture":
    case "station":
      return (
        <FootprintBox
          footprint={objectDefinition.footprint}
          heightInMetres={objectDefinition.heightInMetres}
          color={objectDefinition.greyboxColor}
        />
      );

    case "climbable": {
      // A soft yellow glow on top while Cyrus is standing on it, so the parent spots trouble.
      const isCyrusOnIt = climbingObjectIdentifier === objectDefinition.objectIdentifier;
      return (
        <FootprintBox
          footprint={objectDefinition.footprint}
          heightInMetres={objectDefinition.heightInMetres}
          color={isCyrusOnIt ? "#f5c542" : objectDefinition.greyboxColor}
        />
      );
    }

    case "openable": {
      const isOpen = objectState?.objectKind === "openable" && objectState.isOpen;
      // Open drawers and cabinet doors stick out into the room (towards +z), bright so they're easy to notice.
      return (
        <FootprintBox
          footprint={objectDefinition.footprint}
          heightInMetres={objectDefinition.heightInMetres}
          color={isOpen ? "#ff8a3d" : objectDefinition.greyboxColor}
          offsetAlongZ={isOpen ? 0.3 : 0}
        />
      );
    }

    case "tippable": {
      if (objectState?.objectKind !== "tippable" || objectState.tippableStatus === "cleanedUp") {
        return null;
      }
      const isOnFloor = objectState.tippableStatus === "onFloor";
      const isBroken = isOnFloor && objectDefinition.breaksWhenItFalls;
      return (
        <mesh
          position={[
            objectDefinition.position.x,
            isOnFloor ? 0.06 : objectDefinition.restingHeightInMetres + 0.12,
            objectDefinition.position.z + (isOnFloor ? 0.6 : 0),
          ]}
          rotation={[0, 0, isOnFloor ? Math.PI / 2 : 0]}
          scale={isBroken ? [1.4, 0.4, 1.4] : [1, 1, 1]}
          castShadow
        >
          <boxGeometry args={[0.22, 0.24, 0.22]} />
          <meshStandardMaterial color={isBroken ? "#555555" : objectDefinition.greyboxColor} />
        </mesh>
      );
    }

    case "mouthable": {
      const isLyingAround = objectState?.objectKind === "mouthable" && objectState.mouthableStatus === "lyingAround";
      const hidingContainer = objectDefinition.hiddenInsideObjectIdentifier
        ? allObjectStates?.[objectDefinition.hiddenInsideObjectIdentifier]
        : undefined;
      const isHiddenAway = hidingContainer?.objectKind === "openable" && !hidingContainer.isOpen;
      if (!isLyingAround || isHiddenAway) {
        return null;
      }
      return (
        <mesh position={[objectDefinition.position.x, 0.07, objectDefinition.position.z]} castShadow>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial
            color={objectDefinition.greyboxColor}
            emissive={objectDefinition.greyboxColor}
            emissiveIntensity={0.25}
          />
        </mesh>
      );
    }
  }
}

/** How high Cyrus should be drawn: on top of the furniture he's climbing, otherwise on the floor. */
export function getCyrusStandingHeight(climbingObjectIdentifier: string | null): number {
  if (!climbingObjectIdentifier) {
    return 0;
  }
  const climbedObject = getInteractiveObjectDefinition(climbingObjectIdentifier);
  return climbedObject?.objectKind === "climbable" ? climbedObject.heightInMetres : 0;
}
