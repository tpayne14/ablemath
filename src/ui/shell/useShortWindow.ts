import { useSyncExternalStore } from "react";

/**
 * A window this many rem tall (at the text size in use), or this many buttons tall (at the Button size in use), or
 * less is short: a mode saves height (useShortWindow).
 */
const SHORT_REM = 40;
const SHORT_BUTTONS = 14;

/** Told when the window, or the text or Button size (set on the page's root), changes. */
const onRoom = (change: () => void) => {
  window.addEventListener("resize", change);
  const root = new MutationObserver(change);
  root.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-targets"] });
  return () => {
    window.removeEventListener("resize", change);
    root.disconnect();
  };
};

const isShort = () => {
  const root = getComputedStyle(document.documentElement);
  const rem = parseFloat(root.fontSize) || 16;
  const target = (parseFloat(root.getPropertyValue("--mc-size-target")) || 0) * rem;
  return window.innerHeight < Math.max(SHORT_REM * rem, SHORT_BUTTONS * target);
};

/** Whether there is little height for the text and buttons in use, as on a phone with text at 200%. */
export const useShortWindow = () => useSyncExternalStore(onRoom, isShort);
