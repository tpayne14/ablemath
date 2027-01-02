/** Where a bar's menu goes, and how a long one is divided (Menu's `beside` and `avoid`). */

/** A place on screen to keep in view. */
export interface Keep {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Where the items' groups divide into two columns nearest to even: the index the second starts at (0: one group). */
export function halfway(items: readonly { heading?: string; groupStart?: boolean }[]): number {
  const starts = items.flatMap((item, i) => (i > 0 && (item.heading || item.groupStart) ? [i] : []));
  return starts.sort((a, b) => Math.abs(2 * a - items.length) - Math.abs(2 * b - items.length))[0] ?? 0;
}

/**
 * Where a bar's menu goes (`beside`): under its button or over it, whichever is away from `keep`; with no room there for
 * all of it, past the right or left side of `keep`, over or under the bar; else wherever most of it shows.
 */
export function placeBeside({
  size,
  left,
  from,
  bar,
  keep,
  preferAbove,
  edge,
  screen = { width: window.innerWidth, height: window.innerHeight },
}: {
  size: { width: number; height: number };
  /** Lined up with its button. */
  left: number;
  from: Keep;
  bar: Keep;
  keep: Keep | null;
  preferAbove: boolean;
  edge: number;
  screen?: { width: number; height: number };
}): { left: number; top: number; maxHeight?: number } {
  // Clear of the bar's own edge, not only of the button.
  const gap = 10;
  const below = [from.bottom + gap, screen.height - edge] as const;
  const above = [edge, from.top - gap] as const;
  const upward = keep ? bar.top < keep.top : preferAbove;
  const spots: { left: number; room: readonly [number, number]; up: boolean }[] = [
    { left, room: below, up: false },
    { left, room: above, up: true },
  ];
  if (upward) spots.reverse();
  if (keep) {
    const right = Math.max(left, keep.right + gap);
    const before = Math.min(left, keep.left - gap - size.width);
    for (const x of [right, before])
      if (x >= edge && x + size.width <= screen.width - edge)
        spots.push({ left: x, room: above, up: true }, { left: x, room: below, up: false });
    // Past the bar's end too: there it has the window's whole height, level with the bar.
    const whole = screen.height - 2 * edge;
    const level = Math.max(edge, Math.min((bar.top + bar.bottom - size.height) / 2, edge + whole - size.height));
    for (const x of [Math.max(keep.right, bar.right) + gap, Math.min(keep.left, bar.left) - gap - size.width])
      if (x >= edge && x + size.width <= screen.width - edge)
        spots.push({ left: x, room: [level, screen.height - edge], up: false });
  }
  const placed = spots.map(({ left, room, up }) => {
    const height = Math.min(size.height, Math.max(room[1] - room[0], 2 * edge));
    const top = up ? room[1] - height : room[0];
    const clear =
      !keep || top + height <= keep.top || top >= keep.bottom || left >= keep.right || left + size.width <= keep.left;
    return { left, top, height, clear };
  });
  const best =
    placed.find((p) => p.clear && p.height >= size.height) ??
    [...placed].sort((a, b) => Number(b.clear) - Number(a.clear) || b.height - a.height)[0]!;
  return { left: best.left, top: best.top, ...(best.height < size.height ? { maxHeight: best.height } : {}) };
}
