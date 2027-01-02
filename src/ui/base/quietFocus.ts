/** A focus the app gives, not the person: no tooltip for it. */
let quiet = false;

/**
 * Puts the keyboard on a control without its tooltip showing: where a mode starts, its first tool's words would cover
 * what has just opened. Coming back to it with Tab shows them as always.
 */
export function focusQuietly(el: HTMLElement | null | undefined) {
  quiet = true;
  el?.focus();
  quiet = false;
}

/** Whether the focus arriving now was given by the app (Tooltip asks). */
export const focusedQuietly = () => quiet;
