import type { PlayerRole } from "@cyrus/shared/game-rules";
import { describeHeldActivity, detectCharacterQuickActions } from "@cyrus/shared/hud-view";
import { useFrame } from "@react-three/fiber";
import { forwardRef, type ReactNode, useEffect, useMemo, useRef } from "react";
import { type Group, Vector3 } from "three";
import { type CharacterActionState, createCharacterActionState } from "../models/action-poses.ts";
import { CyrusModel, type CyrusMood } from "../models/CyrusModel.tsx";
import { type CharacterMotion, createCharacterMotion, easeTowards } from "../models/character-motion.ts";
import { ParentModel } from "../models/ParentModel.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { HighlightOutline } from "./HighlightOutline.tsx";
import { HeldLooseItem } from "./LooseItems.tsx";

/**
 * The two characters (see models/ParentModel and models/CyrusModel), both facing -z.
 * Position and rotation of the outer group are set every frame by the movement loop in
 * GameScene through the ref; this component only picks the model, its pose, and what
 * each character is holding.
 *
 * Carrying: GameScene draws a carried Cyrus at the parent's position, 0.9 m up. Here he
 * is nudged 0.3 m forward (local -z, the way the parent faces) so he sits in the
 * parent's outstretched arms instead of inside their chest.
 */
const carriedCyrusForwardOffsetInMetres = 0.3;

/** Where held loose items sit, in each character's local space (they face -z). */
const heldItemPositions = {
  /** In front of the parent's chest, arms out. */
  parentHandsFree: [0, 1.0, -0.38],
  /** Off to the side, when Cyrus is already in the parent's arms. */
  parentAlsoCarryingCyrus: [0.34, 0.95, -0.18],
  /** Clutched in front of his tummy while he's grabbing it. */
  cyrusGrabbing: [0, 0.24, -0.24],
  /** Up at his mouth while he chews. */
  cyrusChewing: [0, 0.44, -0.2],
} as const;

export const PlayerAvatar = forwardRef<Group, { readonly role: PlayerRole }>(function PlayerAvatar({ role }, avatarGroupRef) {
  // Each selector returns a primitive so the avatar only re-renders when that one thing changes.
  const isCyrusBeingCarried = useGameClientStore((state) => state.latestGameState?.cyrusStatus.isBeingCarried ?? false);
  const isSleeping = useGameClientStore((state) => state.latestGameState?.phase === "tidyUpRush");
  const isCyrusCrying = useGameClientStore((state) => state.latestGameState?.cyrusStatus.isCrying ?? false);
  const doesCyrusHaveDirtyDiaper = useGameClientStore((state) => state.latestGameState?.cyrusStatus.hasDirtyDiaper ?? false);
  const isCyrusRoaring = useGameClientStore(
    (state) => (state.latestGameState?.cyrusStatus.gremlinRoarMillisecondsRemaining ?? 0) > 0,
  );
  const parentCarriedLooseItemIdentifier = useGameClientStore(
    (state) => state.latestGameState?.parentStatus.carriedLooseItemIdentifier ?? null,
  );
  const cyrusHeldLooseItemIdentifier = useGameClientStore(
    (state) => state.latestGameState?.cyrusStatus.itemInCyrusHands?.looseItemIdentifier ?? null,
  );
  const isCyrusChewing = useGameClientStore((state) => state.latestGameState?.cyrusStatus.itemInCyrusHands?.stage === "chewing");
  // Below 20% sanity the parent is "Frazzled" or worse, and walks like it.
  const isParentFrazzled = useGameClientStore((state) => (state.latestGameState?.parentSanity ?? 100) < 20);
  const characterMotion = useMemo(() => createCharacterMotion(), []);
  const characterActions = useCharacterActions(role);
  const cyrusMood = useMemo<CyrusMood>(
    () => ({ isSleeping, isCrying: isCyrusCrying, hasDirtyDiaper: doesCyrusHaveDirtyDiaper, isRoaring: isCyrusRoaring }),
    [isSleeping, isCyrusCrying, doesCyrusHaveDirtyDiaper, isCyrusRoaring],
  );

  if (role === "parent") {
    return (
      <group ref={avatarGroupRef}>
        <TrackGroundSpeed characterMotion={characterMotion} />
        {/* With Cyrus in their arms the parent doesn't turn on the spot (he's drawn separately and wouldn't turn with them). */}
        <TurnTowardsWhatTheyreDoing characterActions={characterActions} isAllowedToTurn={!isCyrusBeingCarried}>
          {/* Arms out for anything carried, baby or laundry. */}
          <ParentModel
            isCarryingCyrus={isCyrusBeingCarried}
            isHoldingItem={parentCarriedLooseItemIdentifier !== null}
            isFrazzled={isParentFrazzled}
            motion={characterMotion}
            actions={characterActions}
          />
          {parentCarriedLooseItemIdentifier && (
            <HeldLooseItem
              looseItemIdentifier={parentCarriedLooseItemIdentifier}
              localPosition={isCyrusBeingCarried ? heldItemPositions.parentAlsoCarryingCyrus : heldItemPositions.parentHandsFree}
            />
          )}
        </TurnTowardsWhatTheyreDoing>
      </group>
    );
  }
  return (
    <group ref={avatarGroupRef}>
      <TrackGroundSpeed characterMotion={characterMotion} />
      <TurnTowardsWhatTheyreDoing characterActions={characterActions} isAllowedToTurn={!isCyrusBeingCarried}>
        <group position={[0, 0, isCyrusBeingCarried ? -carriedCyrusForwardOffsetInMetres : 0]}>
          <TeeteringWhileWobbling>
            <HighlightOutline highlightKey="character:cyrus">
              <CyrusModel
                mood={cyrusMood}
                motion={characterMotion}
                isBeingCarried={isCyrusBeingCarried}
                actions={characterActions}
              />
            </HighlightOutline>
            {cyrusHeldLooseItemIdentifier && (
              <HeldLooseItem
                looseItemIdentifier={cyrusHeldLooseItemIdentifier}
                localPosition={isCyrusChewing ? heldItemPositions.cyrusChewing : heldItemPositions.cyrusGrabbing}
                isBeingChewed={isCyrusChewing}
              />
            )}
          </TeeteringWhileWobbling>
        </group>
      </TurnTowardsWhatTheyreDoing>
    </group>
  );
});

