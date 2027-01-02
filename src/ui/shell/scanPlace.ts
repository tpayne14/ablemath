export interface Spot {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The space kept between the scanning panel and what is beside it, and the edge of the window. */
const GAP = 8;

/**
 * Where the scanning panel stands: at the end of the top row, just before the buttons at the top right (`anchor`), on the
 * board and in a mode alike, so a switch user always looks in one place. Where the row has no room for it beside what is
 * in it (`row`: the command field, a mode's Done and name), it is under those buttons. Over a dialog, and on the class
 * pages, which have no such buttons (`anchor` null), it is at the bottom, in the middle, above an on-screen keyboard
 * (`foot` is the keyboard's height): a dialog ends above it, so it covers nothing in it. An open menu that reaches the
 * place (`popup`: the Add menu on a laptop) has it beside the menu while it is open.
 */
export function placeScanPanel({
  size,
  anchor,
  row,
  window,
  foot = 0,
  popup = null,
}: {
  size: { width: number; height: number };
  anchor: Spot | null;
  row: readonly Spot[];
  window: { width: number; height: number };
  foot?: number;
  popup?: Spot | null;
}): { left: number; top: number } {
  const keepIn = (left: number) => Math.max(GAP, Math.min(left, window.width - GAP - size.width));
  if (!anchor)
    return {
      left: Math.round(keepIn((window.width - size.width) / 2)),
      top: Math.round(Math.max(GAP, window.height - foot - GAP - size.height)),
    };
  const middle = (anchor.top + anchor.bottom) / 2;
  const taken = row.filter((b) => b.top < middle && b.bottom > middle).map((b) => b.right);
  const end = Math.max(0, ...taken) + GAP;
  const inRow = Math.round(Math.max(GAP / 2, middle - size.height / 2));
  const under = Math.round(anchor.bottom + GAP);
  const left = anchor.left - GAP - size.width;
  const home =
    left >= end
      ? { left: Math.round(left), top: inRow }
      : { left: Math.round(keepIn(anchor.right - size.width)), top: under };
  const covers = (at: { left: number; top: number }) =>
    popup !== null &&
    at.left < popup.right &&
    at.left + size.width > popup.left &&
    at.top < popup.bottom &&
    at.top + size.height > popup.top;
  if (!popup || !covers(home)) return home;
  // Beside the menu, as high as it can be; where there is no room beside it (a phone), under it; else where it was.
  const beside = Math.round(popup.left - GAP - size.width);
  const spots = [
    ...(beside >= end ? [{ left: beside, top: inRow }] : []),
    ...(beside >= GAP ? [{ left: beside, top: under }] : []),
    ...(popup.bottom + GAP + size.height <= window.height - foot - GAP
      ? [{ left: home.left, top: Math.round(popup.bottom + GAP) }]
      : []),
  ];
  return spots.find((s) => !covers(s)) ?? home;
}
