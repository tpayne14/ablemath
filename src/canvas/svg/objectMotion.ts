import { useEffect, type RefObject } from "react";
import { ease, motionOn, ms } from "../../ui/base/motion";

/**
 * Objects arriving on the board and leaving it (docs/ui-brief.md, section 4). What is added from a menu, pasted, said or
 * brought back by undo rises into its place; what is deleted fades. Nothing waits for it: by the time something is seen
 * fading it is already gone from the document, and what fades is its picture, with no name, id or pointer.
 *
 * What a person has just made with their own hand (a shape dragged out, a stroke, text typed in place) is already where
 * they see it, so it doesn't arrive again. And nothing moves when much changes at once (a big board opening, Select all
 * and Delete on one): that would be slow, and a blur.
 */
const MOST = 24;
/** How long after a press on the board, or a key in something typed there, what appears is the person's own doing. */
const BY_HAND_MS = 600;

const idOf = (node: Node): string | undefined =>
  node instanceof Element ? (node.getAttribute("data-object-id") ?? undefined) : undefined;

/** An object is drawn in the drawing (an SVG group), in the HTML over it (math, graphs), or both. */
const LAYERS = ".mc-objects, .mc-board-html";

function fadeOut(el: HTMLElement | SVGElement, layer: Node) {
  for (const { name } of [...el.attributes])
    if (name.startsWith("data-object") || name.startsWith("aria-") || ["id", "role", "tabindex"].includes(name))
      el.removeAttribute(name);
  // Ids inside a drawing are how it is drawn (a clip, a gradient); only what can be reached or found is taken off.
  for (const inner of el.querySelectorAll("[tabindex], [data-testid], [data-object-id]"))
    for (const name of ["tabindex", "data-testid", "data-object-id"]) inner.removeAttribute(name);
  el.setAttribute("aria-hidden", "true");
  el.setAttribute("data-leaving", "");
  el.style.pointerEvents = "none";
  layer.appendChild(el);
  const going = el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], {
    duration: ms("--mc-duration-exit", 130),
    easing: ease("--mc-ease-in"),
    fill: "forwards",
  });
  const done = () => el.remove();
  going.finished.then(done, done);
}

export function useObjectMotion(board: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = board.current;
    if (!root || typeof MutationObserver === "undefined") return;
    const layers = [...root.querySelectorAll<HTMLElement | SVGElement>(LAYERS)];
    const present = () => new Set(layers.flatMap((layer) => [...layer.children].flatMap((child) => idOf(child) ?? [])));
    let known = present();
    let byHand = -Infinity;

    const onPointer = (e: Event) => {
      if (e.target instanceof Element && root.contains(e.target)) byHand = performance.now();
    };
    const onKey = (e: KeyboardEvent) => {
      const at = e.target;
      if (
        at instanceof HTMLElement &&
        at.closest("#canvas-region") &&
        at.matches("input, textarea, math-field, [contenteditable]")
      )
        byHand = performance.now();
    };

    const observer = new MutationObserver((records) => {
      const now = present();
      const before = known;
      known = now;
      if (!motionOn() || !ms("--mc-duration")) return;
      const came = [...now].filter((id) => !before.has(id));
      const went = [...before].filter((id) => !now.has(id));
      if (came.length + went.length > MOST || !(came.length || went.length)) return;
      const gone = new Set(went);
      for (const record of records)
        for (const node of record.removedNodes) {
          const id = idOf(node);
          if (id && gone.has(id) && !node.isConnected) fadeOut(node as HTMLElement | SVGElement, record.target);
        }
      if (!came.length || performance.now() - byHand < BY_HAND_MS) return;
      const fresh = new Set(came);
      for (const layer of layers)
        for (const child of layer.children) {
          const id = idOf(child);
          if (id && fresh.has(id))
            child.animate(
              [
                { opacity: 0, translate: "0 8px" },
                { opacity: 1, translate: "0 0" },
              ],
              { duration: ms("--mc-duration"), easing: ease("--mc-ease-out") },
            );
        }
    });
    for (const layer of layers) observer.observe(layer, { childList: true });
    document.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
    document.addEventListener("pointerup", onPointer, { capture: true, passive: true });
    document.addEventListener("keydown", onKey, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", onPointer, { capture: true });
      document.removeEventListener("pointerup", onPointer, { capture: true });
      document.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [board]);
}
