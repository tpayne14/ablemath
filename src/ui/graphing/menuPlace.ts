/**
 * Where a piece's options go in Interactive graphing: beside the graph, level with the piece, so they never cover the
 * graph itself. Where there is no room beside it (a phone, a number line as wide as the window), under the graph or
 * over it; and only when that has no room either, over the graph, under the piece.
 */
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

function fits({ left, top }: Place, size: Size, { card, bounds, blocks }: MenuRoom): boolean {
  const [right, bottom] = [left + size.width, top + size.height];
  if (left < bounds.left || right > bounds.right || top < bounds.top || bottom > bounds.bottom) return false;
  return [card, ...blocks].every(
    (b) => right <= b.left || left >= b.right || bottom <= b.top || top >= b.bottom, // clear of it
  );
}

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
