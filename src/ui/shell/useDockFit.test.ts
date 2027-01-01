import { describe, expect, it } from "vitest";
import { dockFit } from "./useDockFit";

describe("dockFit", () => {
  it("centers the dock when both sides have room for the wider corner", () => {
    expect(dockFit(1280, 52, 700, 180)).toEqual({ beside: true, marginLeft: 188, marginRight: 188 });
  });

  it("moves it over just far enough to clear the wider corner", () => {
    expect(dockFit(1008, 52, 700, 180)).toEqual({ beside: true, marginLeft: 120, marginRight: 188 });
    expect(dockFit(1008, 180, 700, 52)).toEqual({ beside: true, marginLeft: 188, marginRight: 120 });
  });

  it("puts the corners above it when it doesn't fit between them", () => {
    expect(dockFit(1008, 52, 700, 300)).toEqual({ beside: false });
  });
});
