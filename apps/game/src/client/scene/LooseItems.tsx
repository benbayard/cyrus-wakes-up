import { getLooseItemDefinition } from "@cyrus/shared/apartment";
import type { LooseItemState } from "@cyrus/shared/game-rules";
import { useFrame } from "@react-three/fiber";
import { memo, useRef } from "react";
import type { Group } from "three";
import { BakedStaticModel } from "../models/BakedStaticModel.tsx";
import { MouthableWarningRing } from "../models/interactive-object-models.tsx";
import { getLooseItemScaleWhenHeld, LooseItemModel } from "../models/LooseItemModels.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { HighlightOutline } from "./HighlightOutline.tsx";

/**
 * Loose items lying on the floor (see the shared loose-items list). Items in someone's
 * hands are drawn by that character (see HeldLooseItem); put-away and eaten ones aren't drawn.
 * Things Cyrus could put in his mouth get the pulsing warning ring underneath.
 */

/** Shared empty list so the store selector returns the same value until the first game state arrives. */
const noLooseItemsYet: readonly LooseItemState[] = [];

export function LooseItemsOnTheFloor() {
  const looseItems = useGameClientStore((state) => state.latestGameState?.looseItems ?? noLooseItemsYet);
  return (
    <group>
      {looseItems.map((looseItem) =>
        looseItem.whereabouts.kind === "onFloor" ? (
          <LooseItemOnTheFloor
            key={looseItem.looseItemIdentifier}
            looseItemIdentifier={looseItem.looseItemIdentifier}
            positionAlongX={looseItem.whereabouts.position.x}
            positionAlongZ={looseItem.whereabouts.position.z}
          />
        ) : null,
      )}
    </group>
  );
}

/** Memoised on plain values, so the 10-a-second game-state ticks don't re-render items that didn't move. */
const LooseItemOnTheFloor = memo(function LooseItemOnTheFloor(props: {
  readonly looseItemIdentifier: string;
  readonly positionAlongX: number;
  readonly positionAlongZ: number;
}) {
  const isMouthable = getLooseItemDefinition(props.looseItemIdentifier)?.cyrusCanPutItInHisMouth ?? false;
  return (
    <group position={[props.positionAlongX, 0, props.positionAlongZ]}>
      {isMouthable && <MouthableWarningRing />}
      <HighlightOutline highlightKey={`looseItem:${props.looseItemIdentifier}`}>
        <BakedStaticModel bakeKey={props.looseItemIdentifier}>
          <LooseItemModel looseItemIdentifier={props.looseItemIdentifier} />
        </BakedStaticModel>
      </HighlightOutline>
    </group>
  );
});

/**
 * A loose item in a character's hands, drawn in that character's local space (they face
 * -z). `isBeingChewed` lifts it to Cyrus's mouth and jiggles it, so the parent can tell
 * "he's grabbing it" from "it's in his mouth" at a glance.
 */
export function HeldLooseItem(props: {
  readonly looseItemIdentifier: string;
  readonly localPosition: readonly [number, number, number];
  readonly isBeingChewed?: boolean;
}) {
  const { looseItemIdentifier, localPosition, isBeingChewed = false } = props;
  const chewingJiggleRef = useRef<Group>(null);

  useFrame((frameState) => {
    const jiggleGroup = chewingJiggleRef.current;
    if (!jiggleGroup) {
      return;
    }
    const secondsElapsed = frameState.clock.elapsedTime;
    jiggleGroup.rotation.z = isBeingChewed ? Math.sin(secondsElapsed * 22) * 0.25 : 0;
    jiggleGroup.position.y = isBeingChewed ? Math.abs(Math.sin(secondsElapsed * 11)) * 0.02 : 0;
  });

  return (
    <group position={[localPosition[0], localPosition[1], localPosition[2]]}>
      <group ref={chewingJiggleRef} scale={getLooseItemScaleWhenHeld(looseItemIdentifier)}>
        <LooseItemModel looseItemIdentifier={looseItemIdentifier} />
      </group>
    </group>
  );
}
