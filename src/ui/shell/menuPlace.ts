/**
 * Where the options of something in a mode go (a graph's piece, a shape, a shape's measurement): beside the graph or
 * figure, level with what they are for, so they never cover it. Where there is no room beside it (a phone, a number line
 * as wide as the window), under it or over it; and only when that has no room either, over it, clear of the piece or
 * shape itself.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Spot } from "../floatingMenu";

export interface MenuRoom {
  /** The graph on screen. */
  readonly card: Spot;
  /** What may be used: under the top row, above the tools. */
  readonly bounds: Spot;
  /** What else is in it, which the options keep clear of: the Sliders panel, the corners' buttons. */
  readonly blocks: readonly Spot[];
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

type Place = { left: number; top: number };

/** From the graph to its options. */
const GAP = 12;
/** From one floating thing to another. */
const APART = 8;

const clamp = (v: number, least: number, most: number) => Math.max(least, Math.min(most, v));

/** Inside the bounds, and clear of each of `avoid`. */
function clears({ left, top }: Place, size: Size, bounds: Spot, avoid: readonly Spot[]): boolean {
  const [right, bottom] = [left + size.width, top + size.height];
  if (left < bounds.left || right > bounds.right || top < bounds.top || bottom > bounds.bottom) return false;
  return avoid.every((b) => right <= b.left || left >= b.right || bottom <= b.top || top >= b.bottom);
}

const fits = (at: Place, size: Size, { card, bounds, blocks }: MenuRoom) => clears(at, size, bounds, [card, ...blocks]);

/** Beside the graph, on the side nearer the piece, or under the Sliders panel; null without room. */
export function besideGraph(size: Size, anchor: Spot, room: MenuRoom): Place | null {
  const { card, bounds, blocks } = room;
  const top = clamp((anchor.top + anchor.bottom - size.height) / 2, bounds.top, bounds.bottom - size.height);
  const right = { left: card.right + GAP, top };
  const left = { left: card.left - GAP - size.width, top };
  const nearRight = card.right - anchor.right <= anchor.left - card.left;
  const sides = nearRight ? [right, left] : [left, right];
  // A little higher or lower clears a corner's buttons or a panel at the same side: as little as it takes.
  const levels = [top, ...blocks.flatMap((b) => [b.top - APART - size.height, b.bottom + APART])].sort(
    (a, b) => Math.abs(a - top) - Math.abs(b - top),
  );
  const clear = sides.flatMap((s) => levels.map((level) => ({ left: s.left, top: level })));
  const under = blocks.map((b) => ({ left: b.right - size.width, top: b.bottom + APART }));
  return [...clear, ...under].find((p) => fits(p, size, room)) ?? null;
}

/** Under the graph, or over it, as near the piece as it can be; null without room. */
export function underGraph(size: Size, anchor: Spot, room: MenuRoom): Place | null {
  const { card, bounds } = room;
  const left = clamp((anchor.left + anchor.right - size.width) / 2, bounds.left, bounds.right - size.width);
  return (
    [
      { left, top: card.bottom + APART },
      { left, top: card.top - APART - size.height },
    ].find((p) => fits(p, size, room)) ?? null
  );
}

/** Under the piece (over it without room there), over the graph: kept on screen whatever happens. */
export function underPiece(size: Size, anchor: Spot, screen: Size): Place {
  // Further from a single spot: the pointer is there.
  const gap = anchor.right - anchor.left < 1 ? 28 : 12;
  const left = clamp((anchor.left + anchor.right - size.width) / 2, 8, screen.width - size.width - 8);
  const below = anchor.bottom + gap;
  if (below + size.height <= screen.height - 8) return { left, top: below };
  const above = anchor.top - gap - size.height;
  return { left, top: above >= 8 ? above : Math.max(8, screen.height - size.height - 8) };
}

type Side = "under" | "over" | "right" | "left";

/**
 * Over the figure, clear of the shape its options are for: at the first of `sides` with room (a bar goes under the shape
 * or over it, a panel at its side), moved along as little as keeps it clear of the corners' buttons and panels. With room
 * at none, at the foot of the room or its top, whichever covers less of the shape.
 */