/**
 * While Cyrus stands on furniture (or slides about in a mess) he sways from his feet, faster and wider as the wobble
 * meter fills, and by the end he's windmilling. Reads the meter straight from the store
 * every frame, so the sway is smooth between the 10-a-second snapshots.
 */
function TeeteringWhileWobbling({ children }: { readonly children: ReactNode }) {
  const teeterGroupRef = useRef<Group>(null);
  useFrame((frameState) => {
    const teeterGroup = teeterGroupRef.current;
    if (!teeterGroup) {
      return;
    }
    const cyrusStatus = useGameClientStore.getState().latestGameState?.cyrusStatus;
    // Wobbling up on furniture, or slipping about in a mess on the floor: both sway harder as their meter fills.
    const isWobbling = cyrusStatus?.climbingObjectIdentifier != null && !cyrusStatus.isBeingCarried;
    const slippingOnMess = cyrusStatus?.isBeingCarried ? null : (cyrusStatus?.slippingOnMess ?? null);
    if (!cyrusStatus || (!isWobbling && !slippingOnMess)) {
      teeterGroup.rotation.set(0, 0, 0);
      return;
    }
    const wobbleMeterFraction = slippingOnMess ? slippingOnMess.slipMeterFraction : cyrusStatus.wobbleMeterFraction;
    const swayAmplitudeInRadians = 0.08 + wobbleMeterFraction * 0.32;
    const swaySpeed = 5 + wobbleMeterFraction * 9;
    const secondsElapsed = frameState.clock.elapsedTime;
    teeterGroup.rotation.z = Math.sin(secondsElapsed * swaySpeed) * swayAmplitudeInRadians;
    teeterGroup.rotation.x = Math.sin(secondsElapsed * swaySpeed * 0.63 + 1.1) * swayAmplitudeInRadians * 0.5;
  });
  return <group ref={teeterGroupRef}>{children}</group>;
}

/** Faster than this between two frames is a jump (climbing onto furniture, a reconnect), not walking. */
const fastestRealisticSpeedInMetresPerSecond = 6;

/**
 * Measures how fast the character it sits inside is moving across the floor, from where
 * it's drawn each frame, and writes it into `characterMotion` for the model's animation.
 * Height is ignored, so climbing up onto the couch doesn't count as running.
 */
function TrackGroundSpeed({ characterMotion }: { readonly characterMotion: CharacterMotion }) {
  const probeRef = useRef<Group>(null);
  const previousWorldPosition = useMemo(() => new Vector3(Number.NaN, 0, 0), []);
  const currentWorldPosition = useMemo(() => new Vector3(), []);

  useFrame((_frameState, secondsSinceLastFrame) => {
    const probe = probeRef.current;
    if (!probe || secondsSinceLastFrame <= 0) {
      return;
    }
    probe.getWorldPosition(currentWorldPosition);
    if (!Number.isNaN(previousWorldPosition.x)) {
      const groundDistanceInMetres = Math.hypot(
        currentWorldPosition.x - previousWorldPosition.x,
        currentWorldPosition.z - previousWorldPosition.z,
      );
      const measuredSpeed = groundDistanceInMetres / secondsSinceLastFrame;
      const believableSpeed = measuredSpeed > fastestRealisticSpeedInMetresPerSecond ? 0 : measuredSpeed;
      // Smoothed a little, so uneven network samples for the other player don't make the legs stutter.
      characterMotion.speedInMetresPerSecond = easeTowards(
        characterMotion.speedInMetresPerSecond,
        believableSpeed,
        14,
        Math.min(secondsSinceLastFrame, 0.1),
      );
    }
    previousWorldPosition.copy(currentWorldPosition);
  });

  return <group ref={probeRef} />;
}

