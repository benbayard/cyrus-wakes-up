import type { InteractiveObjectDefinition } from "@cyrus/shared/apartment";
import { useFrame } from "@react-three/fiber";
import type { ComponentType } from "react";
import { RingGeometry } from "three";
import { BathroomVanityModel } from "./BathroomVanityModel.tsx";
import { BookshelfModel } from "./BookshelfModel.tsx";
import { CerealBoxModel } from "./CerealBoxModel.tsx";
import { ChangingTableModel } from "./ChangingTableModel.tsx";
import { CoffeeTableModel } from "./CoffeeTableModel.tsx";
import { CouchModel } from "./CouchModel.tsx";
import { CrayonModel } from "./CrayonModel.tsx";
import { CribModel } from "./CribModel.tsx";
import { DishSpongeModel } from "./DishSpongeModel.tsx";
import { DogKibbleModel } from "./DogKibbleModel.tsx";
import { FrontDoorModel } from "./FrontDoorModel.tsx";
import { KitchenCounterModel } from "./KitchenCounterModel.tsx";
import {
  CuttingBoardStationModel,
  DishwasherStationModel,
  FridgeStationModel,
  KitchenSinkStationModel,
  StoveStationModel,
  TrashCanStationModel,
} from "./KitchenStationModels.tsx";
import { LaptopModel } from "./LaptopModel.tsx";
import {
  type ClimbableModelProps,
  gameplayHighlightColors,
  type OpenableModelProps,
  type TippableModelProps,
} from "./model-palette-and-definitions.ts";
import { NightLightModel } from "./NightLightModel.tsx";
import { OttomanModel } from "./OttomanModel.tsx";
import { SinkCabinetModel } from "./SinkCabinetModel.tsx";
import { SockModel } from "./SockModel.tsx";
import { ToiletModel } from "./ToiletModel.tsx";
import { ToothpasteModel } from "./ToothpasteModel.tsx";
import { ToyBoxModel } from "./ToyBoxModel.tsx";
import { getCachedGeometry, getToyMaterial, ToyBall, ToyBlock } from "./toy-primitives.tsx";
import { UtensilDrawerModel } from "./UtensilDrawerModel.tsx";
import { VaseModel } from "./VaseModel.tsx";
import { WorkDeskModel } from "./WorkDeskModel.tsx";

/**
 * Which model draws which interactive object, by identifier, grouped by kind (each kind
 * has its own state props). Adding a model for a new object is one line here; an object
 * without an entry still gets a tidy toy-style stand-in built from its footprint and
 * colour (see the Generic… models below), so new stations or furniture added to the
 * shared list show up straight away and never crash the scene.
 */
export const climbableModelsByIdentifier: Readonly<Record<string, ComponentType<ClimbableModelProps>>> = {
  livingRoomCouch: CouchModel,
  livingRoomOttoman: OttomanModel,
  nurseryToyBox: ToyBoxModel,
};
export const openableModelsByIdentifier: Readonly<Record<string, ComponentType<OpenableModelProps>>> = {
  kitchenUtensilDrawer: UtensilDrawerModel,
  kitchenSinkCabinet: SinkCabinetModel,
  bathroomToiletLid: ToiletModel,
  bathroomVanityCabinet: BathroomVanityModel,
};
export const tippableModelsByIdentifier: Readonly<Record<string, ComponentType<TippableModelProps>>> = {
  livingRoomLaptop: LaptopModel,
  livingRoomVase: VaseModel,
  kitchenCerealBox: CerealBoxModel,
  nurseryNightLight: NightLightModel,
};
export const mouthableModelsByIdentifier: Readonly<Record<string, ComponentType>> = {
  livingRoomCrayon: CrayonModel,
  kitchenDishSponge: DishSpongeModel,
  kitchenDogKibble: DogKibbleModel,
  hallwaySock: SockModel,
  bathroomToothpaste: ToothpasteModel,
};
/** Solid furniture and stations: no state of their own to show. */
export const staticFurnitureModelsByIdentifier: Readonly<Record<string, ComponentType>> = {
  livingRoomCoffeeTable: CoffeeTableModel,
  livingRoomBookshelf: BookshelfModel,
  kitchenCounter: KitchenCounterModel,
  nurseryCrib: CribModel,
  nurseryChangingTable: ChangingTableModel,
  kitchenFridge: FridgeStationModel,
  kitchenDishwasher: DishwasherStationModel,
  kitchenSink: KitchenSinkStationModel,
  kitchenCuttingBoard: CuttingBoardStationModel,
  kitchenStove: StoveStationModel,
  kitchenTrashCan: TrashCanStationModel,
  hallwayFrontDoor: FrontDoorModel,
  livingRoomWorkDesk: WorkDeskModel,
};

