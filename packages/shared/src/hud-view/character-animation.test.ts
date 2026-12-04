import { describe, expect, it } from "vitest";
import {
  advanceGameClock,
  applyInteraction,
  createInitialGameState,
  type GameState,
  gameTuning,
  type InteractionAction,
  type PlayerRole,
  startRound,
} from "../game-rules/index.ts";
import { describeCyrusHeldActivity, describeParentHeldActivity, detectCharacterQuickActions } from "./index.ts";

/** Awake, with only a crayon on the floor and no chores arriving, players placed as given. */
function createAwakeState(positions: GameState["playerPositions"]): GameState {
  const awakeState = advanceGameClock(
    startRound(createInitialGameState({ randomSeed: 3 })),
    gameTuning.tidyUpRushDurationInMilliseconds,
  );
  return {
    ...awakeState,
    playerPositions: positions,
    millisecondsUntilNextTicket: 999_999,
    looseItems: [{ looseItemIdentifier: "livingRoomCrayon", whereabouts: { kind: "onFloor", position: { x: 3.4, z: 4.3 } } }],
  };
}

function doInteraction(gameState: GameState, role: PlayerRole, action: InteractionAction, targetIdentifier: string | null) {
  const result = applyInteraction(gameState, role, { action, targetIdentifier });
  expect(result.wasApplied, `${role} ${action}`).toBe(true);
  return result.gameState;
}

const besideTheCrayon = { x: 3.4, z: 4.6 };
const farAway = { x: 10, z: 8 };

describe("held activities", () => {
  it("the parent chops at the cutting board, facing it", () => {
    const awakeState = createAwakeState({ parent: { x: 10.1, z: 1.0 }, cyrus: farAway });
    const choppingState: GameState = {
      ...awakeState,
      taskTickets: [
        {
          ticketNumber: 7,
          taskType: "chopVegetables",
          completedStepCount: 1,
          millisecondsRemaining: 20_000,
          rewardPowerUp: "pacifier",
        },
      ],
      parentStatus: {
        ...awakeState.parentStatus,
        heldInteraction: { action: "doTaskStep", targetIdentifier: "7", millisecondsHeld: 100, millisecondsRequired: 2_000 },
      },
    };
    expect(describeParentHeldActivity(choppingState)).toEqual({
      activity: "chopping",
      facePosition: { x: 10.1, z: 0.35 },
    });
  });

  it("Cyrus chews with his whole face, and nothing is held when nothing is happening", () => {
    const awakeState = createAwakeState({ parent: farAway, cyrus: besideTheCrayon });
    expect(describeParentHeldActivity(awakeState)).toBeNull();
    expect(describeCyrusHeldActivity(awakeState)).toBeNull();
    const grabbingState = doInteraction(awakeState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    expect(describeCyrusHeldActivity(grabbingState)?.activity).toBe("grabbing");
    const chewingState = advanceGameClock(grabbingState, gameTuning.cyrusGrabDurationInMilliseconds + 100);
    expect(describeCyrusHeldActivity(chewingState)?.activity).toBe("chewing");
  });
});

describe("quick actions", () => {
  it("picking something up off the floor is a crouch towards it; putting it away is a lean towards its home", () => {
    const awakeState = createAwakeState({ parent: besideTheCrayon, cyrus: farAway });
    const carryingState = doInteraction(awakeState, "parent", "pickUpLooseItem", "livingRoomCrayon");
    expect(detectCharacterQuickActions(awakeState, carryingState)).toEqual([
      { role: "parent", action: "crouchAndPickUp", facePosition: { x: 3.4, z: 4.3 } },
    ]);

    const atTheToyBox: GameState = { ...carryingState, playerPositions: { parent: { x: 5.2, z: 7.8 }, cyrus: farAway } };
    const putAwayState = doInteraction(atTheToyBox, "parent", "putLooseItemAway", "livingRoomCrayon");
    expect(detectCharacterQuickActions(atTheToyBox, putAwayState)).toEqual([
      { role: "parent", action: "putAway", facePosition: { x: 5.2, z: 8.5 } },
    ]);
  });

  it("Cyrus reaches for the crayon, and the parent snatches it off him", () => {
    const awakeState = createAwakeState({ parent: besideTheCrayon, cyrus: besideTheCrayon });
    const grabbingState = doInteraction(awakeState, "cyrus", "grabLooseItem", "livingRoomCrayon");
    expect(detectCharacterQuickActions(awakeState, grabbingState)).toEqual([
      { role: "cyrus", action: "reach", facePosition: { x: 3.4, z: 4.3 } },
    ]);
    const snatchedState = doInteraction(grabbingState, "parent", "takeLooseItemFromCyrus", null);
    expect(detectCharacterQuickActions(grabbingState, snatchedState)).toEqual([
      { role: "parent", action: "snatch", facePosition: besideTheCrayon },
    ]);
  });

  it("Cyrus pulls the drawer open and yanks the vase down; the parent lifts him", () => {
    const besideTheDrawer = { x: 7.6, z: 1.3 };
    const awakeState = createAwakeState({ parent: besideTheDrawer, cyrus: besideTheDrawer });
    const drawerOpenState = doInteraction(awakeState, "cyrus", "openObject", "kitchenUtensilDrawer");
    expect(detectCharacterQuickActions(awakeState, drawerOpenState)).toEqual([
      { role: "cyrus", action: "pullOpen", facePosition: { x: 7.6, z: 0.75 } },
    ]);

    const besideTheVase = { x: 5.5, z: 1.0 };
    const vaseState = createAwakeState({ parent: farAway, cyrus: besideTheVase });
    const vaseDownState = doInteraction(vaseState, "cyrus", "pullObjectDown", "livingRoomVase");
    expect(detectCharacterQuickActions(vaseState, vaseDownState)[0]).toMatchObject({ role: "cyrus", action: "yankDown" });

    const liftedState = doInteraction(drawerOpenState, "parent", "pickUpCyrus", null);
    expect(detectCharacterQuickActions(drawerOpenState, liftedState)[0]).toMatchObject({ role: "parent", action: "liftCyrus" });
  });

  it("nothing happening means no quick actions", () => {
    const awakeState = createAwakeState({ parent: farAway, cyrus: besideTheCrayon });
    expect(detectCharacterQuickActions(awakeState, advanceGameClock(awakeState, 100))).toEqual([]);
  });
});
