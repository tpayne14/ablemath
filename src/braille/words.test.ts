import { beforeAll, describe, expect, it } from "vitest";
import { createFrame, createNote, createTable, createText } from "../doc/factories";
import { createGridMath } from "../doc/gridMath";
import { serveBrailleRules } from "../test/sreMaps";
import { serveLiblouis } from "../test/liblouisFiles";
import { printLines } from "./words";
import { NEMETH_CLOSE, NEMETH_OPEN, toWordsBraille } from "./wordsBraille";

beforeAll(() => {
  serveBrailleRules();
  serveLiblouis();
});

const at = { x: 0, y: 0 };
const cells = async (text: string) => {
  const result = await toWordsBraille(printLines(createText({ position: at, text })), "contracted");
  return result.ok ? result.cells : result.error;
};

describe("braille for what is written on an object", () => {
  it("keeps the lines of a text", async () => {
    expect(await cells("\nand the\n\nfor\n")).toBe("⠯⠀⠮\n\n⠿");
  });

  it("writes math in the text in Nemeth, between the indicators", async () => {
    // x + 1 is ⠭⠬⠂ in Nemeth (nemeth.test.ts).
    expect(await cells(String.raw`and \(x+1\) and`)).toBe(`⠯⠀${NEMETH_OPEN}⠀⠭⠬⠂⠀${NEMETH_CLOSE}⠀⠯`);
  });

  it("reads a table row by row, and says an empty cell", async () => {
    const table = createTable({
      position: at,
      cells: [
        ["x", "y"],
        ["1", ""],
      ],
    });
    const result = await toWordsBraille(printLines(table), "uncontracted");
    expect(result).toMatchObject({ ok: true, cells: "⠭⠀⠀⠽\n⠼⠁⠀⠀⠃⠇⠁⠝⠅" });
  });

  it("has nothing for an object with nothing written", () => {
    expect(printLines(createNote({ position: at, text: "  " }))).toEqual([]);
    expect(
      printLines(
        createTable({
          position: at,
          cells: [["", ""]],
        }),
      ),
    ).toEqual([]);
  });

  it("takes a frame's name and a row of grid math", () => {
    expect(printLines(createFrame({ position: at, size: { width: 10, height: 10 }, label: "Warm-up" }))).toEqual([
      [[{ kind: "text", value: "Warm-up" }]],
    ]);
    const grid = createGridMath({ position: at });
    const row = {
      id: "r",
      key: "a0",
      cells: [
        { id: "1", kind: "math" as const, content: "2x", span: 1 },
        { id: "2", kind: "sign" as const, content: "=", span: 1 },
        { id: "3", kind: "math" as const, content: "8", span: 1 },
        { id: "4", kind: "text" as const, content: "apples", span: 2 },
      ],
    };
    expect(printLines({ ...grid, gridRows: [row] })).toEqual([
      [
        [
          { kind: "math", latex: "2x = 8" },
          { kind: "text", value: " apples" },
        ],
      ],
    ]);
  });
});