/** How long a quick move keeps the character turned towards its target. */
const quickActionFacingDurationInSeconds = 0.7;

/**
 * Keeps a character's CharacterActionState up to date: the held activity every frame
 * (chopping while the hold lasts), and a quick move whenever a new snapshot shows one
 * happened (picked something up, yanked the vase down). Both phones run this for both
 * characters, so each sees the other's moves too.
 */
function useCharacterActions(role: PlayerRole): CharacterActionState {
  const characterActions = useMemo(() => createCharacterActionState(), []);

  useEffect(
    () =>
      useGameClientStore.subscribe((nextState, previousState) => {
        const previousGameState = previousState.latestGameState;
        const nextGameState = nextState.latestGameState;
        if (!previousGameState || !nextGameState || previousGameState === nextGameState) {
          return;
        }
        for (const quickActionCue of detectCharacterQuickActions(previousGameState, nextGameState)) {
          if (quickActionCue.role === role) {
            characterActions.quickAction = {
              action: quickActionCue.action,
              startedAtSeconds: performance.now() / 1000,
              facePosition: quickActionCue.facePosition,
            };
          }
        }
      }),
    [characterActions, role],
  );

  useFrame(() => {
    const latestGameState = useGameClientStore.getState().latestGameState;
    const heldActivity = latestGameState ? describeHeldActivity(latestGameState, role) : null;
    characterActions.heldActivity = heldActivity?.activity ?? null;
    characterActions.heldFacePosition = heldActivity?.facePosition ?? null;
  });

  return characterActions;
}

/** Wraps an angle into -π…π, so turning always takes the short way round. */
function wrapAngle(angleInRadians: number): number {
  return Math.atan2(Math.sin(angleInRadians), Math.cos(angleInRadians));
}

/**
 * Turns the character (on top of the way they're walking) to face what they're doing: the
 * station they're working at, the crayon they're picking up, the drawer Cyrus is pulling.
 * Eases back to facing the way they walk when there's nothing to face.
 */
function TurnTowardsWhatTheyreDoing({
  characterActions,
  isAllowedToTurn,
  children,
}: {
  readonly characterActions: CharacterActionState;
  readonly isAllowedToTurn: boolean;
  readonly children: ReactNode;
}) {
  const turnGroupRef = useRef<Group>(null);
  const avatarWorldPosition = useMemo(() => new Vector3(), []);

  useFrame((_frameState, secondsSinceLastFrame) => {
    const turnGroup = turnGroupRef.current;
    const avatarGroup = turnGroup?.parent;
    if (!turnGroup || !avatarGroup) {
      return;
    }
    const nowInSeconds = performance.now() / 1000;
    const quickAction = characterActions.quickAction;
    const isQuickActionFacing =
      quickAction?.facePosition != null && nowInSeconds - quickAction.startedAtSeconds < quickActionFacingDurationInSeconds;
    const facePosition = isQuickActionFacing ? quickAction.facePosition : characterActions.heldFacePosition;

    let targetTurnInRadians = 0;
    if (isAllowedToTurn && facePosition) {
      avatarGroup.getWorldPosition(avatarWorldPosition);
      const offsetAlongX = facePosition.x - avatarWorldPosition.x;
      const offsetAlongZ = facePosition.z - avatarWorldPosition.z;
      if (Math.hypot(offsetAlongX, offsetAlongZ) > 0.05) {
        // Characters face -z at heading 0 (see GameScene), so this is the heading that faces the target.
        const headingTowardsTarget = Math.atan2(-offsetAlongX, -offsetAlongZ);
        targetTurnInRadians = wrapAngle(headingTowardsTarget - avatarGroup.rotation.y);
      }
    }
    const turnStillNeeded = wrapAngle(targetTurnInRadians - turnGroup.rotation.y);
    turnGroup.rotation.y += turnStillNeeded * (1 - Math.exp(-12 * Math.min(secondsSinceLastFrame, 0.1)));
  });

  return <group ref={turnGroupRef}>{children}</group>;
}
