import { apartmentOuterBounds, apartmentRoomAreas } from "@cyrus/shared/apartment";
import type { ClutterItem } from "@cyrus/shared/game-rules";

/**
 * Milestone 2 "grey box": coloured floors per room, outer walls and starting clutter,
 * drawn straight from the shared apartment layout so the client and server always agree
 * on where the walls are. Real furniture models replace this in milestone 7.
 */

const wallHeightInMetres = 1.2;
const wallThicknessInMetres = 0.15;
const cutawayWallHeightInMetres = 0.25;

export function ApartmentGreybox({ clutterItems }: { readonly clutterItems: readonly ClutterItem[] }) {
  const { minimumCorner, maximumCorner } = apartmentOuterBounds;
  const apartmentWidth = maximumCorner.x - minimumCorner.x;
  const apartmentDepth = maximumCorner.z - minimumCorner.z;

  return (
    <group>
      {apartmentRoomAreas.map((roomArea) => {
        const roomWidth = roomArea.maximumCorner.x - roomArea.minimumCorner.x;
        const roomDepth = roomArea.maximumCorner.z - roomArea.minimumCorner.z;
        return (
          <mesh
            key={roomArea.roomIdentifier}
            rotation-x={-Math.PI / 2}
            position={[roomArea.minimumCorner.x + roomWidth / 2, 0, roomArea.minimumCorner.z + roomDepth / 2]}
            receiveShadow
          >
            <planeGeometry args={[roomWidth, roomDepth]} />
            <meshStandardMaterial color={roomArea.greyboxFloorColor} />
          </mesh>
        );
      })}

      {/* South wall: a low baseboard ("dollhouse cutaway"). The follow camera always looks
          north from behind the player, so a full-height wall here would block the view. */}
      <mesh position={[apartmentWidth / 2, cutawayWallHeightInMetres / 2, apartmentDepth + wallThicknessInMetres / 2]}>
        <boxGeometry args={[apartmentWidth, cutawayWallHeightInMetres, wallThicknessInMetres]} />
        <meshStandardMaterial color="#f3ede4" />
      </mesh>

      {/* The other three outer walls. */}
      {[
        { centre: [apartmentWidth / 2, -wallThicknessInMetres / 2], size: [apartmentWidth, wallThicknessInMetres] },
        { centre: [-wallThicknessInMetres / 2, apartmentDepth / 2], size: [wallThicknessInMetres, apartmentDepth] },
        {
          centre: [apartmentWidth + wallThicknessInMetres / 2, apartmentDepth / 2],
          size: [wallThicknessInMetres, apartmentDepth],
        },
      ].map((outerWall) => (
        <mesh
          key={outerWall.centre.join(",")}
          position={[outerWall.centre[0] ?? 0, wallHeightInMetres / 2, outerWall.centre[1] ?? 0]}
          castShadow
        >
          <boxGeometry args={[outerWall.size[0], wallHeightInMetres, outerWall.size[1]]} />
          <meshStandardMaterial color="#f3ede4" />
        </mesh>
      ))}

      {clutterItems
        .filter((clutterItem) => !clutterItem.isPutAway)
        .map((clutterItem) => (
          <mesh
            key={clutterItem.clutterItemIdentifier}
            position={[clutterItem.position.x, 0.12, clutterItem.position.z]}
            castShadow
          >
            <boxGeometry args={[0.35, 0.24, 0.35]} />
            <meshStandardMaterial color="#e46a4c" />
          </mesh>
        ))}
    </group>
  );
}
