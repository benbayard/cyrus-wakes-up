import type { PlayerRole } from "@cyrus/shared/game-rules";
import { GoalRow } from "../ui/index.ts";

/** "How to win" for each role: on the role intro card and under "How to play" in the in-game menu. */
export function RoleGoals({ playerRole }: { readonly playerRole: PlayerRole }) {
  return playerRole === "parent" ? (
    <>
      <GoalRow icon="bandage" tone="danger" title="Keep Cyrus safe" detail="Three boo-boos and you lose." />
      <GoalRow icon="heart" tone="good" title="Keep your cool" detail="Crying and stinky diapers drain your morale." />
      <GoalRow icon="sparkle" tone="gold" title="Do the chores" detail="Finish on time to earn baby-proofing power-ups." />
    </>
  ) : (
    <>
      <GoalRow icon="bandage" tone="danger" title="Get three boo-boos" detail="Climb things, eat things, pull things over." />
      <GoalRow icon="tear" tone="parent" title="Wear them down" detail="Cry and fill your diaper to drain their morale." />
      <GoalRow icon="moon" tone="gold" title="Beat the nap" detail="If you're safe at nap time, the parent wins." />
    </>
  );
}
