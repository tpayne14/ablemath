/** Emscripten's glue for the liblouis build here (scripts/build-liblouis.sh); only what src/braille/ueb.ts calls. */
export interface Liblouis {
  HEAP32: Int32Array;
  HEAPU32: Uint32Array;
  FS: { mkdir(path: string): void; writeFile(path: string, data: Uint8Array): void };
  stringToNewUTF8(text: string): number;
  UTF8ToString(pointer: number): string;
  _malloc(bytes: number): number;
  _free(pointer: number): void;
  _lou_charSize(): number;
  _lou_version(): number;
  _lou_setLogLevel(level: number): void;
  _lou_checkTable(tables: number): number;
  _lou_translateString(
    tables: number,
    text: number,
    textLength: number,
    cells: number,
    cellsLength: number,
    typeform: number,
    spacing: number,
    mode: number,
  ): number;
}

export default function createLiblouis(options: {
  wasmBinary: ArrayBuffer | Uint8Array;
  print?: (line: string) => void;
  printErr?: (line: string) => void;
}): Promise<Liblouis>;
