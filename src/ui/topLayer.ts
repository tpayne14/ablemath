/** What was in the top layer when each raised thing was last put over it. */
const over = new WeakMap<HTMLElement, ReadonlySet<Element>>();

/** What else is in the browser's top layer now: an open dialog, a menu. */
function others(): Set<Element> {
  try {
    return new Set(document.querySelectorAll("dialog[open], :popover-open:not(.mc-raised)"));
  } catch {
    return new Set(document.querySelectorAll("dialog[open]"));
  }
}

/**
 * Draws something in the browser's top layer, over an open dialog or menu: they are in the top layer themselves, so
 * nothing on the page can be seen over them, whatever its `z-index`. Called again as things change, it stays on top of
 * what opened since; `last` puts it over everything raised before it. What is raised gets none of the browser's own look
 * (`.mc-raised`, index.css) and never takes the focus. In a browser without the Popover API it stays where it is on the
 * page.
 */
export function raise(el: HTMLElement, last = false): void {
  if (typeof el.showPopover !== "function") return;
  const now = others();
  const was = over.get(el);
  try {
    if (el.popover !== "manual") el.popover = "manual";
    if (el.matches(":popover-open")) {
      if (!last && was && [...now].every((e) => was.has(e))) return;
      el.hidePopover();
    }
    el.showPopover();
    over.set(el, now);
  } catch {
    // Not on the page yet, or an older browser: it stays a plain fixed box.
  }
}
