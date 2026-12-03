import type { PlayerRole } from "@cyrus/shared/game-rules";
import { forwardRef } from "react";
import type { Group } from "three";

/**
 * Placeholder characters until real models arrive: a tall blue capsule for the parent
 * and a small round orange Cyrus, each with a "nose" so you can see which way they face.
 * Position and rotation are set every frame by the movement loop through the ref.
 */
export const PlayerAvatar = forwardRef<Group, { readonly role: PlayerRole }>(function PlayerAvatar({ role }, avatarGroupRef) {
  if (role === "parent") {
    return (
      <group ref={avatarGroupRef}>
        <mesh position={[0, 0.85, 0]} castShadow>
          <capsuleGeometry args={[0.25, 1.1, 6, 12]} />
          <meshStandardMaterial color="#4f7cd6" />
        </mesh>
        <mesh position={[0, 1.45, -0.25]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial color="#f2c9a0" />
        </mesh>
      </group>
    );
  }
  return (
    <group ref={avatarGroupRef}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <sphereGeometry args={[0.28, 20, 20]} />
        <meshStandardMaterial color="#f29a3a" />
      </mesh>
      <mesh position={[0, 0.34, -0.27]}>
        <sphereGeometry args={[0.06, 12, 12]} />
        <meshStandardMaterial color="#f2c9a0" />
      </mesh>
    </group>
  );
});
