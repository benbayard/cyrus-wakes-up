import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { roleStartingPositions } from "@cyrus/shared/apartment";
import { advanceGameClock, forfeitRound, type GameState, gameTuning } from "@cyrus/shared/game-rules";
import { afterEach, describe, expect, it } from "vitest";
import { connectFakePhoneToGameRoom, connectFakePhoneToLobby } from "./test-websocket-client.ts";

/**
 * Server tests: the real Worker, lobby and game room Durable Objects, with fake phones
 * talking to them over real WebSockets.
 */

const fakePhonesToCloseAfterTest: { close(): void }[] = [];
function rememberToClose<FakePhone extends { close(): void }>(fakePhone: FakePhone): FakePhone {
  fakePhonesToCloseAfterTest.push(fakePhone);
  return fakePhone;
}
afterEach(async () => {
  for (const fakePhone of fakePhonesToCloseAfterTest.splice(0)) {
    fakePhone.close();
  }
  // Give the lobby a moment to process the closes so the queue is empty for the next test.
  await new Promise((resolveWait) => setTimeout(resolveWait, 50));
});

/** Plays the lobby part for two fake phones and returns their match details. */
async function matchTwoFakePhones() {
  const parentPhone = rememberToClose(await connectFakePhoneToLobby());
  const cyrusPhone = rememberToClose(await connectFakePhoneToLobby());
  parentPhone.send({ type: "joinMatchmakingQueue", nickname: "Dad", rolePreference: "parent" });
  await parentPhone.waitForMessage("queuedForMatch");
  cyrusPhone.send({ type: "joinMatchmakingQueue", nickname: "Auntie", rolePreference: "either" });
  return {
    parentMatch: await parentPhone.waitForMessage("matchFound"),
    cyrusMatch: await cyrusPhone.waitForMessage("matchFound"),
  };
}

describe("health check", () => {
  it("reports the Worker is alive", async () => {
    const healthResponse = await exports.default.fetch("https://cyrus.test/api/health");
    expect(healthResponse.status).toBe(200);
    expect(await healthResponse.json()).toMatchObject({ status: "ok" });
  });
});

describe("matchmaking", () => {
  it("pairs a parent with a player who'll be either, in the same room with opposite roles", async () => {
    const { parentMatch, cyrusMatch } = await matchTwoFakePhones();
    expect(parentMatch.assignedRole).toBe("parent");
    expect(cyrusMatch.assignedRole).toBe("cyrus");
    expect(parentMatch.gameRoomIdentifier).toBe(cyrusMatch.gameRoomIdentifier);
    expect(parentMatch.opponentNickname).toBe("Auntie");
    expect(parentMatch.reconnectToken).not.toBe(cyrusMatch.reconnectToken);
  });

  it("does not pair two players who both insist on being the parent", async () => {
    const firstPhone = rememberToClose(await connectFakePhoneToLobby());
    const secondPhone = rememberToClose(await connectFakePhoneToLobby());
    firstPhone.send({ type: "joinMatchmakingQueue", nickname: "Mom", rolePreference: "parent" });
    await firstPhone.waitForMessage("queuedForMatch");
    secondPhone.send({ type: "joinMatchmakingQueue", nickname: "Dad", rolePreference: "parent" });
    const secondPhoneQueueStatus = await secondPhone.waitForMessage("queuedForMatch");
    expect(secondPhoneQueueStatus.playersWaitingCount).toBe(2);
  });

  it("pairs friends through a party code", async () => {
    const hostPhone = rememberToClose(await connectFakePhoneToLobby());
    const friendPhone = rememberToClose(await connectFakePhoneToLobby());
    hostPhone.send({ type: "createPrivateGame", nickname: "Grandpa", rolePreference: "cyrus" });
    const { privateGameCode } = await hostPhone.waitForMessage("privateGameCreated");
    expect(privateGameCode).toMatch(/^[A-HJ-NP-Z]{4}$/);

    friendPhone.send({ type: "joinPrivateGame", nickname: "Cousin", privateGameCode: privateGameCode.toLowerCase() });
    expect((await hostPhone.waitForMessage("matchFound")).assignedRole).toBe("cyrus");
    expect((await friendPhone.waitForMessage("matchFound")).assignedRole).toBe("parent");
  });

  it("explains a wrong party code instead of failing silently", async () => {
    const friendPhone = rememberToClose(await connectFakePhoneToLobby());
    friendPhone.send({ type: "joinPrivateGame", nickname: "Cousin", privateGameCode: "ZZZZ" });
    expect((await friendPhone.waitForMessage("lobbyError")).errorCode).toBe("privateGameNotFound");
  });

  it("rejects malformed messages with a clear error", async () => {
    const confusedPhone = rememberToClose(await connectFakePhoneToLobby());
    (confusedPhone as unknown as { send(message: unknown): void }).send({ type: "launchRocket" });
    expect((await confusedPhone.waitForMessage("lobbyError")).errorCode).toBe("invalidMessage");
  });
});

