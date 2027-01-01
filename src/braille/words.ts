/**
 * What is written on an object, for braille (roadmap 2.17): its lines of words and formulas, as print. Kept apart
 * from the translators (wordsBraille.ts), which load only when braille is asked for.
 */
import { splitInlineMath, type TextPiece } from "../doc/inlineMath";
import { displayName } from "../doc/naming";
import { questionSlot } from "../doc/questionSlot";
import { stickerName } from "../doc/stickers";
import { effectiveTable } from "../doc/tablePoints";
import type { DocObject, WorkspaceDocument } from "../doc/types";
import { glossaryEntry } from "../math/glossary";

/** One line of what is written: words and formulas, and in a table the cells they are in. */
export type PrintLine = readonly (readonly TextPiece[])[];

const words = (value: string): TextPiece[] => [{ kind: "text", value }];

/** A text's lines, its formulas (`\( \)`) kept apart. */
function textLines(text: string): PrintLine[] {
  const lines: TextPiece[][] = [[]];
  for (const piece of splitInlineMath(text)) {
    if (piece.kind === "math") lines.at(-1)!.push(piece);
    else
      piece.value.split("\n").forEach((value, i) => {
        if (i) lines.push([]);
        if (value) lines.at(-1)!.push({ kind: "text", value });
      });
  }
  return lines.map((line) => [line]);
}

function lines(obj: DocObject, doc: WorkspaceDocument | undefined): PrintLine[] {
  switch (obj.type) {
    case "text":
    case "note":
    case "shape":
      return textLines(obj.text);
    case "glossaryCard": {
      const entry = glossaryEntry(obj.term);
      return entry
        ? [entry.word, entry.definition, "Example", entry.example.says].map((t) => [words(t)])
        : [[words(obj.term)]];
    }
    case "table": {
      // Row by row as it is shown, with the y column a linked graph fills in.
      const { cells, layout } = doc ? effectiveTable(doc, obj) : obj;
      const rows = layout === "across" ? (cells[0] ?? []).map((_, c) => cells.map((row) => row[c] ?? "")) : cells;
      if (!rows.some((row) => row.some((cell) => cell.trim()))) return [];
      // An empty cell is said, so the cells after it stay under their own headings.
      return rows.map((row) => row.map((cell) => splitInlineMath(cell.trim() || "blank")));
    }
    case "gridMath":
      // A row's boxes of math and signs side by side are one formula; a box of words is words.
      return obj.gridRows.map((row) => {
        const pieces: TextPiece[] = [];
        for (const cell of row.cells) {
          const content = cell.content.trim();
          if (!content) continue;
          const last = pieces.at(-1);
          if (cell.kind === "text") pieces.push({ kind: "text", value: pieces.length ? ` ${content}` : content });
          else if (last?.kind === "math")
            pieces[pieces.length - 1] = { kind: "math", latex: `${last.latex} ${content}` };
          else pieces.push({ kind: "math", latex: content });
        }
        return [pieces];
      });
    case "frame":
      return textLines(displayName(obj));
    case "question":
      return textLines(questionSlot()?.words(obj.questionId) ?? "");
    case "sticker":
      return textLines(stickerName(obj.sticker));
    default:
      return [];
  }
}

/** The lines written on an object, empty ones at the ends left off. None for an object with no words. */
export function printLines(obj: DocObject, doc?: WorkspaceDocument): PrintLine[] {
  const all = lines(obj, doc);
  const written = (line: PrintLine) => line.some((cell) => cell.some((p) => p.kind === "math" || p.value.trim()));
  const first = all.findIndex(written);
  return first < 0 ? [] : all.slice(first, all.findLastIndex(written) + 1);
}

/** Whether an object is one whose writing is brailled here (equations and systems have their own Nemeth). */
export function hasWords(obj: DocObject, doc?: WorkspaceDocument): boolean {
  return printLines(obj, doc).length > 0;
}
