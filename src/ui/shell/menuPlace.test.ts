import { describe, expect, it } from "vitest";
import {
  AT_ITS_SIDE,
  besideGraph,
  besideShape,
  underGraph,
  underPiece,
  UNDER_OR_OVER,
  widthFree,
  type MenuRoom,
} from "./menuPlace";

/** A 1366×650 laptop window with a 430 px square graph in its middle. */
const room: MenuRoom = {
  card: { left: 468, right: 898, top: 80, bottom: 510 },
  bounds: { left: 12, right: 1354, top: 74, bottom: 580 },
  blocks: [
    { left: 12, right: 52, top: 466, bottom: 638 },
    { left: 1256, right: 1354, top: 584, bottom: 638 },
  ],
};
const at = (x: number, y: number) => ({ left: x, right: x, top: y, bottom: y });
const size = { width: 288, height: 180 };

describe("where a piece's options go", () => {
  it("beside the graph, level with the piece, on the nearer side", () => {
    expect(besideGraph(size, at(700, 300), room)).toEqual({ left: 910, top: 210 });
    expect(besideGraph(size, at(500, 300), room)).toEqual({ left: 168, top: 210 });
  });

  it("no higher than the top row and no lower than the tools", () => {
    expect(besideGraph(size, at(880, 85), room)).toEqual({ left: 910, top: 74 });
    expect(besideGraph(size, at(880, 505), room)).toEqual({ left: 910, top: 400 });
  });

  it("under a panel that is in the way, or on the other side", () => {
    const sliders = { left: 1054, right: 1354, top: 74, bottom: 230 };
    const shifted = { ...room, blocks: [...room.blocks, sliders] };
    expect(besideGraph(size, at(880, 150), shifted)).toEqual({ left: 910, top: 238 });
    const tall = { ...shifted, blocks: [...room.blocks, { ...sliders, bottom: 480 }] };
    expect(besideGraph(size, at(880, 150), tall)).toEqual({ left: 168, top: 74 });
  });

  it("not beside a graph as wide as the window: under it, or over it", () => {
    const line: MenuRoom = { ...room, card: { left: 16, right: 1350, top: 150, bottom: 450 } };
    const bar = { width: 560, height: 56 };
    expect(besideGraph(size, at(700, 300), line)).toBeNull();
    expect(underGraph(bar, at(700, 300), line)).toEqual({ left: 420, top: 458 });
    const low = { ...line, card: { ...line.card, bottom: 530 } };
    expect(underGraph(bar, at(700, 300), low)).toEqual({ left: 420, top: 86 });
    expect(underGraph(bar, at(700, 300), { ...low, card: { ...low.card, top: 90 } })).toBeNull();
  });

  it("with no room anywhere else, under the piece, or over it at the foot of the screen", () => {
    const screen = { width: 390, height: 844 };
    const bar = { width: 300, height: 110 };
    expect(underPiece(bar, at(200, 300), screen)).toEqual({ left: 50, top: 328 });
    expect(underPiece(bar, at(380, 800), screen)).toEqual({ left: 82, top: 662 });
  });
});

describe("where a shape's options go", () => {
  /** A 1366×650 laptop with the tools at the side and a figure the whole height between. */
  const figure: MenuRoom = {
    card: { left: 312, right: 1054, top: 82, bottom: 638 },
    bounds: { left: 76, right: 1358, top: 78, bottom: 638 },
    blocks: [{ left: 1292, right: 1354, top: 330, bottom: 638 }],
  };
  const shape = { left: 340, right: 640, top: 360, bottom: 600 };
  const bar = { width: 560, height: 56 };
  const panel = { width: 288, height: 210 };

  it("a bar: under the shape, or over it where there is no room under it", () => {
    const high = { ...shape, top: 120, bottom: 360 };
    expect(besideShape(bar, high, figure, UNDER_OR_OVER)).toEqual({ left: 210, top: 372 });
    expect(besideShape(bar, shape, figure, UNDER_OR_OVER)).toEqual({ left: 210, top: 292 });
  });

  it("a panel: at the shape's right, or its left where that has no room, level with it", () => {
    expect(besideShape(panel, shape, figure, AT_ITS_SIDE)).toEqual({ left: 652, top: 375 });
    const right = { ...shape, left: 800, right: 1100 };
    expect(besideShape(panel, right, figure, AT_ITS_SIDE)).toEqual({ left: 500, top: 375 });
  });

  it("moved along to clear the zoom buttons or an open panel", () => {
    const open = { left: 990, right: 1290, top: 78, bottom: 638 };
    const withPanel = { ...figure, blocks: [...figure.blocks, open] };
    const near = { ...shape, left: 660, right: 960 };
    expect(besideShape(bar, near, withPanel, UNDER_OR_OVER)).toEqual({ left: 422, top: 292 });
    expect(besideShape(panel, near, withPanel, AT_ITS_SIDE)).toEqual({ left: 360, top: 375 });
  });

  it("over a shape that fills the figure, at the end that covers less of it", () => {
    const whole = { left: 312, right: 1054, top: 82, bottom: 600 };
    expect(besideShape(bar, whole, figure, ["under", "over"]).top).toBe(582);
    expect(besideShape(bar, { ...whole, top: 120, bottom: 638 }, figure, ["under", "over"]).top).toBe(78);
  });

  it("no wider than the room beside an open panel, or the zoom buttons where they stand in a column", () => {
    expect(widthFree(figure)).toBe(1208);
    expect(widthFree({ ...figure, blocks: [{ left: 1256, right: 1354, top: 584, bottom: 638 }] })).toBe(1282);
    const open = { left: 448, right: 748, top: 78, bottom: 700 };
    const tablet = { ...figure, bounds: { left: 8, right: 760, top: 78, bottom: 700 }, blocks: [open] };
    expect(widthFree(tablet)).toBe(432);
    // Zoom is at the other side with the tools along the bottom.
    const zoom = { left: 8, right: 72, top: 300, bottom: 700 };
    expect(widthFree({ ...tablet, blocks: [zoom] })).toBe(680);
  });
});
