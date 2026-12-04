import { useFrame } from "@react-three/fiber";
import { memo } from "react";
import { RoomDressingModel } from "../models/RoomDressingModel.tsx";

/**
 * The apartment around the furniture: floors, walls (with the low "dollhouse cutaway"
 * south wall the follow camera looks over), windows and party decorations. Kept under
 * its milestone-2 name so GameScene doesn't change; the models themselves live in
 * ../models, and the loose items on the floor are drawn by LooseItems.tsx.
 */
export function ApartmentGreybox() {
  return (
    <group>
      <StaticRoomDressing />
      {import.meta.env.DEV && <DevelopmentRenderStatsReporter />}
    </group>
  );
}

/**
 * memo keeps parent re-renders from re-rendering the hundreds of static dressing meshes.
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
