import { create } from "zustand";
import { announce } from "../a11y/announcer";

/**
 * A short message over the board, seen and heard (BoardNotice.tsx draws it). Anything that happens where a person isn't
 * looking, or doesn't happen though they asked for it, says so here: a file that isn't a picture, a worksheet being
 * read, a copy that went to the clipboard. `announce` alone is only heard.
 *
 * - "done" goes by itself after a few seconds: nothing depends on having seen it.
 * - "busy" stays until what it is about ends, with how far it has got.
 * - "problem" stays until it is closed, so nobody has to read against the clock.
 */
export type NoticeTone = "done" | "busy" | "problem";

export interface BoardNotice {
  readonly text: string;
  readonly tone: NoticeTone;
  /** How far a "busy" one has got. */
  readonly progress?: { readonly done: number; readonly total: number };
  readonly seq: number;
}

export const useBoardNotice = create<{ notice: BoardNotice | null }>(() => ({ notice: null }));

/** How long "done" stays. */
export const NOTICE_MS = 4000;

let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function showNotice(text: string, tone: NoticeTone = "done", progress?: BoardNotice["progress"]): void {
  clearTimeout(timer);
  useBoardNotice.setState({ notice: { text, tone, ...(progress ? { progress } : {}), seq: ++seq } });
  if (tone === "done") timer = setTimeout(closeNotice, NOTICE_MS);
  // A problem's words are an alert where they are drawn; the rest are said politely.
  if (tone !== "problem") announce(text);
}

export function closeNotice(): void {
  clearTimeout(timer);
  useBoardNotice.setState({ notice: null });
}
