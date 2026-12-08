import { goblinDenPosition } from "@cyrus/shared/game-rules";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { type Group, Vector3 } from "three";
import { type GoblinLimbPivots, GoblinModel } from "../models/GoblinModel.tsx";
import { useGameClientStore } from "../state/game-client-store.ts";
import { HighlightOutline } from "./HighlightOutline.tsx";
import { wayfindingScreenPositions } from "./WayfindingInScene.tsx";

/**
 * The goblin in the 3D world. The server moves it 10 times a second; here it eases toward each
 * new position so it scurries smoothly, hops and swings its limbs while it moves, pops up out of
 * (and dives back into) the kitchen trash can, and tells the HUD where it is on screen so the
 * parent's "Shoo!" pointer can sit over its head.
 */

/** How quickly the drawn goblin catches up with the server's position (higher is snappier). */
const positionCatchUpPerSecond = 10;
/** How quickly it grows in or shrinks away when it comes out of or goes into the trash can. */
const appearCatchUpPerSecond = 8;
/** Steps per second of its little scurrying run; faster when running away. */
const scurryStepsPerSecond = 9;
const runningAwayStepsPerSecond = 14;
/** The pointer sits this far above the goblin's feet (just over its hat). */
const pointerHeightAboveFeetInMetres = 0.95;
/** Drawn a bit bigger than knee-high so it's easy to spot on a phone screen from the overhead camera. */
const goblinDrawScale = 1.25;

export function GoblinInScene() {
  const goblinState = useGameClientStore((state) => state.latestGameState?.goblin);
  const rootGroup = useRef<Group>(null);
  const bodyGroup = useRef<Group>(null);
  const limbPivots: GoblinLimbPivots = {
    leftLeg: useRef<Group>(null),
    rightLeg: useRef<Group>(null),
    leftArm: useRef<Group>(null),
    rightArm: useRef<Group>(null),
  };
  // Drawn state, eased every frame toward what the server says. Kept in a ref: changing it re-renders nothing.
  const drawnState = useRef({
    x: goblinDenPosition.x,
    z: goblinDenPosition.z,
    headingInRadians: 0,
    visibleAmount: 0,
    stepPhase: 0,
  });
  const { camera, size } = useThree();
  const projectedPoint = useMemo(() => new Vector3(), []);

  useFrame((_, frameSeconds) => {
    const root = rootGroup.current;
    if (!root) {
      return;
    }
    // A long frame (tab in the background) shouldn't overshoot.
    const elapsedSeconds = Math.min(frameSeconds, 0.1);
    const drawn = drawnState.current;
    const isVisiting = goblinState?.phase === "visiting";
    const targetPosition = isVisiting ? goblinState.position : goblinDenPosition;

    const catchUp = 1 - Math.exp(-positionCatchUpPerSecond * elapsedSeconds);
    const previousX = drawn.x;
    const previousZ = drawn.z;
    drawn.x += (targetPosition.x - drawn.x) * catchUp;
    drawn.z += (targetPosition.z - drawn.z) * catchUp;
    if (isVisiting) {
      // Turn the short way round toward its heading.
      const headingDifference = Math.atan2(
        Math.sin(goblinState.headingInRadians - drawn.headingInRadians),
        Math.cos(goblinState.headingInRadians - drawn.headingInRadians),
      );
      drawn.headingInRadians += headingDifference * catchUp;
    }
    drawn.visibleAmount +=
      ((isVisiting ? 1 : 0) - drawn.visibleAmount) * (1 - Math.exp(-appearCatchUpPerSecond * elapsedSeconds));

    // How fast it is actually moving on screen decides whether it hops and swings or stands still.
    const speedInMetresPerSecond = Math.hypot(drawn.x - previousX, drawn.z - previousZ) / Math.max(elapsedSeconds, 0.001);
    const movingAmount = Math.min(1, speedInMetresPerSecond / 0.6);
    const isRunningAway = isVisiting && goblinState.isRunningAway;
    drawn.stepPhase +=
      elapsedSeconds * Math.PI * 2 * (isRunningAway ? runningAwayStepsPerSecond : scurryStepsPerSecond) * movingAmount;
    const stepSwing = Math.sin(drawn.stepPhase);

    root.visible = drawn.visibleAmount > 0.02;
    root.position.set(drawn.x, 0, drawn.z);
    root.rotation.y = drawn.headingInRadians;
    // It grows up out of the trash can and shrinks back into it.
    root.scale.setScalar(Math.max(0.001, drawn.visibleAmount) * goblinDrawScale);

    const body = bodyGroup.current;
    if (body) {
      // A bouncy hop on every step, plus a little side-to-side waddle; leans forward when fleeing.
      body.position.y = Math.abs(stepSwing) * 0.05 * movingAmount;
      body.rotation.z = stepSwing * 0.12 * movingAmount;
      body.rotation.x = isRunningAway ? -0.3 : -0.08 * movingAmount;
    }
    limbPivots.leftLeg.current?.rotation.set(stepSwing * 0.7 * movingAmount, 0, 0);
    limbPivots.rightLeg.current?.rotation.set(-stepSwing * 0.7 * movingAmount, 0, 0);
    // Arms flail up in a panic when shooed; otherwise swing opposite the legs.
    const armRaise = isRunningAway ? -2.4 : 0;
    limbPivots.leftArm.current?.rotation.set(armRaise - stepSwing * 0.8 * movingAmount, 0, 0);
    limbPivots.rightArm.current?.rotation.set(armRaise + stepSwing * 0.8 * movingAmount, 0, 0);

    // Where it is on screen, for the HUD's "Shoo!" pointer (only shown while it's out).
    projectedPoint.set(drawn.x, pointerHeightAboveFeetInMetres, drawn.z).project(camera);
    const screenPosition = wayfindingScreenPositions.get("goblin") ?? { x: 0, y: 0, isInFrontOfCamera: false };
    screenPosition.x = ((projectedPoint.x + 1) / 2) * size.width;
    screenPosition.y = ((1 - projectedPoint.y) / 2) * size.height;
    screenPosition.isInFrontOfCamera = projectedPoint.z < 1;
    wayfindingScreenPositions.set("goblin", screenPosition);
  });

  return (
    <group ref={rootGroup} visible={false}>
      <HighlightOutline highlightKey="goblin">
        <group ref={bodyGroup}>
          <GoblinModel limbPivots={limbPivots} />
        </group>
      </HighlightOutline>
    </group>
  );
}
