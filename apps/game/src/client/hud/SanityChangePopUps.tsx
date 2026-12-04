import { describeSanityChange, type SanityChangeView } from "@cyrus/shared/hud-view";
import { useEffect, useRef, useState } from "react";
import { useGameClientStore } from "../state/game-client-store.ts";
import { SanityChangePopUp } from "../ui/index.ts";

/** Each pop-up floats for this long (matches the CSS animation), then is removed. */
const popUpLifetimeInMilliseconds = 1_800;
/** Never more than this many stacked at once; the oldest goes first. */
const maximumPopUpsShown = 3;

interface ShownPopUp extends SanityChangeView {
  readonly popUpKey: number;
}

/**
 * Watches the parent's sanity between snapshots and floats "+10 Chore done" /
 * "−10 Chore missed" under the sanity bar whenever it jumps, so every big change has a reason.
 */
export function SanityChangePopUps() {
  const [shownPopUps, setShownPopUps] = useState<readonly ShownPopUp[]>([]);
  const nextPopUpKeyRef = useRef(1);

  useEffect(
    () =>
      useGameClientStore.subscribe((nextState, previousState) => {
        const previousGameState = previousState.latestGameState;
        const nextGameState = nextState.latestGameState;
        if (!previousGameState || !nextGameState || previousGameState === nextGameState) {
          return;
        }
        const sanityChange = describeSanityChange(previousGameState, nextGameState);
        if (!sanityChange) {
          return;
        }
        const popUpKey = nextPopUpKeyRef.current;
        nextPopUpKeyRef.current += 1;
        setShownPopUps((currentPopUps) => [...currentPopUps, { ...sanityChange, popUpKey }].slice(-maximumPopUpsShown));
        window.setTimeout(() => {
          setShownPopUps((currentPopUps) => currentPopUps.filter((shownPopUp) => shownPopUp.popUpKey !== popUpKey));
        }, popUpLifetimeInMilliseconds);
      }),
    [],
  );

  return (
    <div className="ui-sanity-change-pop-up-stack">
      {shownPopUps.map((shownPopUp) => (
        <SanityChangePopUp
          key={shownPopUp.popUpKey}
          amountText={shownPopUp.amountText}
          reasonText={shownPopUp.reasonText}
          isGain={shownPopUp.isGain}
        />
      ))}
    </div>
  );
}
