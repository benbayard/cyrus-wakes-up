/**
 * The player's current movement intent, from the on-screen joystick (phones) or
 * WASD / arrow keys (laptops, handy for development). Values are in -1…1, where
 * x is right and y is "forward" (up on the screen).
 *
 * A plain mutable object read once per frame by the movement loop, not React state.
 */
export const movementInput = {
  joystickVector: { x: 0, y: 0 },
  keyboardVector: { x: 0, y: 0 },
  /** Set by the end-to-end test driver to steer without touching the screen. */
  testDriverVector: null as { x: number; y: number } | null,
};

export function getCombinedMovementVector(): { x: number; y: number } {
  const sourceVector = movementInput.testDriverVector ?? {
    x: movementInput.joystickVector.x + movementInput.keyboardVector.x,
    y: movementInput.joystickVector.y + movementInput.keyboardVector.y,
  };
  const vectorLength = Math.hypot(sourceVector.x, sourceVector.y);
  // Never faster than full stick, even when keyboard and joystick are both pushed.
  return vectorLength > 1 ? { x: sourceVector.x / vectorLength, y: sourceVector.y / vectorLength } : sourceVector;
}

const keysThatMoveUs: Record<string, { x: number; y: number }> = {
  KeyW: { x: 0, y: 1 },
  ArrowUp: { x: 0, y: 1 },
  KeyS: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

/** Starts listening to the keyboard; returns a function that stops listening. */
export function listenToKeyboardMovement(): () => void {
  const keysCurrentlyHeld = new Set<string>();
  const recomputeKeyboardVector = () => {
    let combinedX = 0;
    let combinedY = 0;
    for (const heldKeyCode of keysCurrentlyHeld) {
      combinedX += keysThatMoveUs[heldKeyCode]?.x ?? 0;
      combinedY += keysThatMoveUs[heldKeyCode]?.y ?? 0;
    }
    movementInput.keyboardVector = { x: combinedX, y: combinedY };
  };
  const handleKeyDown = (keyboardEvent: KeyboardEvent) => {
    if (keyboardEvent.code in keysThatMoveUs) {
      keysCurrentlyHeld.add(keyboardEvent.code);
      recomputeKeyboardVector();
    }
  };
  const handleKeyUp = (keyboardEvent: KeyboardEvent) => {
    keysCurrentlyHeld.delete(keyboardEvent.code);
    recomputeKeyboardVector();
  };
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  return () => {
    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("keyup", handleKeyUp);
    movementInput.keyboardVector = { x: 0, y: 0 };
  };
}