describe("game room", () => {
  it("shows the role intro once both matched phones join, and starts the tidy-up rush when both are ready", async () => {
    const { parentMatch, cyrusMatch } = await matchTwoFakePhones();
    const parentRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(parentMatch.gameRoomIdentifier));
    const cyrusRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(cyrusMatch.gameRoomIdentifier));

    parentRoomPhone.send({ type: "joinGameRoom", reconnectToken: parentMatch.reconnectToken });
    expect((await parentRoomPhone.waitForMessage("joinedGameRoom")).yourRole).toBe("parent");
    cyrusRoomPhone.send({ type: "joinGameRoom", reconnectToken: cyrusMatch.reconnectToken });
    expect((await cyrusRoomPhone.waitForMessage("joinedGameRoom")).yourRole).toBe("cyrus");

    const introductionSnapshot = await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.roleIntroduction !== null,
    );
    expect(introductionSnapshot.gameState.phase).toBe("waitingForPlayers");
    expect(introductionSnapshot.roleIntroduction?.millisecondsUntilAutomaticStart).toBeGreaterThan(0);

    parentRoomPhone.send({ type: "readyForRound" });
    await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.roleIntroduction?.rolesReady.includes("parent") === true,
    );
    cyrusRoomPhone.send({ type: "readyForRound" });

    const tidyUpSnapshot = await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.phase === "tidyUpRush",
    );
    expect(tidyUpSnapshot.playersInRoom.map((player) => player.role).sort()).toEqual(["cyrus", "parent"]);
    expect(tidyUpSnapshot.gameState.looseItems.some((looseItem) => looseItem.whereabouts.kind === "onFloor")).toBe(true);
  });

  it("relays the parent's movement to Cyrus but keeps sleeping Cyrus in his crib", async () => {
    const { parentMatch, cyrusMatch } = await matchTwoFakePhones();
    const parentRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(parentMatch.gameRoomIdentifier));
    const cyrusRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(cyrusMatch.gameRoomIdentifier));
    parentRoomPhone.send({ type: "joinGameRoom", reconnectToken: parentMatch.reconnectToken });
    cyrusRoomPhone.send({ type: "joinGameRoom", reconnectToken: cyrusMatch.reconnectToken });
    await sayBothPhonesAreReady(parentRoomPhone, cyrusRoomPhone);
    await cyrusRoomPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.gameState.phase === "tidyUpRush");

    const parentStep = { x: roleStartingPositions.parent.x + 0.1, z: roleStartingPositions.parent.z };
    parentRoomPhone.send({ type: "reportOwnPosition", position: parentStep, headingInRadians: 0 });
    const relayedMovement = await cyrusRoomPhone.waitForMessage("playerMoved");
    expect(relayedMovement).toMatchObject({ role: "parent", position: parentStep });

    cyrusRoomPhone.send({ type: "reportOwnPosition", position: { x: 2.3, z: 8 }, headingInRadians: 0 });
    const correction = await cyrusRoomPhone.waitForMessage("ownPositionCorrected");
    expect(correction.position).toEqual(roleStartingPositions.cyrus);
  });

  it("turns away a phone with an unknown token", async () => {
    const strangerPhone = rememberToClose(await connectFakePhoneToGameRoom("no-such-room"));
    strangerPhone.send({ type: "joinGameRoom", reconnectToken: "not-a-real-token-at-all" });
    expect((await strangerPhone.waitForMessage("gameRoomError")).errorCode).toBe("unknownReconnectToken");
  });
});