export function besideShape(size: Size, shape: Spot, room: MenuRoom, sides: readonly Side[]): Place {
  const { bounds, blocks } = room;
  // Further from a single spot: the pointer is there.
  const gap = shape.right - shape.left < 1 ? 28 : GAP;
  const left = clamp((shape.left + shape.right - size.width) / 2, bounds.left, bounds.right - size.width);
  const top = clamp((shape.top + shape.bottom - size.height) / 2, bounds.top, bounds.bottom - size.height);
  const near = (at: number, others: number[]) => [at, ...others].sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
  const lefts = near(
    left,
    blocks.flatMap((b) => [b.left - APART - size.width, b.right + APART]),
  );
  const tops = near(
    top,
    blocks.flatMap((b) => [b.top - APART - size.height, b.bottom + APART]),
  );
  const places: Record<Side, Place[]> = {
    under: lefts.map((x) => ({ left: x, top: shape.bottom + gap })),
    over: lefts.map((x) => ({ left: x, top: shape.top - gap - size.height })),
    right: tops.map((y) => ({ left: shape.right + gap, top: y })),
    left: tops.map((y) => ({ left: shape.left - gap - size.width, top: y })),
  };
  const found = sides.flatMap((s) => places[s]).find((p) => clears(p, size, bounds, [shape, ...blocks]));
  if (found) return found;
  const foot = { left, top: Math.max(bounds.top, bounds.bottom - size.height) };
  const head = { left, top: bounds.top };
  const covered = (at: Place) => Math.min(at.top + size.height, shape.bottom) - Math.max(at.top, shape.top);
  return covered(head) < covered(foot) ? head : foot;
}

/**
 * Puts something where `place` says, for its size: worked out before it's painted, and again whenever it is drawn again
 * (what it is for has moved), its own size changes or the window does. Until it has a place it is hidden, so it never
 * shows anywhere else; after that it glides from one to the next.
 */
export function usePlaced(place: (size: Size) => Place | null) {
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<Place | null>(null);
  const [settled, setSettled] = useState(false);
  const settle = useRef(() => {});
  useLayoutEffect(() => {
    settle.current = () => {
      const el = menu.current;
      const next = el && place({ width: el.offsetWidth, height: el.offsetHeight });
      if (next) setAt((was) => (was && was.left === next.left && was.top === next.top ? was : next));
    };
    settle.current();
  });
  useEffect(() => {
    const again = () => settle.current();
    window.addEventListener("resize", again);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    if (menu.current) observer?.observe(menu.current);
    return () => {
      window.removeEventListener("resize", again);
      observer?.disconnect();
    };
  }, []);
  const placed = at !== null;
  useEffect(() => {
    if (!placed) return;
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, [placed]);
  const style: CSSProperties = at
    ? {
        left: at.left,
        top: at.top,
        ...(settled
          ? { transition: "left var(--mc-duration) var(--mc-ease), top var(--mc-duration) var(--mc-ease)" }
          : {}),
      }
    : { left: 0, top: 0, visibility: "hidden" };
  return { menu, placed, style };
}

/** A bar for a shape: under it, or over it; only then at a side. */
export const UNDER_OR_OVER: readonly Side[] = ["under", "over", "right", "left"];
/** A panel for a shape: at its side, so the shape is seen changing; on a phone under it or over it. */
export const AT_ITS_SIDE: readonly Side[] = ["right", "left", "under", "over"];

/** The width there is from side to side, clear of an open panel or a column of buttons that is most of the height. */
export function widthFree({ bounds, blocks }: MenuRoom): number {
  const tall = blocks.filter((b) => b.bottom - b.top > (bounds.bottom - bounds.top) / 2);
  const atStart = (b: Spot) => b.left + b.right < bounds.left + bounds.right;
  const left = Math.max(bounds.left, ...tall.filter(atStart).map((b) => b.right + APART));
  const right = Math.min(bounds.right, ...tall.filter((b) => !atStart(b)).map((b) => b.left - APART));
  return Math.max(0, right - left);
}

/**
 * `usePlaced` for the options of a shape: `spot` is where the shape is on screen, `room` what there is round the figure.
 * They are never wider than the room is: a bar that needs more scrolls sideways.
 */
export function usePlacedBeside(spot: () => Spot | null, room: () => MenuRoom | null, sides: readonly Side[]) {
  const [widest, setWidest] = useState<number | undefined>(undefined);
  const { menu, placed, style } = usePlaced((size) => {
    const [shape, area] = [spot(), room()];
    if (!shape || !area) return null;
    const width = widthFree(area);
    if (width !== widest) setWidest(width);
    return besideShape({ ...size, width: Math.min(size.width, width) }, shape, area, sides);
  });
  return { menu, placed, style: { ...style, maxWidth: widest } };
}
