import type { CyrusHeldActivity, CyrusQuickAction, ParentHeldActivity, ParentQuickAction } from "@cyrus/shared/hud-view";

/**
 * The poses for actions, as numbers the models blend in on top of walking and crawling.
 *
 * Arm angles are the same rotations the models already use: "forward" swings the arm up in
 * front (0 = hanging down, about 1.57 = pointing straight ahead, about 3 = straight up), and
 * "out" swings it sideways (positive = away from the body). Every pose is a function of time,
 * so loops like chopping can bob.
 */

/** What the scene tells a model about the action it's doing (a plain mutable object, written every frame). */
export interface CharacterActionState {
  heldActivity: string | null;
  /** Where the held activity is (the station, the changing table, Cyrus), to turn towards. */
  heldFacePosition: { readonly x: number; readonly z: number } | null;
  /** The latest quick move; it plays for quickActionDurationInSeconds from startedAtSeconds (performance.now() / 1000). */
  quickAction: {
    readonly action: string;
    readonly startedAtSeconds: number;
    readonly facePosition: { readonly x: number; readonly z: number } | null;
  } | null;
}

export function createCharacterActionState(): CharacterActionState {
  return { heldActivity: null, heldFacePosition: null, quickAction: null };
}

/** Every quick action plays for this long. */
export const quickActionDurationInSeconds = 0.55;

/**
 * How strongly a quick action is showing right now (0…1): eases in fast, holds, eases out.
 * Front-loaded, because the snapshot that triggers it arrives just after the button press.
 */
export function getQuickActionStrength(quickAction: CharacterActionState["quickAction"], nowInSeconds: number): number {
  if (!quickAction) {
    return 0;
  }
  const progress = (nowInSeconds - quickAction.startedAtSeconds) / quickActionDurationInSeconds;
  if (progress < 0 || progress >= 1) {
    return 0;
  }
  return progress < 0.25 ? progress / 0.25 : 1 - ((progress - 0.25) / 0.75) ** 2;
}

/** How far through a quick action we are (0…1), for two-part moves like "arms up, then yank down". */
export function getQuickActionProgress(quickAction: CharacterActionState["quickAction"], nowInSeconds: number): number {
  if (!quickAction) {
    return 1;
  }
  return Math.min(1, Math.max(0, (nowInSeconds - quickAction.startedAtSeconds) / quickActionDurationInSeconds));
}

// ── The parent ────────────────────────────────────────────────────────────────

export interface ParentActionPose {
  readonly leftArmForward: number;
  readonly leftArmOut: number;
  readonly rightArmForward: number;
  readonly rightArmOut: number;
  /** Upper body bending forward from the waist (radians). */
  readonly upperBodyLean: number;
  /** 0 = standing, 1 = deep crouch (knees bent, hips down). */
  readonly crouch: number;
  /** Rocking side to side (radians), for soothing. */
  readonly sideSway: number;
  /** Head tilt to the side (radians), e.g. phone to ear. */
  readonly headTilt: number;
}

const neutralParentPose: ParentActionPose = {
  leftArmForward: 0,
  leftArmOut: 0,
  rightArmForward: 0,
  rightArmOut: 0,
  upperBodyLean: 0,
  crouch: 0,
  sideSway: 0,
  headTilt: 0,
};

