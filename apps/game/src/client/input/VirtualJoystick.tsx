import { type PointerEvent, useRef, useState } from "react";
import { movementInput } from "./movement-input.ts";

/**
 * Left-thumb joystick. The stick appears wherever the thumb first lands inside the
 * left half of the screen (more forgiving than a fixed stick on small phones) and the
 * distance dragged sets the speed.
 */
const maximumStickTravelInPixels = 56;

export function VirtualJoystick() {
  const [stickCentrePosition, setStickCentrePosition] = useState<{ x: number; y: number } | null>(null);
  const [stickKnobOffset, setStickKnobOffset] = useState({ x: 0, y: 0 });
  const activePointerIdentifier = useRef<number | null>(null);

  const releaseStick = () => {
    activePointerIdentifier.current = null;
    setStickCentrePosition(null);
    setStickKnobOffset({ x: 0, y: 0 });
    movementInput.joystickVector = { x: 0, y: 0 };
  };

  const handlePointerDown = (pointerEvent: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdentifier.current !== null) {
      return;
    }
    activePointerIdentifier.current = pointerEvent.pointerId;
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
    setStickCentrePosition({ x: pointerEvent.clientX, y: pointerEvent.clientY });
  };

  const handlePointerMove = (pointerEvent: PointerEvent<HTMLDivElement>) => {
    if (pointerEvent.pointerId !== activePointerIdentifier.current || !stickCentrePosition) {
      return;
    }
    const dragX = pointerEvent.clientX - stickCentrePosition.x;
    const dragY = pointerEvent.clientY - stickCentrePosition.y;
    const dragDistance = Math.hypot(dragX, dragY);
    const clampFactor = dragDistance > maximumStickTravelInPixels ? maximumStickTravelInPixels / dragDistance : 1;
    const knobX = dragX * clampFactor;
    const knobY = dragY * clampFactor;
    setStickKnobOffset({ x: knobX, y: knobY });
    // Screen y grows downward; "forward" is up, so flip it.
    movementInput.joystickVector = { x: knobX / maximumStickTravelInPixels, y: -knobY / maximumStickTravelInPixels };
  };

  return (
    <div
      className="joystick-touch-area"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releaseStick}
      onPointerCancel={releaseStick}
    >
      {stickCentrePosition ? (
        <div className="joystick-base" style={{ left: stickCentrePosition.x, top: stickCentrePosition.y }}>
          <div className="joystick-knob" style={{ transform: `translate(${stickKnobOffset.x}px, ${stickKnobOffset.y}px)` }} />
        </div>
      ) : (
        <div className="joystick-hint">Drag here to move</div>
      )}
    </div>
  );
}
