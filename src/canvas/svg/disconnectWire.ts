import { announce } from "../../a11y/announcer";
import { wireName } from "../../doc/connections";
import type { Link, WorkspaceDocument } from "../../doc/types";
import { clearWire } from "../../ui/connectMode";

/** Takes the chosen wire away, says so, and gives the keyboard back to the board. */
export function disconnectWire(doc: WorkspaceDocument, link: Link, disconnect?: (link: Link) => boolean) {
  const name = wireName(doc, link);
  if (!disconnect?.(link)) return announce(`${name} couldn't be disconnected.`);
  clearWire();
  document.querySelector<HTMLElement>("#canvas-region .mc-board")?.focus({ preventScroll: true });
  announce(`Disconnected. ${name} is gone. Press Ctrl + Z to undo.`);
}
