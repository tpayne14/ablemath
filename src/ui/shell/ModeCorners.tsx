import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { dockFit } from "./useDockFit";
import { HistoryBar, ZoomBar, type HistoryBarProps, type ZoomBarProps } from "./ZoomBar";

/**
 * A mode's dock row: the dock centered under the graph or figure, and kept clear of the corners beside it
 * (ModeCorners, its sibling). Where its one row has no room between them (large text, a panel open) it is narrowed to
 * that room and scrolls, or, with hardly any, sits above undo and redo. On a phone the corners are in a row under it.
 */
export function ModeDockRow({
  phone,
  side = false,
  children,
}: {
  phone: boolean;
  /** The tools are in a column at the left (`useModeLayout`): in the middle of its height, over nothing. */
  side?: boolean;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [sides, setSides] = useState<{ marginLeft: number; marginRight: number; paddingBottom?: number } | null>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || phone || side || typeof ResizeObserver === "undefined") return;
    const [zoom, history] = el.parentElement?.querySelector(":scope > [data-mode-corners]")?.children ?? [];
    const nav = el.querySelector("nav");
    const tools = nav?.querySelector<HTMLElement>('[role="group"]');
    if (!(zoom instanceof HTMLElement && history instanceof HTMLElement && nav && tools)) return;
    const measure = () => {
      const box = el.parentElement!.getBoundingClientRect();
      // What each corner takes from its side of the mode.
      const left = zoom.getBoundingClientRect().right - box.left;
      const right = box.right - history.getBoundingClientRect().left;
      // The dock in one row, whatever room it has now: its tools, and its island's padding and border.
      const style = getComputedStyle(nav);
      const dock = tools.offsetWidth + nav.offsetWidth - nav.clientWidth + 2 * (parseFloat(style.paddingLeft) || 0);
      const fit = dockFit(box.width, left, dock, right);
      // Room for fewer than about two tools between the corners: it goes above undo and redo, beside the zoom bar.
      const [start, end] = [Math.ceil(left) + 8, Math.ceil(right) + 8];
      const next = fit.beside
        ? { marginLeft: fit.marginLeft, marginRight: fit.marginRight }
        : box.width - start - end >= 2 * nav.offsetHeight
          ? { marginLeft: start, marginRight: end }
          : { marginLeft: start, marginRight: 8, paddingBottom: history.offsetHeight + 20 };
      setSides((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    const sizes = new ResizeObserver(measure);
    for (const part of [el.parentElement!, zoom, history, tools]) sizes.observe(part);
    measure();
    return () => sizes.disconnect();
  }, [phone, side]);
  if (side)
    return (
      <div ref={row} className="pointer-events-none absolute inset-y-0 start-0 z-[1] flex items-center ps-3 pb-3">
        {children}
      </div>
    );
  return (
    <div
      ref={row}
      style={phone ? undefined : (sides ?? undefined)}
      className={`relative z-[1] flex justify-center ${phone ? "px-3 pb-[4.5rem]" : "pb-3"}`}
    >
      {children}
    </div>
  );
}

/** What a corner takes beside its buttons: the island's padding and edge, the row's own, and the gap to the dock. */
const AROUND = 34;

/**
 * The bottom corners of a mode (docs/modes-plan.md, Step 1): the zoom bar at the left wired to the mode's own
 * view, undo and redo at the right. They replace the History islands the modes had in their headers. Undo and redo
 * sit side by side where the mode's dock leaves room for both, and one above the other where it doesn't.
 */
export function ModeCorners({
  zoom,
  history,
  side = false,
}: {
  zoom: ZoomBarProps;
  history: HistoryBarProps;
  /** The mode's tools are in a column at the left: zoom, and undo over redo, are in one at the right. */
  side?: boolean;
}) {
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
      data-mode-corners=""
      className={`pointer-events-none absolute bottom-0 z-[2] flex gap-2 p-3 ${
        side ? "end-0 flex-col items-center" : "inset-x-0 items-end justify-between"
      }`}
    >
      <ZoomBar {...zoom} />
      <HistoryBar {...history} stacked={tight || side} />
    </div>
  );
}
