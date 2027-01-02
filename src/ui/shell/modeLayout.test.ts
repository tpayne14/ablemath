import { describe, expect, it } from "vitest";
import { bottomMargin, PANEL_ROOM, sideIsBetter, sideMargins, type SideRoom } from "./modeLayout";

/** A small laptop's window (1366×650), less the mode's top row, and a square graph. */
const base: SideRoom = {
  area: { width: 1366, height: 574 },
  content: { width: 400, height: 400 },
  dock: 78,
  rail: 78,
  tray: 232,
  panel: false,
  margin: 12,
};
/** Where the graph is: in the middle of the stage, as big as it fits. */
function card(room: SideRoom) {
  const { left, right, names } = sideMargins(room);
  const stage = room.area.width - left - right;
  const k = Math.min(
    (stage - 2 * room.margin) / room.content.width,
    (room.area.height - 2 * room.margin) / room.content.height,
  );
  const width = room.content.width * k;
  const start = left + (stage - width) / 2;
  return { start, end: start + width, height: room.content.height * k, names };
}

describe("a mode's layout with the tools at the side", () => {
  it("gives a square graph the whole height, in the middle of the window", () => {
    const c = card(base);
    expect(c.height).toBeCloseTo(550, 0);
    expect((c.start + c.end) / 2).toBeCloseTo(683, 0);
    expect(c.names).toBe(true);
  });

  it("keeps a wide figure clear of the trays, off the middle by no more than that takes", () => {
    const c = card({ ...base, content: { width: 480, height: 360 } });
    expect(c.height).toBeCloseTo(550, 0);
    expect(c.start).toBeGreaterThanOrEqual(78 + 232);
    expect(c.start).toBeLessThan(78 + 232 + 20);
    expect(c.end).toBeLessThanOrEqual(1366 - 78);
  });

  it("gives an open panel its room", () => {
    const c = card({ ...base, panel: true });
    expect(c.end).toBeLessThanOrEqual(1366 - 78 - PANEL_ROOM);
    expect(c.height).toBeCloseTo(550, 0);
  });

  it("shows the trays as icons where their names would make a wide number line smaller", () => {
    const c = card({ ...base, content: { width: 560, height: 120 } });
    expect(c.names).toBe(false);
    expect(c.start).toBeGreaterThanOrEqual(78 + 66);
    expect(c.end).toBeLessThanOrEqual(1366 - 78);
  });
});

describe("where the tools go", () => {
  const at = (width: number, height: number) =>
    sideIsBetter({ area: { width, height }, dock: 78, rail: 78, margin: 12, foot: 78 });
  it("is the side on a laptop", () => {
    expect(at(1366, 580)).toBe(true);
    expect(at(1440, 710)).toBe(true);
    expect(at(1920, 880)).toBe(true);
  });
  it("is the side on a tablet held sideways", () => {
    expect(at(1180, 750)).toBe(true);
    expect(at(1024, 698)).toBe(true);
  });
  it("is the bottom where what is left is about as tall as it is wide", () => {
    expect(at(1040, 830)).toBe(false);
    expect(at(800, 800)).toBe(false);
  });
  it("is the bottom where the tools' names under big buttons make a wide column", () => {
    const big = { dock: 215, rail: 101, margin: 12, foot: 102 };
    expect(sideIsBetter({ area: { width: 1366, height: 730 }, ...big })).toBe(false);
  });
});

describe("a side panel with the tools along the bottom", () => {
  const room = { area: { width: 1366, height: 440 }, margin: 12 };
  it("takes nothing from a graph that leaves it room already", () => {
    expect(bottomMargin({ ...room, content: { width: 400, height: 400 }, panel: true })).toBe(0);
    expect(bottomMargin({ ...room, content: { width: 400, height: 400 }, panel: false })).toBe(0);
  });
  it("takes its room from one that doesn't", () => {
    expect(bottomMargin({ ...room, content: { width: 560, height: 120 }, panel: true })).toBe(PANEL_ROOM);
  });
});
