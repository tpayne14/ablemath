/**
 * What is written on an object, in braille (roadmap 2.17): the words in UEB (ueb.ts), and any math among them in
 * Nemeth (nemeth.ts) between UEB's Nemeth opening indicator and terminator, as US math in braille is written.
 */
import type { TextPiece } from "../doc/inlineMath";
import { toNemeth } from "./nemeth";
import { toUebLine, type Grade } from "./ueb";
import type { PrintLine } from "./words";

/** Dots 456, 146 and dots 456, 156: "Nemeth begins" and "Nemeth ends" in UEB. */
export const NEMETH_OPEN = "⠸⠩";
export const NEMETH_CLOSE = "⠸⠱";

const BLANK = "⠀";
/** Between the cells of a table's row. */
const CELL_GAP = BLANK + BLANK;

export type WordsBraille =
  | { readonly ok: true; readonly cells: string; readonly math: boolean }
  | { readonly ok: false; readonly error: string };

class Unwritten extends Error {}

async function cellBraille(pieces: readonly TextPiece[], grade: Grade): Promise<string> {
  let out = "";
  for (const piece of pieces) {
    if (piece.kind === "text") {
      const result = await toUebLine(piece.value, grade);
      if (!result.ok) throw new Unwritten(`Can't write ${result.signs} in braille`);
      out += result.cells;
    } else {
      const result = await toNemeth(piece.latex);
      if (!result.ok) throw new Unwritten("Can't write the math in this in braille yet");
      // The indicators stand on their own: a blank cell on each side of each.
      if (out && !out.endsWith(BLANK)) out += BLANK;
      out += `${NEMETH_OPEN}${BLANK}${result.cells.replaceAll(" ", BLANK)}${BLANK}${NEMETH_CLOSE}`;
    }
  }
  return out;
}

/** The braille of lines of print, a line of braille for each. Never throws. */
export async function toWordsBraille(print: readonly PrintLine[], grade: Grade): Promise<WordsBraille> {
  if (!print.length) return { ok: false, error: "There is nothing to write in braille" };
  try {
    const out: string[] = [];
    for (const line of print) {
      const cells: string[] = [];
      for (const pieces of line) cells.push(await cellBraille(pieces, grade));
      out.push(cells.join(CELL_GAP));
    }
    const math = print.some((line) => line.some((cell) => cell.some((p) => p.kind === "math")));
    return { ok: true, cells: out.join("\n"), math };
  } catch (error) {
    return { ok: false, error: error instanceof Unwritten ? error.message : "Can't write that in braille just now" };
  }
}
