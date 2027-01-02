import { describe, expect, it } from "vitest";
import { besideGraph, underGraph, underPiece, type MenuRoom } from "./menuPlace";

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
