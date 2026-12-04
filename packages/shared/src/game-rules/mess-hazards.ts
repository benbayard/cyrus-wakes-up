import { type FloorPosition, getInteractiveObjectDefinition, getLooseItemDefinition } from "../apartment/index.ts";
import { addRecentHappening, type GameState } from "./game-state.ts";
import { getLooseItemDisplayName } from "./loose-item-rules.ts";
import { recordBooBoo } from "./round-rules.ts";
import { gameTuning } from "./tuning.ts";

/**
 * Mess is a hazard. Anything lying on the floor (toys, laundry, dishes, shoes, a knocked-over
 * vase) is somewhere Cyrus can choose to slide about in. Once he starts, he's stuck there
 * while a slip meter fills, and a full meter is a boo-boo. The parent can scoop him up first,
 * or clear the mess out from under him. That's why tidying matters: every mess left out is a
 * boo-boo waiting to happen.
 *
 * Small things he could eat aren't slid on (his button grabs those instead), so each mess
 * means one thing on his button.
 */

export interface MessOnTheFloor {
  /** "looseItem:<identifier>" or "object:<identifier>" (see SlippingOnMess). */
  readonly messKey: string;
  readonly displayName: string;
  readonly position: FloorPosition;
  /** Broken things (the vase, the laptop) are quicker to hurt yourself on. */
  readonly isBroken: boolean;
}

/** Every mess on the floor Cyrus could slide in: bigger loose items, and anything knocked off a surface. */
export function listMessesOnTheFloor(gameState: GameState): MessOnTheFloor[] {
  const messes: MessOnTheFloor[] = [];
  for (const looseItem of gameState.looseItems) {
    if (
      looseItem.whereabouts.kind === "onFloor" &&
      getLooseItemDefinition(looseItem.looseItemIdentifier)?.cyrusCanPutItInHisMouth === false
    ) {
      messes.push({
        messKey: `looseItem:${looseItem.looseItemIdentifier}`,
        displayName: getLooseItemDisplayName(looseItem.looseItemIdentifier),
        position: looseItem.whereabouts.position,
        isBroken: false,
      });
    }
  }
  for (const [objectIdentifier, objectState] of Object.entries(gameState.objectStates)) {
    const objectDefinition = getInteractiveObjectDefinition(objectIdentifier);
    if (
      objectState.objectKind === "tippable" &&
      objectState.tippableStatus === "onFloor" &&
      objectDefinition?.objectKind === "tippable"
    ) {
      messes.push({
        messKey: `object:${objectIdentifier}`,
        displayName: objectDefinition.displayName,
        position: objectDefinition.position,
        isBroken: objectDefinition.breaksWhenItFalls,
      });
    }
  }
  return messes;
}

export function findMessOnTheFloor(gameState: GameState, messKey: string): MessOnTheFloor | undefined {
  return listMessesOnTheFloor(gameState).find((mess) => mess.messKey === messKey);
}

export function startSlidingInMess(gameState: GameState, messKey: string): GameState {
  const mess = findMessOnTheFloor(gameState, messKey);
  if (!mess) {
    return gameState;
  }
  return addRecentHappening(
    { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, slippingOnMess: { messKey, slipMeterFraction: 0 } } },
    `Cyrus is sliding about in the ${mess.displayName}!`,
  );
}

/**
 * Fills the slip meter while Cyrus slides about. If the mess is gone (the parent picked it
 * up from under him) he's safe again; a full meter is a tumble and a boo-boo.
 */
export function advanceSlipMeter(gameState: GameState, elapsedMilliseconds: number): GameState {
  const slippingOnMess = gameState.cyrusStatus.slippingOnMess;
  if (slippingOnMess === null) {
    return gameState;
  }
  const mess = findMessOnTheFloor(gameState, slippingOnMess.messKey);
  if (!mess) {
    return { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, slippingOnMess: null } };
  }
  const fillDurationInMilliseconds = mess.isBroken
    ? gameTuning.brokenMessSlipMeterFillDurationInMilliseconds
    : gameTuning.slipMeterFillDurationInMilliseconds;
  const slipMeterFraction = slippingOnMess.slipMeterFraction + elapsedMilliseconds / fillDurationInMilliseconds;
  if (slipMeterFraction < 1) {
    return { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, slippingOnMess: { ...slippingOnMess, slipMeterFraction } } };
  }
  return recordBooBoo(
    addRecentHappening(
      { ...gameState, cyrusStatus: { ...gameState.cyrusStatus, slippingOnMess: null } },
      `Cyrus slipped on the ${mess.displayName}. Boo-boo!`,
    ),
  );
}
