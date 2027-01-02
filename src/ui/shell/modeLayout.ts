import { useLayoutEffect, useState, type RefObject } from "react";
import { useMediaQuery } from "../../settings/settings";

/**
 * How a mode (Interactive graphing, Geometry) shares out its window. On a screen wider than it is tall, a laptop, height
 * is what runs short: the tools stand in a column at the left, zoom and undo in one at the right, and the graph or
 * figure has the whole height between them (the owner, 2 January 2027). On a phone, a tablet held upright, or with text
 * or buttons too big for the column, the tools are along the bottom.
 */

/** What a side panel takes: its own 300 px and the space beside it. */
export const PANEL_ROOM = 312;
/** The space round the columns (0.75rem), at the usual text size. */
const GAP = 12;

interface Size {
  readonly width: number;
  readonly height: number;
}

const fit = (content: Size, width: number, height: number) =>
  Math.max(0, Math.min(width / content.width, height / content.height));

export interface SideRoom {
  /** What is between the top row and the window's foot. */
  readonly area: Size;
  /** The graph or figure, at its own size. */
  readonly content: Size;
  /** The tools' column and the one of zoom and undo, each with the space at its outer side. */
  readonly dock: number;
  readonly rail: number;
  /** The widest of the tools' trays of options, names and all (0: no tool has any). */
  readonly tray: number;
  readonly panel: boolean;
  /** The space kept round the graph or figure. */
  readonly margin: number;
  /** The space round the columns, which grows with the text. */
  readonly gap?: number;
}

/**
 * The stage's two side margins with the tools at the side. The graph or figure is in the middle of the stage, and the
 * stage is as near the middle of the window as it can be: clear of the two columns, of an open panel, and of the trays
 * (so one that opens never covers the graph, and the graph never moves for it). Where the trays' names would cost the
 * graph more than a little of its size, they show their icons only (`names`).
 */
export function sideMargins({ area, content, dock, rail, tray, panel, margin, gap = GAP }: SideRoom): {
  left: number;
  right: number;
  names: boolean;
} {
  const end = rail + (panel ? PANEL_ROOM : 0);
  const room = (tools: number) => area.width - dock - tools - end;
  const size = (tools: number) => fit(content, room(tools) - 2 * margin, area.height - 2 * margin);
  // Without names a tray is as wide as the tools' column.
  const icons = tray ? Math.min(tray, dock - gap) : 0;
  const names = size(tray) >= 0.94 * size(icons);
  const start = dock + (names ? tray : icons);
  const half = (content.width * size(names ? tray : icons)) / 2 + margin;
  const middle = Math.max(start + half, Math.min(area.width / 2, area.width - end - half));
  const reach = Math.max(half, Math.min(middle - start, area.width - end - middle));
  return { left: Math.floor(middle - reach), right: Math.floor(area.width - middle - reach), names };
}

/** A figure's usual shape, to judge a window by: the tools are in the same place whatever it is that is open. */
const USUAL: Size = { width: 4, height: 3 };

/**
 * Whether the window is better used with the tools at the side: as big a figure as with them along the bottom, or nearly
 * (`foot` is what they take there). A window about as tall as it is wide has more room along the bottom. With a panel
 * open the figure may be somewhat smaller, but not a lot: names under big buttons make a wide column. Judged for both at
 * once, so the tools never move when a panel opens.
 */
export function sideIsBetter({
  foot,
  ...room
}: Omit<SideRoom, "content" | "panel" | "tray"> & { foot: number }): boolean {
  const { area, margin } = room;
  const share = (panel: boolean) => {
    // The trays as icons: as wide as the column. (Their names' width isn't the same along the bottom.)
    const { left, right } = sideMargins({ ...room, tray: room.dock - (room.gap ?? GAP), content: USUAL, panel });
    const beside = fit(USUAL, area.width - left - right - 2 * margin, area.height - 2 * margin);
    const width = area.width - (panel ? PANEL_ROOM : 0);
    return beside / fit(USUAL, width - 2 * margin, area.height - foot - 2 * margin);
  };
  return share(false) >= 0.95 && share(true) >= 0.66;
}

/**
 * The stage's right margin with the tools along the bottom: an open side panel takes its room from the graph only where
 * the graph, in the middle, doesn't leave it that room already.
 */
export function bottomMargin({
  area,
  content,
  panel,
  margin,
}: Pick<SideRoom, "area" | "content" | "panel" | "margin">) {
  if (!panel) return 0;
  const width = content.width * fit(content, area.width - 2 * margin, area.height - 2 * margin);
  return (area.width - width) / 2 >= PANEL_ROOM + margin ? 0 : PANEL_ROOM;
}

