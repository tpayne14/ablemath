/**
 * Unified English Braille for words (roadmap 2.17), contracted (grade 2) or uncontracted (grade 1), by liblouis:
 * the standard braille translator (LGPL-2.1-or-later), built to WebAssembly from its unchanged source
 * (scripts/build-liblouis.sh). The translator and its tables are the app's own files, fetched from this site only,
 * and only when braille is first asked for. The Content-Security-Policy allows WebAssembly for it
 * ('wasm-unsafe-eval'; docs/security-design.md).
 */
import type { Liblouis } from "./liblouis/liblouis";
import wasmUrl from "./liblouis/liblouis.wasm?url";

export type Grade = "contracted" | "uncontracted";

const TABLE_DIR = "/liblouis/tables";
const TABLES: Readonly<Record<Grade, string>> = {
  uncontracted: `${TABLE_DIR}/unicode.dis,${TABLE_DIR}/en-ueb-g1.ctb`,
  contracted: `${TABLE_DIR}/unicode.dis,${TABLE_DIR}/en-ueb-g2.ctb`,
};

/** liblouis's LOU_LOG_ERROR: its notes and warnings about the tables are not for the console. */
const LOG_ERRORS = 40000;
/** liblouis's `noUndefined` mode: a sign the table has no cells for is left out, not written as its code number. */
const NO_UNDEFINED = 128;

async function fetched(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

let loading: Promise<Liblouis> | undefined;

function load(): Promise<Liblouis> {
  loading ??= (async () => {
    const [{ default: create }, wasmBinary, index] = await Promise.all([
      import("./liblouis/liblouis.js"),
      fetched(wasmUrl),
      fetched(`${TABLE_DIR}/index.txt`),
    ]);
    const names = new TextDecoder().decode(index).split("\n").filter(Boolean);
    const tables = await Promise.all(names.map(async (name) => [name, await fetched(`${TABLE_DIR}/${name}`)] as const));
    const louis = await create({ wasmBinary, print: () => undefined, printErr: () => undefined });
    louis._lou_setLogLevel(LOG_ERRORS);
    louis.FS.mkdir("/liblouis");
    louis.FS.mkdir(TABLE_DIR);
    for (const [name, data] of tables) louis.FS.writeFile(`${TABLE_DIR}/${name}`, data);
    return louis;
  })();
  // A file that couldn't be fetched is tried again the next time.
  loading.catch(() => (loading = undefined));
  return loading;
}

/** One line (no line breaks) through one table. Throws if the table can't be used. */
function translate(louis: Liblouis, tables: string, line: string, mode: number): string {
  const codes = Uint32Array.from([...line], (c) => c.codePointAt(0)!);
  // Room for the cells: braille is rarely more than a few times longer than print.
  let room = codes.length * 8 + 64;
  for (;;) {
    const list = louis.stringToNewUTF8(tables);
    const input = louis._malloc(codes.length * 4 + 4);
    const output = louis._malloc(room * 4);
    const lengths = louis._malloc(8);
    try {
      louis.HEAPU32.set(codes, input / 4);
      louis.HEAP32[lengths / 4] = codes.length;
      louis.HEAP32[lengths / 4 + 1] = room;
      if (!louis._lou_translateString(list, input, lengths, output, lengths + 4, 0, 0, mode))
        throw new Error("liblouis could not translate");
      // All of the print read: otherwise the cells didn't fit, and the end would be missing.
      if (louis.HEAP32[lengths / 4]! >= codes.length) {
        const cells = louis.HEAPU32.subarray(output / 4, output / 4 + louis.HEAP32[lengths / 4 + 1]!);
        return Array.from(cells, (c) => String.fromCodePoint(c)).join("");
      }
    } finally {
      for (const pointer of [list, input, output, lengths]) louis._free(pointer);
    }
    room *= 2;
  }
}

export type Words =
  | { readonly ok: true; readonly cells: string }
  /** `signs`: the characters there are no cells for, if that is why. */
  | { readonly ok: false; readonly signs: string };

/**
 * One line of print in UEB braille cells (Unicode braille; a space is the blank cell). A sign liblouis has no cells
 * for is never left out or written as a code number: the line is refused and the signs named.
 */
export async function toUebLine(line: string, grade: Grade): Promise<Words> {
  if (!line) return { ok: true, cells: "" };
  const louis = await load();
  const tables = TABLES[grade];
  // Line breaks and tabs are spaces here, and other control characters are nothing to write.
  const print = line.replace(/\s/g, " ").replace(/\p{Cc}/gu, "");
  const cells = translate(louis, tables, print, 0);
  if (cells === translate(louis, tables, print, NO_UNDEFINED)) return { ok: true, cells };
  const unwritten = [...new Set(print)].filter(
    (c) => translate(louis, tables, c, 0) !== translate(louis, tables, c, NO_UNDEFINED),
  );
  return { ok: false, signs: unwritten.join(" ") };
}
