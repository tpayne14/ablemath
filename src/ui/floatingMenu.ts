import { useEffect, useRef, type RefObject } from "react";

/** Where a selection is on screen, in pixels: a box (a single spot when it's a point that was tapped). */
export interface Spot {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A single place on screen, as a spot for options to open beside. */
export const spotAt = (p: { x: number; y: number }): Spot => ({ left: p.x, right: p.x, top: p.y, bottom: p.y });

/**
 * Pressing anywhere outside `menu` closes it. Not with Shift held: that adds to
 * the selection, or takes from it; and not on something marked
 * `data-keeps-menu` (buttons elsewhere that act on what the menu is for).
 */
export function useCloseOnOutsidePress(menu: RefObject<HTMLElement | null>, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.shiftKey) return;
      if (e.target instanceof Element && e.target.closest("[data-keeps-menu]")) return;
      if (e.target instanceof Node && !menu.current?.contains(e.target)) onCloseRef.current();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [menu]);
}