export interface ModeLayout {
  /** The tools are at the side. */
  readonly side: boolean;
  /** Their trays show names, not only icons. */
  readonly names: boolean;
  readonly margins: { marginLeft: number; marginRight: number };
  /** How far from the right edge a side panel stands. */
  readonly panelEnd: number;
}

const START: ModeLayout = { side: false, names: true, margins: { marginLeft: 0, marginRight: 0 }, panelEnd: GAP };

/**
 * Works the layout out from the mode's own parts, as they are drawn: the area under the top row (`[data-mode-area]`),
 * the stage, the dock (`[data-mode-dock]`), its trays' widths and the corners. Measured before anything is painted.
 */
export function useModeLayout({
  root,
  stage,
  content,
  panel,
  margin,
}: {
  root: RefObject<HTMLElement | null>;
  stage: RefObject<HTMLElement | null>;
  content: Size;
  /** A side panel is open (not on a phone, where it is over or under the graph). */
  panel: boolean;
  margin: number;
}): ModeLayout {
  const wide = useMediaQuery("(width >= 48rem) and (min-aspect-ratio: 1/1)");
  const [layout, setLayout] = useState<ModeLayout>(START);
  const { width: cw, height: ch } = content;
  useLayoutEffect(() => {
    const mode = root.current;
    if (!mode || typeof ResizeObserver === "undefined") return;
    const area = mode.querySelector<HTMLElement>("[data-mode-area]");
    const dock = mode.querySelector<HTMLElement>("[data-mode-dock]");
    const tools = dock?.querySelector<HTMLElement>('nav > [role="group"]');
    const corners = mode.querySelector<HTMLElement>("[data-mode-corners]");
    if (!area || !dock || !tools || !corners) return;
    const measure = () => {
      // The columns' own padding is in rem, so it is twice as wide with the text at 200%.
      const gap = (GAP / 16) * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
      const room = { width: area.offsetWidth, height: area.offsetHeight };
      // The column's height, whichever way the tools stand now: each one is as tall either way, and a line between two
      // groups takes 9 px. Then the island's own padding and edge, and the foot of the window.
      const nav = tools.parentElement!;
      const style = getComputedStyle(tools);
      const between = parseFloat(style.rowGap) || 0;
      const parts = [...tools.children].filter((c): c is HTMLElement => !c.matches("[data-mode-tray]"));
      const column =
        parts.reduce((n, c) => n + (c.matches("button") ? c.offsetHeight : 9) + between, -between) +
        2 * (parseFloat(getComputedStyle(nav).paddingTop) || 0) +
        2 +
        gap;
      // Zoom, and undo over redo.
      const zoom = corners.firstElementChild as HTMLElement;
      const undo = corners.querySelector<HTMLElement>('[data-testid="history-island"] button');
      const rail = zoom.offsetHeight + 2 * (undo?.offsetHeight ?? 0) + 3 * gap;
      // Each column is as wide as its widest button and the island round it, with a space at both sides.
      const island = 2 * (parseFloat(getComputedStyle(nav).paddingLeft) || 0) + 2 + 2 * gap;
      const tray = mode.querySelector<HTMLElement>("[data-mode-tray-room]")?.offsetWidth ?? 0;
      const columns = {
        dock: Math.max(...parts.map((c) => (c.matches("button") ? c.offsetWidth : 0))) + island,
        rail: (undo?.offsetWidth ?? 0) + island,
        tray: tray ? tray + gap : 0,
      };
      const foot = Math.max(...parts.map((c) => (c.matches("button") ? c.offsetHeight : 0))) + island;
      const side =
        wide &&
        column <= room.height &&
        rail <= room.height &&
        sideIsBetter({ area: room, margin, gap, foot, dock: columns.dock, rail: columns.rail });
      const spaces = { area: room, content: { width: cw, height: ch }, panel, margin, gap };
      let next: ModeLayout;
      if (side) {
        const { left, right, names } = sideMargins({ ...spaces, ...columns });
        next = { side, names, margins: { marginLeft: left, marginRight: right }, panelEnd: columns.rail };
      } else {
        const stageHeight = stage.current?.offsetHeight ?? room.height;
        const right = bottomMargin({ ...spaces, area: { width: room.width, height: stageHeight } });
        next = { side, names: true, margins: { marginLeft: 0, marginRight: right }, panelEnd: gap };
      }
      setLayout((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const el of [area, tools, corners]) watch.observe(el);
    const trays = mode.querySelector("[data-mode-tray-room]");
    if (trays) watch.observe(trays);
    if (stage.current) watch.observe(stage.current);
    return () => watch.disconnect();
  }, [root, stage, wide, cw, ch, panel, margin, layout.side]);
  return layout;
}
