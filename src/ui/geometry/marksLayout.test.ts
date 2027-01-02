import { describe, expect, it } from "vitest";
import { keptSpot, placeCrossings, type CrossingSpot } from "./marksLayout";

const spot = (
  key: string,
  at: { x: number; y: number },
  anchor: { x: number; y: number },
  hidden = true,
): CrossingSpot => ({
  key,
  which: "length",
  name: key,
  value: "1",
  label: hidden ? { kind: "hidden" } : { kind: "value", text: "1" },
  labelAt: at,
  anchor,
  arcs: [],
  square: null,
  ticks: [],
});

const size = () => ({ w: 44, h: 44 });

describe("placeCrossings", () => {
  it("keeps every + when nothing crowds it", () => {
    const laid = [spot("a", { x: 0, y: -40 }, { x: 0, y: 0 }), spot("b", { x: 200, y: 0 }, { x: 160, y: 0 })];
    expect(placeCrossings(laid, [], size, 8, 16)).toEqual(laid);
  });

  it("nudges a + that crowds a corner along its own direction, never dropping it", () => {
    // A corner button 44 across sits right where the + would go; the + points up from its anchor.
    const laid = [spot("a", { x: 0, y: -40 }, { x: 0, y: 0 })];
    const kept = placeCrossings(laid, [{ x: 0, y: -40, w: 44, h: 44 }], size, 8, 16);
    expect(kept).toHaveLength(1);
    expect(kept[0]!.labelAt.x).toBe(0);
    expect(kept[0]!.labelAt.y).toBeLessThanOrEqual(-40 - 48);
  });

  it("keeps all the +s of a line crossing a side at its middle, clear of each other", () => {
    // A level side's middle, with a line across it: two lengths on one side of the crossing, two angles.
    const laid = [
      spot("len-1", { x: 0, y: -36 }, { x: 0, y: 0 }),
      spot("len-2", { x: 0, y: 36 }, { x: 0, y: 0 }),
      spot("ang-1", { x: 40, y: -40 }, { x: 0, y: 0 }),
      spot("ang-2", { x: -40, y: 40 }, { x: 0, y: 0 }),
    ];
    const kept = placeCrossings(laid, [], size, 8, 16);
    expect(kept.map((c) => c.key)).toEqual(laid.map((c) => c.key));
    for (const a of kept)
      for (const b of kept)
        if (a !== b)
          expect(Math.abs(a.labelAt.x - b.labelAt.x) >= 48 || Math.abs(a.labelAt.y - b.labelAt.y) >= 48).toBe(true);
  });

  it("leaves a + out only when no spot within a few steps is clear", () => {
    const wall = [{ x: 0, y: 0, w: 2000, h: 2000 }];
    expect(placeCrossings([spot("a", { x: 0, y: -40 }, { x: 0, y: 0 })], wall, size, 8, 16)).toEqual([]);
  });

  it("never moves a value that's shown", () => {
    const laid = [spot("a", { x: 0, y: -40 }, { x: 0, y: 0 }, false)];
    expect(placeCrossings(laid, [{ x: 0, y: -40, w: 44, h: 44 }], size, 8, 16)).toEqual(laid);
  });
});

describe("keptSpot", () => {
  const corners = [
    { x: 0, y: 200 },
    { x: 300, y: 200 },
    { x: 150, y: 0 },
  ];
  const middle = { x: 150, y: 133 };
  const size = { w: 90, h: 16 };

  it("is the shape's middle when nothing is written there", () => {
    expect(keptSpot({ corners, middle, labels: [], size })).toEqual(middle);
  });

  it("moves up or down past a measurement, staying in the shape", () => {
    const at = keptSpot({ corners, middle, labels: [{ x: 150, y: 133, w: 40, h: 20 }], size });
    expect(at.x).toBe(150);
    expect(Math.abs(at.y - 133)).toBeGreaterThanOrEqual(18);
    expect(at.y + 8).toBeLessThanOrEqual(200);
  });

  it("goes under a shape too small for it, and under the length written there", () => {
    const small = corners.map((c) => ({ x: c.x / 5, y: c.y / 5 }));
    const at = keptSpot({ corners: small, middle: { x: 30, y: 27 }, labels: [{ x: 30, y: 60, w: 12, h: 20 }], size });
    expect(at).toEqual({ x: 30, y: 86 });
  });
});