/** Waits for the role intro, then taps "ready" on both phones (as phones that have seen it before do). */
async function sayBothPhonesAreReady(
  firstPhone: Awaited<ReturnType<typeof connectFakePhoneToGameRoom>>,
  secondPhone: Awaited<ReturnType<typeof connectFakePhoneToGameRoom>>,
) {
  await firstPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.roleIntroduction !== null);
  firstPhone.send({ type: "readyForRound" });
  secondPhone.send({ type: "readyForRound" });
}

/** Matches two fake phones and joins both to their game room, waiting for the tidy-up rush to begin. */
async function startMatchInGameRoom() {
  const { parentMatch, cyrusMatch } = await matchTwoFakePhones();
  const parentRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(parentMatch.gameRoomIdentifier));
  const cyrusRoomPhone = rememberToClose(await connectFakePhoneToGameRoom(cyrusMatch.gameRoomIdentifier));
  parentRoomPhone.send({ type: "joinGameRoom", reconnectToken: parentMatch.reconnectToken });
  cyrusRoomPhone.send({ type: "joinGameRoom", reconnectToken: cyrusMatch.reconnectToken });
  await sayBothPhonesAreReady(parentRoomPhone, cyrusRoomPhone);
  const tidyUpSnapshot = await parentRoomPhone.waitForMessage(
    "gameRoomSnapshot",
    (snapshot) => snapshot.gameState.phase === "tidyUpRush",
  );
  // Test-only peek inside the room's Durable Object, to set up situations without walking there.
  const gameRoomStub = env.GameRoomServer.getByName(parentMatch.gameRoomIdentifier);
  const changeRoomGameState = (changeGameState: (gameState: GameState) => GameState) =>
    runInDurableObject(gameRoomStub, (gameRoomInstance) => {
      const roomInternals = gameRoomInstance as unknown as { gameState: GameState };
      roomInternals.gameState = changeGameState(roomInternals.gameState);
    });
  return { parentRoomPhone, cyrusRoomPhone, tidyUpSnapshot, changeRoomGameState };
}

describe("interactions through the game room", () => {
  it("applies an interaction the parent is close enough to make, and both phones see it", async () => {
    const { parentRoomPhone, cyrusRoomPhone, tidyUpSnapshot, changeRoomGameState } = await startMatchInGameRoom();
    const firstLooseItemOnTheFloor = tidyUpSnapshot.gameState.looseItems.find(
      (looseItem) => looseItem.whereabouts.kind === "onFloor",
    )!;
    const whereItLies =
      firstLooseItemOnTheFloor.whereabouts.kind === "onFloor" ? firstLooseItemOnTheFloor.whereabouts.position : null;
    await changeRoomGameState((gameState) => ({
      ...gameState,
      playerPositions: { ...gameState.playerPositions, parent: whereItLies ?? gameState.playerPositions.parent },
    }));

    parentRoomPhone.send({
      type: "requestInteraction",
      action: "pickUpLooseItem",
      targetIdentifier: firstLooseItemOnTheFloor.looseItemIdentifier,
    });
    const snapshotAfterPickingUp = await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.parentStatus.carriedLooseItemIdentifier === firstLooseItemOnTheFloor.looseItemIdentifier,
    );
    expect(snapshotAfterPickingUp.gameState.phase).toBe("tidyUpRush");
  });

  it("ignores an interaction from too far away", async () => {
    const { parentRoomPhone, changeRoomGameState } = await startMatchInGameRoom();
    await changeRoomGameState((gameState) => ({
      ...gameState,
      playerPositions: { ...gameState.playerPositions, parent: { x: 11, z: 8.5 } },
    }));
    parentRoomPhone.send({ type: "requestInteraction", action: "closeObject", targetIdentifier: "kitchenUtensilDrawer" });
    parentRoomPhone.send({ type: "requestInteraction", action: "pickUpLooseItem", targetIdentifier: "livingRoomCrayon" });
    const laterSnapshot = await parentRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.millisecondsElapsedInCurrentPhase > 500,
    );
    expect(laterSnapshot.gameState.parentStatus.carriedLooseItemIdentifier).toBeNull();
  });

  it("starts a rematch with roles swapped once both players ask for one", async () => {
    const { parentRoomPhone, cyrusRoomPhone, changeRoomGameState } = await startMatchInGameRoom();
    await changeRoomGameState((gameState) => forfeitRound(gameState, "parent"));
    await parentRoomPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.gameState.phase === "finished");

    parentRoomPhone.send({ type: "requestRematch" });
    await cyrusRoomPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.rolesWantingRematch.includes("parent"));
    cyrusRoomPhone.send({ type: "requestRematch" });

    expect((await parentRoomPhone.waitForMessage("rematchStarting")).yourRole).toBe("cyrus");
    expect((await cyrusRoomPhone.waitForMessage("rematchStarting")).yourRole).toBe("parent");
    await sayBothPhonesAreReady(parentRoomPhone, cyrusRoomPhone);
    const freshSnapshot = await parentRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.phase === "tidyUpRush" && snapshot.gameState.booBooCount === 0,
    );
    expect(freshSnapshot.rolesWantingRematch).toEqual([]);
  });
});

