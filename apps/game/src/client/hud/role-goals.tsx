import type { PlayerRole } from "@cyrus/shared/game-rules";
import { GoalRow } from "../ui/index.ts";

/** "How to win" for each role: on the role intro card and under "How to play" in the in-game menu. */
export function RoleGoals({ playerRole }: { readonly playerRole: PlayerRole }) {
  return playerRole === "parent" ? (
    <>
      <GoalRow icon="bandage" tone="danger" title="Keep Cyrus safe" detail="Take things off him before he swallows them." />
      <GoalRow
        icon="heart"
        tone="good"
        title="Chores keep you sane"
        detail="+10 sanity when done, −10 if missed. 0 = you lose."
      />
      <GoalRow icon="broom" tone="gold" title="Mess is dangerous" detail="Cyrus slips on anything left out. Carry it home." />
    </>
  ) : (
    <>
      <GoalRow icon="bandage" tone="danger" title="Get three boo-boos" detail="Chew crayons, climb the couch, slide in mess." />
      <GoalRow icon="tear" tone="parent" title="Wear them down" detail="Cry, fill your diaper, spread toys everywhere." />
      <GoalRow icon="moon" tone="gold" title="Beat the nap" detail="If you're safe at nap time, the parent wins." />
    </>
  );
}
