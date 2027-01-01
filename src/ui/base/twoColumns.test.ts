import { describe, expect, it } from "vitest";
import { twoColumns } from "./twoColumns";

const group = (name: string, rows: number) => ({ name, options: Array.from({ length: rows }) });
const names = (columns: readonly { name: string }[][]) => columns.map((c) => c.map((g) => g.name).join(" "));

describe("twoColumns", () => {
  it("shares the groups out so that the taller column is as short as it can be, in order, the first group first", () => {
    const [math, writing, pictures, teachers] = [group("M", 9), group("W", 7), group("P", 3), group("T", 6)];
    expect(names(twoColumns([math, writing, pictures]))).toEqual(["M", "W P"]);
    expect(names(twoColumns([math, writing, pictures, teachers]))).toEqual(["M P", "W T"]);
  });

  it("leaves one group, or none, in one column", () => {
    expect(names(twoColumns([group("M", 9)]))).toEqual(["M"]);
    expect(twoColumns([])).toEqual([]);
  });
});
