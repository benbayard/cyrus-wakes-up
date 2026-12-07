import { ApartmentShellModel } from "./ApartmentShellModel.tsx";
import { BakedStaticModel } from "./BakedStaticModel.tsx";
import { BirthdayBalloonBunchesModel, BirthdayBannerAndCakeModel } from "./BirthdayDecorationsModel.tsx";
import { DogBowlModel } from "./ClutterModels.tsx";
import { InteriorWallsModel } from "./InteriorWallsModel.tsx";
import { LivingRoomRugModel } from "./LivingRoomRugModel.tsx";
import { requireTippableDefinition } from "./model-palette-and-definitions.ts";
import { NightLightSideTableModel } from "./NightLightModel.tsx";

/**
 * Everything in the apartment that isn't gameplay: the building, the rug, party
 * decorations, the side table the night light stands on and the dog's water bowl. Static, so it never re-renders during a round.
 */
const nightLightDefinition = requireTippableDefinition("nurseryNightLight");
/** The dog's water bowl, tucked in the kitchen's south-east corner (the spilled kibble lands somewhere new each round). */
const dogWaterBowlSpot = { x: 11.55, z: 4.6 };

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
        <group position={[dogWaterBowlSpot.x, 0, dogWaterBowlSpot.z]}>
          <DogBowlModel contents="water" />
        </group>
      </BakedStaticModel>
      <BirthdayBalloonBunchesModel />
      {/* Not baked: each wall between rooms fades on its own when it's in the camera's way. */}
      <InteriorWallsModel />
    </group>
  );
}
