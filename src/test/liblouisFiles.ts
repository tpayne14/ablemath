/**
 * For tests: liblouis and its tables are fetched from the app's own site; here the same files are read from disk.
 */
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { vi } from "vitest";

export function serveLiblouis(): void {
  vi.stubGlobal("fetch", async (url: string) => {
    const name = basename(url.split("?")[0]!);
    const file = name.endsWith(".wasm")
      ? resolve("src/braille/liblouis", name)
      : resolve("public/liblouis/tables", name);
    return new Response(new Uint8Array(readFileSync(file)));
  });
}