describe("leaving from the in-game menu", () => {
  it("ends the round at once as a win for the other player", async () => {
    const { cyrusRoomPhone } = await startMatchInGameRoom();
    cyrusRoomPhone.send({ type: "leaveGame" });
    const finishedSnapshot = await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.phase === "finished",
    );
    expect(finishedSnapshot.gameState.winningRole).toBe("parent");
    expect(finishedSnapshot.gameState.roundEndReason).toBe("cyrusLeftTheGame");
  });
});

describe("abilities and holds through the game room", () => {
  it("lets Cyrus cry once he's awake, and the parent soothe him by holding the button next to him", async () => {
    const { parentRoomPhone, cyrusRoomPhone, changeRoomGameState } = await startMatchInGameRoom();
    await changeRoomGameState((gameState) => {
      const awakeState = advanceGameClock(gameState, gameTuning.tidyUpRushDurationInMilliseconds);
      return { ...awakeState, playerPositions: { parent: { x: 3, z: 4 }, cyrus: { x: 3.5, z: 4 } } };
    });

    // Only Cyrus has abilities: the parent's phone trying one is ignored.
    (parentRoomPhone as unknown as { send(message: unknown): void }).send({ type: "activateCyrusAbility", ability: "cry" });
    cyrusRoomPhone.send({ type: "activateCyrusAbility", ability: "cry" });
    await parentRoomPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.gameState.cyrusStatus.isCrying);

    parentRoomPhone.send({ type: "startHoldingInteraction", action: "sootheCyrus", targetIdentifier: null });
    const calmSnapshot = await cyrusRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.phase === "cyrusAwake" && !snapshot.gameState.cyrusStatus.isCrying,
      5_000,
    );
    expect(calmSnapshot.gameState.recentHappenings.at(-1)?.description).toContain("calm");
  });
});

describe("tickets and power-ups through the game room", () => {
  it("deals the first task ticket after Cyrus wakes, and lets the parent use a power-up", async () => {
    const { parentRoomPhone, cyrusRoomPhone, changeRoomGameState } = await startMatchInGameRoom();
    await changeRoomGameState((gameState) => {
      const awakeState = advanceGameClock(gameState, gameTuning.tidyUpRushDurationInMilliseconds);
      return {
        ...awakeState,
        millisecondsUntilNextTicket: 200,
        parentSanity: 50,
        parentStatus: { ...awakeState.parentStatus, powerUpSlots: [{ powerUpType: "fancyCoffee", quantity: 1 }, null, null] },
      };
    });
    await cyrusRoomPhone.waitForMessage("gameRoomSnapshot", (snapshot) => snapshot.gameState.taskTickets.length === 1);

    parentRoomPhone.send({ type: "usePowerUp", slotIndex: 0 });
    const afterCoffee = await parentRoomPhone.waitForMessage(
      "gameRoomSnapshot",
      (snapshot) => snapshot.gameState.parentStatus.powerUpSlots[0] === null,
    );
    expect(afterCoffee.gameState.parentSanity).toBeGreaterThan(65);
  });
});
