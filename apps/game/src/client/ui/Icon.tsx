import type { CSSProperties, ReactNode } from "react";

/**
 * The game's icon set: 24px grid, 2px round strokes, drawn to match the design canvas.
 * Hand-drawn (no icon library) so baby-specific icons — pacifier, squeaky duck, high chair,
 * stinky diaper — sit in the same style as the everyday ones.
 */
export type IconName =
  | "keypad"
  | "moon"
  | "menu"
  | "volume"
  | "heart"
  | "bandage"
  | "hands"
  | "lock"
  | "coffee"
  | "pacifier"
  | "duck"
  | "chair"
  | "playpen"
  | "bottle"
  | "carrot"
  | "plate"
  | "trash"
  | "phone"
  | "tear"
  | "stink"
  | "bolt"
  | "wriggle"
  | "crayon"
  | "parent"
  | "baby"
  | "alert"
  | "climb"
  | "timer"
  | "users"
  | "arrow-right"
  | "swap"
  | "wifi-off"
  | "sparkle"
  | "check"
  | "door"
  | "broom";

const iconShapes: Record<IconName, ReactNode> = {
  keypad: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M14.5 8h-5v8h5M9.5 12h4" />
    </>
  ),
  moon: (
    <>
      <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
    </>
  ),
  menu: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  volume: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z" />
    </>
  ),
  bandage: (
    <>
      <rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)" />
      <path d="M10.6 10.6h.01M13.4 13.4h.01M13.4 10.6h.01M10.6 13.4h.01" />
    </>
  ),
  hands: (
    <>
      <path d="M7 12V6.5a1.5 1.5 0 0 1 3 0V11M10 11V5a1.5 1.5 0 0 1 3 0v6M13 11V6a1.5 1.5 0 0 1 3 0v6M16 11.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.8-2.4L4 15.2a1.6 1.6 0 0 1 2.5-2L8 15" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2.5" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  coffee: (
    <>
      <path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3M14 3v3" />
    </>
  ),
  pacifier: (
    <>
      <circle cx="12" cy="17" r="3" />
      <path d="M4.5 11.5c0-2 3.4-3 7.5-3s7.5 1 7.5 3-3.4 3-7.5 3-7.5-1-7.5-3z" />
      <path d="M12 8.5V4" />
    </>
  ),
  duck: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M12.5 8.5H15M5 14c0 3.3 3 6 7.5 6S20 17.3 20 14c0-1.5-1.5-2-3-1.5-2 .7-4.5.5-6-1-1.2 1.4-3.6 2.2-6 2.5z" />
    </>
  ),
  chair: (
    <>
      <path d="M7 3v8h10V3M6 11h12l-1.5 4h-9L6 11zM8 15l-2 6M16 15l2 6M9 19h6" />
    </>
  ),
  playpen: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M7.5 6v13M12 6v13M16.5 6v13" />
    </>
  ),
  bottle: (
    <>
      <path d="M10 2.5h4M10.5 2.5v2.5L9 7h6l-1.5-2V2.5" />
      <rect x="7.5" y="7" width="9" height="14" rx="3" />
      <path d="M7.5 12h9M7.5 16h9" />
    </>
  ),
  carrot: (
    <>
      <path d="M15 9 4 20M8.5 9.5 6 12M13.5 14.5 11 17" />
      <path d="M15 9c1.6-1.6 1.6-4.4 0-6M15 9c1.6 1.6 4.4 1.6 6 0M15 9l3-6M15 9l6 3" />
      <path d="M15 9 18 12 8 21 3 21 3 16z" />
    </>
  ),
  plate: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  tear: (
    <>
      <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
    </>
  ),
  stink: (
    <>
      <path d="M7 20c-2-2 2-4 0-6s2-4 0-6M12 20c-2-2 2-4 0-6s2-4 0-6M17 20c-2-2 2-4 0-6s2-4 0-6" />
    </>
  ),
  bolt: (
    <>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
    </>
  ),
  wriggle: (
    <>
      <path d="M3 12h18M7 7l-4 5 4 5M17 7l4 5-4 5" />
    </>
  ),
  crayon: (
    <>
      <path d="M15 4l5 5L9 20H4v-5L15 4z" />
      <path d="M12.5 6.5l5 5" />
    </>
  ),
  parent: (
    <>
      <circle cx="12" cy="7.5" r="4" />
      <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  baby: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 5.5c0-2 1.2-3 2.8-3M9.5 14.5h.01M14.5 14.5h.01M10.5 17.2a2.2 2.2 0 0 0 3 0" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2 20.5h20L12 3z" />
      <path d="M12 10v4.5M12 17.5h.01" />
    </>
  ),
  climb: (
    <>
      <path d="M3 20h18L14 8l-3.5 6L8 10 3 20z" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 9.5v4l2.5 2M9.5 2.5h5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 20a6.5 6.5 0 0 0-3-5.5" />
    </>
  ),
  "arrow-right": (
    <>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </>
  ),
  swap: (
    <>
      <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />
    </>
  ),
  "wifi-off": (
    <>
      <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.5-2.8M19 13a10 10 0 0 0-2.4-1.7M2 9.5a15 15 0 0 1 4.6-2.8M22 9.5A15 15 0 0 0 11 5.6M12 20h.01" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6L12 3z" />
      <path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" />
    </>
  ),
  check: (
    <>
      <path d="M4.5 12.5l5 5L20 7" />
    </>
  ),
  door: (
    <>
      <path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12h.01" />
    </>
  ),
  broom: (
    <>
      <path d="M19 3l-7.5 7.5M8 10.5l5.5 5.5M8 10.5 3.5 15c-.8.8-.5 3 1 4.5s3.7 1.8 4.5 1l4.5-4.5" />
      <path d="M6 17l2-2M8.5 19.5l2-2" />
    </>
  ),
};

export const allIconNames = Object.keys(iconShapes) as IconName[];

export function Icon({
  name,
  size = 24,
  strokeWidth = 2,
  label,
  className,
  style,
}: {
  readonly name: IconName;
  readonly size?: number;
  readonly strokeWidth?: number;
  /** Give a label when the icon carries meaning on its own; leave it out when text beside it says the same. */
  readonly label?: string | undefined;
  readonly className?: string | undefined;
  readonly style?: CSSProperties | undefined;
}) {
  const sharedSvgProps = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className,
    style: { display: "block", flex: "none", ...style },
  } as const;
  // A labelled icon is announced via <title>; an unlabelled one is hidden from screen readers.
  return label ? (
    <svg role="img" {...sharedSvgProps}>
      <title>{label}</title>
      {iconShapes[name]}
    </svg>
  ) : (
    <svg aria-hidden="true" {...sharedSvgProps}>
      {iconShapes[name]}
    </svg>
  );
}
