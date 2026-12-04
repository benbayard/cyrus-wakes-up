import { getLooseItemDefinition } from "@cyrus/shared/apartment";
import { ApartmentShellModel } from "./ApartmentShellModel.tsx";
import { BakedStaticModel } from "./BakedStaticModel.tsx";
import { BirthdayBalloonBunchesModel, BirthdayBannerAndCakeModel } from "./BirthdayDecorationsModel.tsx";
import { DogBowlModel } from "./ClutterModels.tsx";
import { LivingRoomRugModel } from "./LivingRoomRugModel.tsx";
import { requireTippableDefinition } from "./model-palette-and-definitions.ts";
import { NightLightSideTableModel } from "./NightLightModel.tsx";

/**
 * Everything in the apartment that isn't gameplay: the building, the rug, party
 * decorations, the side table the night light stands on and the dog's water bowl next
 * to the spilled kibble. Static, so it never re-renders during a round.
 */
const nightLightDefinition = requireTippableDefinition("nurseryNightLight");
/** The water bowl sits beside where the spilled dog kibble starts each round. */
const dogKibbleStartingSpot = (() => {
  const startsOut = getLooseItemDefinition("kitchenDogKibble")?.startsOut;
  if (startsOut?.where !== "onFloor") {
    throw new Error('Room dressing expects "kitchenDogKibble" to start on the floor in the shared loose-items list');
  }
  return startsOut.position;
})();

export function RoomDressingModel() {
  return (
    <group>
      {/* Everything static is baked into a few merged meshes; only the balloons stay live (they sway). */}
      <BakedStaticModel bakeKey="roomDressing">
        <ApartmentShellModel />
        <LivingRoomRugModel />
        <BirthdayBannerAndCakeModel />
        <group position={[nightLightDefinition.position.x, 0, nightLightDefinition.position.z]}>
          <NightLightSideTableModel />
        </group>
        <group position={[dogKibbleStartingSpot.x + 0.4, 0, dogKibbleStartingSpot.z + 0.35]}>
          <DogBowlModel contents="water" />
        </group>
      </BakedStaticModel>
      <BirthdayBalloonBunchesModel />
    </group>
  );
}
