import { useSyncExternalStore } from "react";
import { Icon } from "../ui/Icon.tsx";

/**
 * Making the most of a phone's screen: the game is played sideways, and the browser's own
 * address and tool bars eat a lot of a landscape phone screen.
 *
 * - A phone held upright gets a "turn it sideways" card over everything until it's rotated.
 * - Where the browser allows it (Android Chrome, most desktop browsers), a Fullscreen button
 *   hides the browser bars and locks the phone sideways.
 * - iPhone Safari doesn't let web pages go fullscreen, so iPhone players get a tip instead:
 *   add the game to the home screen, and it opens from there with no browser bars at all.
 */

/** A touch-screen phone held upright. (A desktop window that's taller than it is wide doesn't count.) */
const portraitPhoneMediaQuery = "(orientation: portrait) and (pointer: coarse) and (max-width: 900px)";

function subscribeToMediaQuery(mediaQuery: string) {
  return (onChange: () => void) => {
    const mediaQueryList = window.matchMedia(mediaQuery);
    mediaQueryList.addEventListener("change", onChange);
    return () => mediaQueryList.removeEventListener("change", onChange);
  };
}

const subscribeToPortraitPhoneChanges = subscribeToMediaQuery(portraitPhoneMediaQuery);

export function useIsPhoneHeldUpright(): boolean {
  return useSyncExternalStore(subscribeToPortraitPhoneChanges, () => window.matchMedia(portraitPhoneMediaQuery).matches);
}

function subscribeToFullscreenChanges(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/** Whether this browser lets a web page go fullscreen at all (iPhone Safari doesn't). */
export function canThisBrowserGoFullscreen(): boolean {
  return document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === "function";
}

export function useIsFullscreen(): boolean {
  return useSyncExternalStore(subscribeToFullscreenChanges, () => document.fullscreenElement !== null);
}

/** An iPhone or iPod (iPads report themselves as Macs with touch, and can't go fullscreen either). */
function isAppleTouchDevice(): boolean {
  return /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Already running from the home screen (no browser bars to hide). */
function isRunningAsHomeScreenApp(): boolean {
  return (
    window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches ||
    (navigator as Navigator & { readonly standalone?: boolean }).standalone === true
  );
}

/**
 * Hides the browser bars and, on phones that allow it, locks the screen sideways. Must be
 * called from a tap (browsers only allow fullscreen in response to one).
 */
export async function enterFullscreen(): Promise<void> {
  if (!canThisBrowserGoFullscreen() || document.fullscreenElement) {
    return;
  }
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    // Not every browser can lock orientation (and desktops can't); the sideways card covers the rest.
    const lockableOrientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: "landscape") => Promise<void>;
    };
    await lockableOrientation.lock?.("landscape").catch(() => undefined);
  } catch {
    // Refused (no tap, or the browser said no): the game works fine in the browser too.
  }
}

/** The card over everything while a phone is held upright. */
export function TurnSidewaysOverlay() {
  const isPhoneHeldUpright = useIsPhoneHeldUpright();
  if (!isPhoneHeldUpright) {
    return null;
  }
  return (
    <div className="turn-sideways-overlay" role="alertdialog" aria-label="Turn your phone sideways" data-testid="turn-sideways">
      <div className="turn-sideways-phone">
        <Icon name="phone-sideways" size={72} strokeWidth={1.8} />
      </div>
      <div className="turn-sideways-title">Turn your phone sideways</div>
      <div className="turn-sideways-detail">Cyrus Wakes Up is played with your phone on its side.</div>
    </div>
  );
}

/**
 * The fullscreen offer: a button where the browser can do it, a short home-screen tip on an
 * iPhone, and nothing once you're already fullscreen (or running from the home screen).
 */
export function FullscreenOffer(props: { readonly variant: "lobby" | "menu" }) {
  const isFullscreen = useIsFullscreen();
  if (isFullscreen || isRunningAsHomeScreenApp()) {
    return null;
  }
  if (canThisBrowserGoFullscreen()) {
    return (
      <button
        type="button"
        className={`fullscreen-button fullscreen-button-${props.variant}`}
        data-testid="fullscreen-button"
        onClick={() => {
          void enterFullscreen();
        }}
      >
        <Icon name="fullscreen" size={18} strokeWidth={2.2} />
        <span>Fullscreen</span>
      </button>
    );
  }
  if (isAppleTouchDevice()) {
    return (
      <div className={`fullscreen-tip fullscreen-tip-${props.variant}`} data-testid="fullscreen-tip">
        For full screen on iPhone: tap Share, then <strong>Add to Home Screen</strong>, and play from there.
      </div>
    );
  }
  return null;
}
