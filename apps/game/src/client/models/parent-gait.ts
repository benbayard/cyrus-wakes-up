import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { BodyBones, Proportions } from "./character-rig.ts";

/**
 * Work in the character's frame, before the player turns and moves. Each foot traces
 * a path in metres and the hip and knee follow it. This keeps the sneaker on the
 * floor even as the waist dips, twists and moves sideways over the supporting leg.
 */
export function createParentGait({ pelvis, left, right, size }: BodyBones & { size: Proportions }) {
  const thigh = size.thigh / 1000;
  const calf = size.calf / 1000;
  const heel = size.heel / 1000;
  const legs = [left, right].map((limb) => ({
    ...limb,
    hipToFoot: new Vector3(),
    footRotation: new Quaternion(),
  }));
  const rotation = new Euler();
  const shinRotation = new Quaternion();
  const inversePelvis = new Quaternion();

  return (phase: number, cycleLength: number, stepAmount: number, strideAmplitude: number, crouch: number) => {
    const strideWave = Math.sin(phase);
    const direction = Math.cos(phase);
    // Keep the full distance per cycle independent of arm swing. Only ease the
    // feet together in the last few centimetres of a stop.
    const active = MathUtils.smoothstep(stepAmount, 0, 0.14);
    const stride = active * cycleLength;
    const energy = active * (0.45 + 0.55 * strideAmplitude);
    const dip = (0.006 + 0.038 * strideWave ** 2) * (stride / 1.25) ** 2;
    pelvis.position.set(
      direction * 0.024 * strideAmplitude,
      thigh + calf + heel - 0.003 - dip - 0.25 * crouch ** 2,
      0.141 * crouch,
    );
    pelvis.rotation.set(-0.28 * crouch, -0.08 * strideWave * strideAmplitude, 0.03 * direction * strideAmplitude);
    inversePelvis.copy(pelvis.quaternion).invert();

    for (const { side, hip, hipToFoot, footRotation } of legs) {
      // At a quarter cycle the left heel lands, at three quarters the right.
      // Planted half: travel exactly as far backwards as the player moves forwards.
      // Airborne half: bring that foot past the other with continuous velocity.
      const t = (phase / (2 * Math.PI) + (side < 0 ? 0.75 : 0.25)) % 1;
      const travel = stride * (t - 0.218 - MathUtils.smoothstep(t, 0.5, 1));
      const lift = Math.sin(Math.PI * Math.max(0, 2 * t - 1)) ** 2 * energy;

      // Roll over the heel on landing and the toe on push-off. The pivot offsets
      // are the heel and toe edges of the adult sneaker, measured from the ankle.
      const heelStrike = MathUtils.smoothstep(t, 0.84, 1) + 1 - MathUtils.smoothstep(t, 0, 0.092);
      const toeOff = MathUtils.smoothstep(t, 0.36, 0.56) - MathUtils.smoothstep(t, 0.56, 0.84);
      const pitch = (0.16 * heelStrike - 0.5 * toeOff) * energy;
      const yaw = -side * 0.105;
      const pivot = pitch > 0 ? 0.067 : -0.203;
      const rock = pivot * (1 - Math.cos(pitch)) + heel * Math.sin(pitch);
      const footX = side * (0.111 - 0.022 * active + 0.009 * lift) + Math.sin(yaw) * rock;
      const footY = heel * Math.cos(pitch) + pivot * Math.sin(pitch) + 0.067 * lift;
      const footZ = travel + Math.cos(yaw) * rock - side * 0.018 * (1 - active);
      footRotation.setFromEuler(rotation.set(pitch, yaw, 0, "YXZ"));

      hipToFoot.copy(hip.position).applyQuaternion(pelvis.quaternion);
      hipToFoot.set(footX - pelvis.position.x - hipToFoot.x, footY - hipToFoot.y, footZ - pelvis.position.z - hipToFoot.z);
      // Both legs share the same pelvis. Lower it if either would have to
      // overextend to reach the floor, leaving a little softness in the knee.
      const reach = Math.sqrt(Math.max(0, (thigh + calf - 0.002) ** 2 - hipToFoot.x ** 2 - hipToFoot.z ** 2));
      pelvis.position.y = Math.min(pelvis.position.y, hipToFoot.y + reach);
    }

    for (const { side, hip, knee, ankle, hipToFoot, footRotation } of legs) {
      hipToFoot.y -= pelvis.position.y;
      const distance = hipToFoot.length();
      // Aim the bend plane a little outwards for a squat. Solve the hip-to-ankle
      // triangle in that plane, always choosing the forward-facing knee.
      const yaw = -side * (0.05 + 0.2 * crouch);
      const lateral = hipToFoot.x * Math.cos(yaw) - hipToFoot.z * Math.sin(yaw);
      const forward = -hipToFoot.x * Math.sin(yaw) - hipToFoot.z * Math.cos(yaw);
      const roll = Math.atan2(lateral, -hipToFoot.y);
      const angleToFoot = Math.atan2(forward, Math.hypot(lateral, hipToFoot.y));
      const bend = Math.acos(MathUtils.clamp((distance ** 2 - thigh ** 2 - calf ** 2) / (2 * thigh * calf), -1, 1));
      const hipPitch = angleToFoot + Math.atan2(calf * Math.sin(bend), thigh + calf * Math.cos(bend));

      shinRotation.setFromEuler(rotation.set(hipPitch, yaw, roll, "YZX"));
      hip.quaternion.multiplyQuaternions(inversePelvis, shinRotation);
      knee.rotation.x = -bend;
      shinRotation.multiply(knee.quaternion);
      ankle.quaternion.copy(shinRotation).invert().multiply(footRotation);
    }
  };
}