export function getParentHeldActivityPose(activity: ParentHeldActivity, timeInSeconds: number): ParentActionPose {
  const t = timeInSeconds;
  switch (activity) {
    case "chopping":
      // Left hand holds the veg, right hand chops fast.
      return {
        ...neutralParentPose,
        leftArmForward: 0.95,
        leftArmOut: 0.25,
        rightArmForward: 1.15 + Math.sin(t * 14) * 0.3,
        rightArmOut: -0.12,
        upperBodyLean: 0.14,
      };
    case "rinsing":
      // Both hands scrubbing in little circles.
      return {
        ...neutralParentPose,
        leftArmForward: 1.1 + Math.cos(t * 8) * 0.1,
        leftArmOut: 0.15 + Math.sin(t * 8) * 0.12,
        rightArmForward: 1.1 - Math.cos(t * 8) * 0.1,
        rightArmOut: 0.15 - Math.sin(t * 8) * 0.12,
        upperBodyLean: 0.12,
      };
    case "loading":
      // Bending down to the dishwasher, placing plates one after another.
      return {
        ...neutralParentPose,
        leftArmForward: 0.75 + Math.sin(t * 4) * 0.25,
        rightArmForward: 0.75 - Math.sin(t * 4) * 0.25,
        upperBodyLean: 0.4,
        crouch: 0.3,
      };
    case "stirring":
      // Right hand circling the pot.
      return {
        ...neutralParentPose,
        leftArmForward: 0.3,
        rightArmForward: 1.1 + Math.cos(t * 6) * 0.15,
        rightArmOut: -0.25 + Math.sin(t * 6) * 0.2,
        upperBodyLean: 0.08,
      };
    case "warming":
      // Shaking the bottle.
      return { ...neutralParentPose, leftArmForward: 0.2, rightArmForward: 1.05, rightArmOut: -0.1 + Math.sin(t * 22) * 0.18 };
    case "tying":
      // Both hands twisting the bag shut.
      return {
        ...neutralParentPose,
        leftArmForward: 0.9,
        leftArmOut: 0.3 + Math.sin(t * 10) * 0.15,
        rightArmForward: 0.9,
        rightArmOut: 0.3 - Math.sin(t * 10) * 0.15,
        upperBodyLean: 0.25,
        crouch: 0.15,
      };
    case "talking":
      // Phone to the ear, the other hand gesturing.
      return {
        ...neutralParentPose,
        rightArmForward: 2.55,
        rightArmOut: -0.4,
        leftArmForward: 0.45 + Math.sin(t * 3) * 0.3,
        leftArmOut: 0.2,
        headTilt: 0.15,
      };
    case "grabbing":
      // Reaching into the fridge.
      return { ...neutralParentPose, leftArmForward: 0.3, rightArmForward: 1.4 + Math.sin(t * 5) * 0.25, upperBodyLean: 0.15 };
    case "soothing":
      // Rocking, with a gentle pat.
      return {
        ...neutralParentPose,
        leftArmForward: 0.75,
        leftArmOut: 0.1,
        rightArmForward: 0.75 + Math.sin(t * 9) * 0.18,
        rightArmOut: 0.1,
        sideSway: Math.sin(t * 2.5) * 0.08,
        upperBodyLean: 0.1,
      };
    case "changing":
      // Leaning over the changing table, hands busy.
      return {
        ...neutralParentPose,
        leftArmForward: 1.0 + Math.sin(t * 9) * 0.2,
        rightArmForward: 1.0 - Math.sin(t * 9) * 0.2,
        upperBodyLean: 0.35,
      };
  }
}

export function getParentQuickActionPose(action: ParentQuickAction, progress: number): ParentActionPose {
  switch (action) {
    case "crouchAndPickUp":
      return { ...neutralParentPose, leftArmForward: 0.55, rightArmForward: 0.55, upperBodyLean: 0.45, crouch: 1 };
    case "liftCyrus":
    case "setCyrusDown":
      return { ...neutralParentPose, leftArmForward: 1.0, rightArmForward: 1.0, upperBodyLean: 0.35, crouch: 0.6 };
    case "putAway":
      return { ...neutralParentPose, leftArmForward: 1.2, rightArmForward: 1.2, upperBodyLean: 0.35, crouch: 0.3 };
    case "snatch":
      return {
        ...neutralParentPose,
        rightArmForward: 1.55,
        rightArmOut: -0.15,
        leftArmForward: 0.5,
        upperBodyLean: 0.25,
        crouch: 0.35,
      };
    case "drop":
      // Hands flick forward and open.
      return {
        ...neutralParentPose,
        leftArmForward: 0.9 + progress * 0.4,
        leftArmOut: 0.3,
        rightArmForward: 0.9 + progress * 0.4,
        rightArmOut: 0.3,
      };
    case "push":
      return { ...neutralParentPose, leftArmForward: 1.5, rightArmForward: 1.5, upperBodyLean: 0.15 };
    case "usePowerUp":
      // Wind up and toss overhand.
      return { ...neutralParentPose, rightArmForward: progress < 0.4 ? 2.6 : 1.3, leftArmForward: 0.4 };
  }
}

