import { useLayoutEffect, useRef, useState } from "react";
import { HistoryBar, ZoomBar, type HistoryBarProps, type ZoomBarProps } from "./ZoomBar";

/** What a corner takes beside its buttons: the island's padding and edge, the row's own, and the gap to the dock. */
const AROUND = 34;

/**
 * The bottom corners of a mode (docs/modes-plan.md, Step 1): the zoom bar at the left wired to the mode's own
 * view, undo and redo at the right. They replace the History islands the modes had in their headers. Undo and redo
 * sit side by side where the mode's dock leaves room for both, and one above the other where it doesn't.
 */
export function ModeCorners({ zoom, history }: { zoom: ZoomBarProps; history: HistoryBarProps }) {
  const row = useRef<HTMLDivElement>(null);
  const [tight, setTight] = useState(false);

  useLayoutEffect(() => {
    const el = row.current;
    const dock = el?.parentElement?.querySelector<HTMLElement>('nav[data-floating-bar] > [role="group"]');
    if (!el || !dock || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const root = getComputedStyle(document.documentElement);
      const rem = parseFloat(root.fontSize) || 16;
      const size = (name: string) => (parseFloat(root.getPropertyValue(name)) || 0) * rem;
      const pair = 2 * size("--mc-size-target") + size("--mc-size-gap") + AROUND;
      // On a phone the corners have a row of their own, under the dock.
      setTight(window.innerWidth >= 48 * 16 && dock.offsetWidth + 2 * pair > el.clientWidth);
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    sizes.observe(dock);
    return () => sizes.disconnect();
  }, []);

  return (
    <div
      ref={row}
      data-floating-bar=""
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] flex items-end justify-between gap-2 p-3"
    >
      <ZoomBar {...zoom} />
      <HistoryBar {...history} stacked={tight} />
    </div>
  );
}