// ── Stand-ins for objects that don't have their own model yet ─────────────────

type FootprintObjectDefinition = Extract<InteractiveObjectDefinition, { footprint: unknown }>;

/** A rounded block filling the footprint, in the object's greybox colour, with a lighter top. */
export function GenericFootprintFurnitureModel(props: {
  readonly objectDefinition: FootprintObjectDefinition;
  readonly topHighlightColor?: string;
}) {
  const { footprint, heightInMetres, greyboxColor } = props.objectDefinition;
  const topSlabThickness = Math.min(0.05, heightInMetres / 4);
  return (
    <group>
      <ToyBlock
        size={[footprint.widthAlongX, heightInMetres - topSlabThickness, footprint.depthAlongZ]}
        cornerRadius={0.03}
        position={[0, (heightInMetres - topSlabThickness) / 2, 0]}
        color={greyboxColor}
        castShadow
        receiveShadow
      />
      <ToyBlock
        size={[footprint.widthAlongX + 0.02, topSlabThickness, footprint.depthAlongZ + 0.02]}
        cornerRadius={0.01}
        position={[0, heightInMetres - topSlabThickness / 2, 0]}
        color={props.topHighlightColor ?? "#ffffff"}
        {...(props.topHighlightColor ? { glowColor: props.topHighlightColor, glowStrength: 0.45 } : {})}
        receiveShadow
      />
    </group>
  );
}

/** An openable stand-in: the generic block, plus an orange panel pushed out in front when open. */
export function GenericOpenableModel(props: { readonly objectDefinition: FootprintObjectDefinition; readonly isOpen: boolean }) {
  const { footprint, heightInMetres } = props.objectDefinition;
  return (
    <group>
      <GenericFootprintFurnitureModel objectDefinition={props.objectDefinition} />
      {props.isOpen && (
        <ToyBlock
          size={[footprint.widthAlongX * 0.9, heightInMetres * 0.8, 0.03]}
          position={[0, heightInMetres / 2, footprint.depthAlongZ / 2 + 0.25]}
          color={gameplayHighlightColors.openedByCyrus}
          glowColor={gameplayHighlightColors.openedByCyrus}
          glowStrength={gameplayHighlightColors.openedByCyrusGlowStrength}
        />
      )}
    </group>
  );
}

export function GenericTippableModel(props: {
  readonly color: string;
  readonly isKnockedOntoFloor: boolean;
  readonly breaksWhenItFalls: boolean;
}) {
  if (props.isKnockedOntoFloor) {
    return props.breaksWhenItFalls ? (
      <group>
        {[0, 1.3, 2.6, 3.9, 5.2].map((scatterAngle) => (
          <ToyBlock
            key={scatterAngle}
            size={[0.06, 0.02, 0.05]}
            position={[Math.cos(scatterAngle) * 0.12, 0.01, Math.sin(scatterAngle) * 0.12]}
            rotation={[0, scatterAngle, 0]}
            color={props.color}
          />
        ))}
      </group>
    ) : (
      <ToyBlock size={[0.22, 0.2, 0.2]} cornerRadius={0.03} position={[0, 0.1, 0]} rotation={[0, 0.4, 0]} color={props.color} />
    );
  }
  return <ToyBlock size={[0.2, 0.22, 0.2]} cornerRadius={0.03} position={[0, 0.11, 0]} color={props.color} castShadow />;
}

export function GenericMouthableModel({ color }: { readonly color: string }) {
  return <ToyBall radius={0.06} position={[0, 0.06, 0]} color={color} />;
}