// ── Cyrus ─────────────────────────────────────────────────────────────────────

export interface CyrusActionPose {
  /** Arm angles relative to his torso (the same rotation as his idle arm flap). */
  readonly leftArmForward: number;
  readonly rightArmForward: number;
  /** Extra torso tilt: positive leans forward, negative leans back. */
  readonly torsoLean: number;
  /** A little hop (metres). */
  readonly hop: number;
  /** Head nodding (radians). */
  readonly headNod: number;
  /** Whole-body shake side to side (radians). */
  readonly shake: number;
}

const neutralCyrusPose: CyrusActionPose = { leftArmForward: 0, rightArmForward: 0, torsoLean: 0, hop: 0, headNod: 0, shake: 0 };

export function getCyrusHeldActivityPose(activity: CyrusHeldActivity, timeInSeconds: number): CyrusActionPose {
  const t = timeInSeconds;
  switch (activity) {
    case "chewing":
      // Both hands up at his mouth, head bobbing as he gnaws.
      return { ...neutralCyrusPose, leftArmForward: 1.95, rightArmForward: 1.95, headNod: Math.sin(t * 12) * 0.12 };
    case "grabbing":
      // Clutching it in front of him, a bit wobbly.
      return {
        ...neutralCyrusPose,
        leftArmForward: 1.35 + Math.sin(t * 7) * 0.1,
        rightArmForward: 1.35 - Math.sin(t * 7) * 0.1,
        torsoLean: 0.1,
      };
    case "slipping":
      // Arms thrown out for balance, sliding about.
      return {
        ...neutralCyrusPose,
        leftArmForward: 1.9 + Math.sin(t * 9) * 0.4,
        rightArmForward: 1.9 - Math.sin(t * 9 + 1) * 0.4,
        torsoLean: Math.sin(t * 5) * 0.2,
        shake: Math.sin(t * 7) * 0.15,
      };
    case "struggling":
      // Flailing to get out.
      return {
        ...neutralCyrusPose,
        leftArmForward: 2.0 + Math.sin(t * 15) * 0.5,
        rightArmForward: 2.0 - Math.sin(t * 15) * 0.5,
        shake: Math.sin(t * 11) * 0.12,
      };
  }
}

export function getCyrusQuickActionPose(action: CyrusQuickAction, progress: number): CyrusActionPose {
  switch (action) {
    case "reach":
      return { ...neutralCyrusPose, leftArmForward: 1.8, rightArmForward: 1.8, torsoLean: 0.5 };
    case "pullOpen":
      return { ...neutralCyrusPose, leftArmForward: 1.45, rightArmForward: 1.45, torsoLean: -0.35 };
    case "yankDown":
      // Arms up high to grab it, then a hard yank down.
      return progress < 0.45
        ? { ...neutralCyrusPose, leftArmForward: 2.7, rightArmForward: 2.7, torsoLean: -0.15 }
        : { ...neutralCyrusPose, leftArmForward: 0.6, rightArmForward: 0.6, torsoLean: 0.25 };
    case "fling":
      return { ...neutralCyrusPose, leftArmForward: 2.3, rightArmForward: 1.2 };
    case "climbUp":
      return { ...neutralCyrusPose, leftArmForward: 2.3, rightArmForward: 2.3, hop: 0.2, torsoLean: -0.15 };
  }
}

/** Blends a value towards a pose's value by `strength` (0 = untouched, 1 = fully the pose). */
export function blendTowards(baseValue: number, poseValue: number, strength: number): number {
  return baseValue + (poseValue - baseValue) * strength;
}
