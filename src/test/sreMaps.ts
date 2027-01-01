/**
 * For tests and the braille test sheet: the Speech Rule Engine asks for its rule files over HTTP, and in the app the
 * server answers from public/sre-mathmaps. Here nothing serves them, so a stand-in XMLHttpRequest reads the same files
 * from disk. Everything else is the app's own code.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { vi } from "vitest";

export function serveBrailleRules(): void {
  class FileRequest {
    readyState = 0;
    status = 0;
    responseText = "";
    onreadystatechange: (() => void) | null = null;
    private file = "";
    open(_method: string, url: string) {
      this.file = url.slice(url.lastIndexOf("/") + 1);
    }
    send() {
      queueMicrotask(() => {
        this.responseText = readFileSync(resolve("public/sre-mathmaps", this.file), "utf8");
        this.readyState = 4;
        this.status = 200;
        this.onreadystatechange?.();
      });
    }
  }
  vi.stubGlobal("XMLHttpRequest", FileRequest);
}