// ── The warning ring under mouthables ─────────────────────────────────────────

const mouthableWarningRingGeometry = getCachedGeometry("mouthableWarningRing", () => new RingGeometry(0.13, 0.18, 24));
const mouthableWarningRingMaterial = getToyMaterial({
  color: gameplayHighlightColors.mouthableWarningRing,
  glowColor: gameplayHighlightColors.mouthableWarningRing,
  glowStrength: 0.8,
  opacity: 0.7,
  isDoubleSided: true,
});

/**
 * A soft glowing ring on the floor under every small thing Cyrus could put in his
 * mouth. Socks and crayons are tiny from the parent's camera; the gently pulsing ring
 * says "something here" without being as loud as the orange "opened" highlight.
 * All rings share one material, so the pulse costs one opacity write per ring per frame.
 */
export function MouthableWarningRing() {
  useFrame((frameState) => {
    mouthableWarningRingMaterial.opacity = 0.45 + Math.sin(frameState.clock.elapsedTime * 3) * 0.25;
  });
  return (
    <mesh
      geometry={mouthableWarningRingGeometry}
      material={mouthableWarningRingMaterial}
      position={[0, 0.006, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={1}
    />
  );
}

// ── One function to draw any object in its local space ────────────────────────

/** The state a model shows, in model terms (the gallery sets it directly; the game derives it from GameState). */
export interface InteractiveObjectVisualState {
  readonly isOpen: boolean;
  readonly isKnockedOntoFloor: boolean;
  readonly isCyrusClimbingOnIt: boolean;
}

/**
 * Draws an object's model around its own origin (footprint centre on the floor, or for
 * tippables the spot they're resting on / landed at). Placing it in the apartment and
 * hiding it (cleaned up, eaten, tucked in a closed cupboard) is the caller's job.
 */
export function InteractiveObjectLocalModel(props: {
  readonly objectDefinition: InteractiveObjectDefinition;
  readonly visualState: InteractiveObjectVisualState;
}) {
  const { objectDefinition, visualState } = props;
  const objectIdentifier = objectDefinition.objectIdentifier;
  switch (objectDefinition.objectKind) {
    case "climbable": {
      const ClimbableModel = climbableModelsByIdentifier[objectIdentifier];
      return ClimbableModel ? (
        <ClimbableModel isCyrusClimbingOnIt={visualState.isCyrusClimbingOnIt} />
      ) : (
        <GenericFootprintFurnitureModel
          objectDefinition={objectDefinition}
          {...(visualState.isCyrusClimbingOnIt ? { topHighlightColor: gameplayHighlightColors.cyrusIsClimbingHere } : {})}
        />
      );
    }
    case "openable": {
      const OpenableModel = openableModelsByIdentifier[objectIdentifier];
      return OpenableModel ? (
        <OpenableModel isOpen={visualState.isOpen} />
      ) : (
        <GenericOpenableModel objectDefinition={objectDefinition} isOpen={visualState.isOpen} />
      );
    }
    case "tippable": {
      const TippableModel = tippableModelsByIdentifier[objectIdentifier];
      return TippableModel ? (
        <TippableModel isKnockedOntoFloor={visualState.isKnockedOntoFloor} />
      ) : (
        <GenericTippableModel
          color={objectDefinition.greyboxColor}
          isKnockedOntoFloor={visualState.isKnockedOntoFloor}
          breaksWhenItFalls={objectDefinition.breaksWhenItFalls}
        />
      );
    }
    case "mouthable": {
      const MouthableModel = mouthableModelsByIdentifier[objectIdentifier];
      return MouthableModel ? <MouthableModel /> : <GenericMouthableModel color={objectDefinition.greyboxColor} />;
    }
    case "solidFurniture":
    case "station": {
      const StaticFurnitureModel = staticFurnitureModelsByIdentifier[objectIdentifier];
      return StaticFurnitureModel ? (
        <StaticFurnitureModel />
      ) : (
        <GenericFootprintFurnitureModel objectDefinition={objectDefinition} />
      );
    }
  }
}
