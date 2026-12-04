import type { ClutterItem } from "@cyrus/shared/game-rules";
import { useFrame } from "@react-three/fiber";
import { memo } from "react";
import { BakedStaticModel } from "../models/BakedStaticModel.tsx";
import { getClutterModel } from "../models/ClutterModels.tsx";
import { RoomDressingModel } from "../models/RoomDressingModel.tsx";

/**
 * The apartment around the furniture: floors, walls (with the low "dollhouse cutaway"
 * south wall the follow camera looks over), windows, party decorations and the clutter
 * still waiting to be tidied up. Kept under its milestone-2 name so GameScene doesn't
 * change; the models themselves live in ../models.
 */
export function ApartmentGreybox({ clutterItems }: { readonly clutterItems: readonly ClutterItem[] }) {
  return (
    <group>
      <StaticRoomDressing />
      {clutterItems
        .filter((clutterItem) => !clutterItem.isPutAway)
        .map((clutterItem) => {
          const ClutterModel = getClutterModel(clutterItem.clutterItemIdentifier);
          return (
            <group key={clutterItem.clutterItemIdentifier} position={[clutterItem.position.x, 0, clutterItem.position.z]}>
              <BakedStaticModel bakeKey={clutterItem.clutterItemIdentifier}>
                <ClutterModel />
              </BakedStaticModel>
            </group>
          );
        })}
      {import.meta.env.DEV && <DevelopmentRenderStatsReporter />}
    </group>
  );
}

/**
 * Game-state updates arrive many times a second with a fresh clutter list, which
 * re-renders this component; memo keeps that from re-rendering the hundreds of static
 * dressing meshes along with it.
 */
const StaticRoomDressing = memo(RoomDressingModel);

declare global {
  interface Window {
    /** Dev builds only: what the last frame cost, for checking the low-poly budget from tests or the console. */
    __cyrusRenderStats?: { triangles: number; drawCalls: number };
  }
}

/** Copies the renderer's per-frame counters onto `window` in development, without allocating per frame. */
function DevelopmentRenderStatsReporter() {
  useFrame((frameState) => {
    if (!window.__cyrusRenderStats) {
      window.__cyrusRenderStats = { triangles: 0, drawCalls: 0 };
    }
    const renderStats = window.__cyrusRenderStats;
    renderStats.triangles = frameState.gl.info.render.triangles;
    renderStats.drawCalls = frameState.gl.info.render.calls;
  });
  return null;
}
