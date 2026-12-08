/**
 * The names of every icon the game can draw. The client's Icon component must have a shape for
 * each (its type checks that), and the HUD view models in this folder pick from this list, so
 * the rules side can choose icons without knowing how they're drawn.
 */
export const hudIconNames = [
  "keypad",
  "moon",
  "menu",
  "volume",
  "heart",
  "bandage",
  "hands",
  "lock",
  "coffee",
  "pacifier",
  "duck",
  "chair",
  "playpen",
  "bottle",
  "carrot",
  "plate",
  "trash",
  "phone",
  "tear",
  "stink",
  "bolt",
  "wriggle",
  "crayon",
  "parent",
  "baby",
  "alert",
  "climb",
  "timer",
  "users",
  "arrow-right",
  "swap",
  "wifi-off",
  "sparkle",
  "check",
  "door",
  "broom",
  "fullscreen",
  "phone-sideways",
] as const;

export type HudIconName = (typeof hudIconNames)[number];
