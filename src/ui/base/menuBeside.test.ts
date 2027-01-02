import { describe, expect, it } from "vitest";
import { halfway, placeBeside } from "./menuBeside";

/** A shape's bar on a 1366×650 laptop, over a shape in the lower half of the figure. */
const screen = { width: 1366, height: 650 };
const shape = { left: 340, top: 360, right: 640, bottom: 600 };
const bar = { left: 210, top: 292, right: 770, bottom: 348 };
const from = { left: 270, top: 298, right: 350, bottom: 342 };
const at = (size: { width: number; height: number }, more = {}) =>
  placeBeside({ size, left: from.left, from, bar, keep: shape, preferAbove: false, edge: 8, screen, ...more });

describe("where a bar's menu goes", () => {
  it("away from the shape: over a bar that is over it, under one that is under it", () => {
    expect(at({ width: 220, height: 150 })).toEqual({ left: 270, top: 138 });
    const under = { left: 340, top: 80, right: 640, bottom: 280 };
    expect(at({ width: 220, height: 150 }, { keep: under })).toEqual({ left: 270, top: 352 });
  });

  it("with no room there for all of it, past the end of the bar, whole and level with it", () => {
    expect(at({ width: 440, height: 400 })).toEqual({ left: 780, top: 120 });
    // No lower than the foot of the window, and no higher than its top.
    expect(at({ width: 440, height: 620 })).toEqual({ left: 780, top: 10 });
  });

  it("with no room anywhere, where most of it shows, clear of the shape, and it scrolls", () => {
    const phone = { width: 390, height: 844 };
    const low = { left: 8, top: 540, right: 382, bottom: 592 };
    const shown = placeBeside({
      size: { width: 240, height: 760 },
      left: 60,
      from: { left: 60, top: 546, right: 140, bottom: 586 },
      bar: low,
      keep: { left: 20, top: 380, right: 180, bottom: 528 },
      preferAbove: false,
      edge: 8,
      screen: phone,
    });
    expect(shown).toEqual({ left: 60, top: 596, maxHeight: 240 });
  });

  it("with nothing to keep in view, on the side asked for", () => {
    expect(at({ width: 220, height: 150 }, { keep: null })).toEqual({ left: 270, top: 352 });
    expect(at({ width: 220, height: 150 }, { keep: null, preferAbove: true })).toEqual({ left: 270, top: 138 });
  });
});

describe("a long menu's two columns", () => {
  const item = (more: { heading?: string; groupStart?: boolean } = {}) => more;
  it("divide between two groups, nearest to even", () => {
    const items = [
      item({ heading: "A" }),
      item(),
      item(),
      item({ heading: "B" }),
      item(),
      item({ groupStart: true }),
      item(),
    ];
    expect(halfway(items)).toBe(3);
  });
  it("don't divide one group", () => {
    expect(halfway([item({ heading: "A" }), item(), item()])).toBe(0);
  });
});
