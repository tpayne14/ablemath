import { describe, expect, it } from "vitest";
import { placeScanPanel, type Spot } from "./scanPlace";

const box = (left: number, top: number, width: number, height: number): Spot => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const size = { width: 360, height: 52 };

describe("where the scanning panel stands", () => {
  it("is in the top row, just before the buttons at the top right", () => {
    const at = placeScanPanel({
      size,
      anchor: box(1218, 8, 140, 52),
      row: [box(8, 8, 395, 52)],
      window: { width: 1366, height: 650 },
    });
    expect(at).toEqual({ left: 1218 - 8 - 360, top: 8 });
  });

  it("is under those buttons where the row has no room for it", () => {
    const at = placeScanPanel({
      size,
      anchor: box(620, 8, 140, 52),
      row: [box(8, 8, 395, 52)],
      window: { width: 768, height: 1024 },
    });
    expect(at).toEqual({ left: 760 - 360, top: 68 });
  });

  it("minds only what is in that row: a hint on a line of its own takes no room from it", () => {
    const at = placeScanPanel({
      size,
      anchor: box(900, 8, 100, 52),
      row: [box(8, 8, 200, 52), box(300, 70, 500, 40)],
      window: { width: 1008, height: 700 },
    });
    expect(at).toEqual({ left: 900 - 8 - 360, top: 8 });
  });

  it("stays on a phone's screen", () => {
    const at = placeScanPanel({
      size,
      anchor: box(240, 8, 142, 52),
      row: [box(8, 8, 110, 52)],
      window: { width: 390, height: 844 },
    });
    expect(at.left).toBeGreaterThanOrEqual(8);
    expect(at.left + size.width).toBeLessThanOrEqual(390 - 8);
    expect(at.top).toBe(68);
  });

  it("is at the bottom, in the middle, over a dialog or on a page with no such buttons", () => {
    const at = placeScanPanel({ size, anchor: null, row: [], window: { width: 1000, height: 700 } });
    expect(at).toEqual({ left: 320, top: 700 - 8 - 52 });
  });

  it("is above the on-screen keyboard there", () => {
    const at = placeScanPanel({ size, anchor: null, row: [], window: { width: 1000, height: 700 }, foot: 290 });
    expect(at.top).toBe(700 - 290 - 8 - 52);
  });

  it("stands beside an open menu that reaches its place, and under it on a phone", () => {
    const laptop = { anchor: box(1218, 8, 140, 52), row: [box(8, 8, 395, 52)], window: { width: 1366, height: 650 } };
    expect(placeScanPanel({ size, ...laptop, popup: box(714, 16, 556, 570) })).toEqual({
      left: 714 - 8 - 360,
      top: 68,
    });
    // One that doesn't reach it changes nothing.
    expect(placeScanPanel({ size, ...laptop, popup: box(400, 300, 200, 200) })).toEqual({ left: 850, top: 8 });
    const phone = { anchor: box(240, 8, 142, 52), row: [box(8, 8, 110, 52)], window: { width: 390, height: 844 } };
    expect(placeScanPanel({ size, ...phone, popup: box(8, 60, 374, 400) }).top).toBe(468);
    // No room anywhere: it stays where it was, over the menu.
    expect(placeScanPanel({ size, ...phone, popup: box(8, 60, 374, 780) }).top).toBe(68);
  });
});
