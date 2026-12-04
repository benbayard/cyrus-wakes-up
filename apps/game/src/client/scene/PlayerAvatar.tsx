import type { PlayerRole } from "@cyrus/shared/game-rules";
import { forwardRef, useMemo } from "react";
import type { Group } from "three";
import { CyrusModel, type CyrusMood } from "../models/CyrusModel.tsx";
import { ParentModel } from "../models/ParentModel.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * The two characters (see models/ParentModel and models/CyrusModel), both facing -z.
 * Position and rotation of the outer group are set every frame by the movement loop in
 * GameScene through the ref; this component only picks the model and its pose.
 *
 * Carrying: GameScene draws a carried Cyrus at the parent's position, 0.9 m up. Here he
 * is nudged 0.3 m forward (local -z, the way the parent faces) so he sits in the
 * parent's outstretched arms instead of inside their chest.
 */
const carriedCyrusForwardOffsetInMetres = 0.3;

export const PlayerAvatar = forwardRef<Group, { readonly role: PlayerRole }>(function PlayerAvatar({ role }, avatarGroupRef) {
  // Each selector returns a primitive so the avatar only re-renders when that one thing changes.
  const isCyrusBeingCarried = useGameClientStore((state) => state.latestGameState?.cyrusStatus.isBeingCarried ?? false);
  const isCyrusCrying = useGameClientStore((state) => state.latestGameState?.cyrusStatus.isCrying ?? false);
  const doesCyrusHaveDirtyDiaper = useGameClientStore((state) => state.latestGameState?.cyrusStatus.hasDirtyDiaper ?? false);
  const isCyrusRoaring = useGameClientStore(
    (state) => (state.latestGameState?.cyrusStatus.gremlinRoarMillisecondsRemaining ?? 0) > 0,
  );
  const cyrusMood = useMemo<CyrusMood>(
    () => ({ isCrying: isCyrusCrying, hasDirtyDiaper: doesCyrusHaveDirtyDiaper, isRoaring: isCyrusRoaring }),
    [isCyrusCrying, doesCyrusHaveDirtyDiaper, isCyrusRoaring],
  );

  if (role === "parent") {
    return (
      <group ref={avatarGroupRef}>
        <ParentModel isCarryingCyrus={isCyrusBeingCarried} />
      </group>
    );
  }
  return (
    <group ref={avatarGroupRef}>
      <group position={[0, 0, isCyrusBeingCarried ? -carriedCyrusForwardOffsetInMetres : 0]}>
        <CyrusModel mood={cyrusMood} />
      </group>
    </group>
  );
});
