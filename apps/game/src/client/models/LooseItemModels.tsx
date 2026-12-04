import { getLooseItemDefinition } from "@cyrus/shared/apartment";
import type { ComponentType } from "react";
import { clutterModelsByLooseItemIdentifier } from "./ClutterModels.tsx";
import { CrayonModel } from "./CrayonModel.tsx";
import { DishSpongeModel } from "./DishSpongeModel.tsx";
import { DogKibbleModel } from "./DogKibbleModel.tsx";
import { SockModel } from "./SockModel.tsx";
import { ToothpasteModel } from "./ToothpasteModel.tsx";
import { ToyBall } from "./toy-primitives.tsx";

/**
 * One model per loose item (see the shared loose-items list): the small dangerous ones
 * (crayon, sock…) and the bigger clutter piles (laundry, dishes…). Each model is drawn
 * around its own origin on the floor; the scene decides whether it's on the floor, in the
 * parent's hands or in Cyrus's, and scales it to fit.
 */
const looseItemModelsByIdentifier: Readonly<Record<string, ComponentType>> = {
  livingRoomCrayon: CrayonModel,
  kitchenDishSponge: DishSpongeModel,
  kitchenDogKibble: DogKibbleModel,
  hallwaySock: SockModel,
  bathroomToothpaste: ToothpasteModel,
  ...clutterModelsByLooseItemIdentifier,
};

/**
 * Draws one loose item by identifier. Anything added to the shared list before it gets a
 * model shows as a ball in its greybox colour.
 */
export function LooseItemModel({ looseItemIdentifier }: { readonly looseItemIdentifier: string }) {
  const RegisteredModel = looseItemModelsByIdentifier[looseItemIdentifier];
  if (RegisteredModel) {
    return <RegisteredModel />;
  }
  const fallbackColor = getLooseItemDefinition(looseItemIdentifier)?.greyboxColor ?? "#cccccc";
  return <ToyBall radius={0.06} position={[0, 0.06, 0]} color={fallbackColor} />;
}

/**
 * How much to shrink an item when someone is holding it. The clutter piles are drawn as
 * a 0.45 m spread on the floor; in a pair of hands they read better at about half that.
 * Small mouthable things stay life-size.
 */
export function getLooseItemScaleWhenHeld(looseItemIdentifier: string): number {
  return getLooseItemDefinition(looseItemIdentifier)?.cyrusCanPutItInHisMouth === false ? 0.55 : 1;
}
