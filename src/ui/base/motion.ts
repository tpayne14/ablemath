/**
 * How things appear and leave (docs/design-system.md, section 7). Put `data-anim` on the root of anything that comes and
 * goes, and it arrives and leaves smoothly; nothing else is needed:
 *
 *     {open ? <div data-anim="pop">…</div> : null}
 *
 * Something kept on the page and shown with `hidden` works the same way.
 *
 * One observer on the page does it. When React adds such an element it is animated in. When React takes it out, it is
 * already gone as far as the app is concerned (its state, its focus, its listeners), so the observer puts the same
 * element back in its place for a moment as a picture of itself: `inert`, hidden from screen readers, out of reach of
 * the pointer and of switch scanning, and with its ids and test ids taken off. It fades, and it is removed. So nothing in
 * the app waits for an animation: focus goes back, and the next press works, at once.
 *
 * With Reduce motion (Settings, or the device's own) nothing here runs: things are simply there, or not. The same goes
 * for a browser without the Web Animations API, and for the unit tests (jsdom has none).
 *
 * The kinds, and what each is for:
 * - `pop`: menus, flyouts and tooltips. Grows out of whatever was pressed to open it, and goes back to it.
 * - `dialog`: dialogs. Rises a little as the page behind dims.
 * - `sheet-end`, `sheet-start`: panels from a side. `sheet-bottom`: from the bottom edge.
 * - `rise`, `drop`: a bar or message that comes up from under it, or down from the top.
 * - `fade`: anything that should only fade.
 * - `collapse`: something in the flow of a page (a section's content, a notice): it opens the room it needs, and closes it.
 */
export const KINDS = [
  "pop",
  "dialog",
  "sheet-end",
  "sheet-start",
  "sheet-bottom",
  "rise",
  "drop",
  "fade",
  "collapse",
] as const;
export type Kind = (typeof KINDS)[number];

/** Whether things move at all: not with Reduce motion, nor where the browser can't animate. */
export function motionOn(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.motion !== "reduce" &&
    typeof Element !== "undefined" &&
    typeof Element.prototype.animate === "function"
  );
}

/** A motion token's value: `ms("--mc-duration")` is 200, `ease("--mc-ease-out")` its curve. */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const ms = (name: string, fallback = 200): number => {
  const value = token(name);
  const n = parseFloat(value);
  return Number.isFinite(n) ? (/[^m]s$/.test(value) ? n * 1000 : n) : fallback;
};
export const ease = (name: string): string => token(name) || "ease";

/** Where the last press was, or the control the last key went to: what a `pop` grows out of. */
let pressed: { x: number; y: number; at: number } | null = null;
/** A press older than this didn't open what has just appeared. */
const PRESS_FRESH_MS = 1200;
/** Where each thing grew from, so it leaves the same way. */
const origins = new WeakMap<Element, string>();
/** Pictures of things on their way out. */
const leaving = new WeakSet<Element>();
/** How far each scrolled part of an animated thing is scrolled: taking an element out of the page forgets it. */
const scrolled = new WeakMap<Element, Map<Element, { top: number; left: number }>>();

function originOf(el: Element): string {
  const known = origins.get(el);
  if (known) return known;
  const box = el.getBoundingClientRect();
  let origin = "50% 50%";
  if (pressed && performance.now() - pressed.at < PRESS_FRESH_MS && box.width && box.height) {
    const within = (v: number, from: number, size: number) => Math.round(Math.min(size, Math.max(0, v - from)));
    origin = `${within(pressed.x, box.left, box.width)}px ${within(pressed.y, box.top, box.height)}px`;
  }
  origins.set(el, origin);
  return origin;
}

/** What a thing looks like just before it arrives, which is also how it looks once it has left. */
function away(kind: Kind, el: HTMLElement): Keyframe {
  const rtl = getComputedStyle(el).direction === "rtl";
  switch (kind) {
    case "pop":
      return { opacity: 0, transform: `scale(${el.offsetHeight > 360 ? 0.97 : 0.94})` };
    case "dialog":
      return { opacity: 0, transform: "translateY(10px) scale(0.975)" };
    case "sheet-end":
      return { opacity: 0.4, transform: `translateX(${rtl ? "-" : ""}102%)` };
    case "sheet-start":
      return { opacity: 0.4, transform: `translateX(${rtl ? "" : "-"}102%)` };
    case "sheet-bottom":
      return { opacity: 0.4, transform: "translateY(102%)" };
    case "rise":
      return { opacity: 0, transform: "translateY(8px)" };
    case "drop":
      return { opacity: 0, transform: "translateY(-8px)" };
    case "collapse": {
      // The gap its parent keeps round it closes too, or the page would jump by that much at the end.
      const gap = el.parentElement ? parseFloat(getComputedStyle(el.parentElement).rowGap) || 0 : 0;
      return { opacity: 0, height: "0px", paddingBlock: "0px", marginBlockStart: `${-gap}px` };
    }
    case "fade":
      return { opacity: 0 };
  }
}

/** What it settles to. Only what `away` changes, with real lengths for a `collapse`. */
function here(kind: Kind, el: HTMLElement): Keyframe {
  if (kind === "fade") return { opacity: 1 };
  if (kind !== "collapse") return { opacity: 1, transform: "none" };
  const style = getComputedStyle(el);
  return {
    opacity: 1,
    height: `${el.getBoundingClientRect().height}px`,
    paddingBlock: `${style.paddingBlockStart} ${style.paddingBlockEnd}`,
    marginBlockStart: style.marginBlockStart,
  };
}

const LARGE: ReadonlySet<Kind> = new Set(["dialog", "sheet-end", "sheet-start", "sheet-bottom"]);

/**
 * Runs the frames on `el`. The fade replaces; the movement is added to whatever transform the element already has, since
 * many bars over the board are placed with one.
 */
function play(el: HTMLElement, from: Keyframe, to: Keyframe, options: KeyframeAnimationOptions): Animation {
  const only = (frame: Keyframe, wanted: boolean) =>
    Object.fromEntries(Object.entries(frame).filter(([name]) => (name === "transform") === wanted));
  if ("transform" in from || "transform" in to)
    el.animate([only(from, true), only(to, true)], { ...options, composite: "add" });
  return el.animate([only(from, false), only(to, false)], options);
}

const CLIPPED: Keyframe = { overflow: "clip", boxSizing: "border-box" };

function arrive(el: HTMLElement, kind: Kind) {
  if (kind === "pop") el.style.transformOrigin = originOf(el);
  const options = {
    duration: ms(LARGE.has(kind) ? "--mc-duration-slow" : "--mc-duration"),
    easing: ease("--mc-ease-out"),
  };
  const clip = kind === "collapse" ? CLIPPED : {};
  play(el, { ...away(kind, el), ...clip }, { ...here(kind, el), ...clip }, options);
  if (el instanceof HTMLDialogElement) backdrop(el, [{ opacity: 0 }, { opacity: 1 }], options);
}

function backdrop(el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  try {
    el.animate(frames, { ...options, pseudoElement: "::backdrop" });
  } catch {
    // A browser that can't animate a backdrop: it comes and goes at once.
  }
}

/** Takes off everything that says what this is, so nothing (a label, a test, a bar measuring its neighbors) finds it. */
function anonymous(el: HTMLElement) {
  const strip = (e: Element) => {
    if (!(e instanceof HTMLElement)) return; // A drawing's own ids (its gradients) are how it is drawn.
    e.removeAttribute("id");
    e.removeAttribute("name");
    for (const { name } of [...e.attributes])
      if (name.startsWith("data-") && name !== "data-reserve") e.removeAttribute(name);
  };
  strip(el);
  for (const e of el.querySelectorAll("*")) strip(e);
  // A math field put back on the page would start itself up again: its place is kept, empty.
  for (const field of el.querySelectorAll<HTMLElement>("math-field")) {
    const space = document.createElement("span");
    space.className = field.className;
    field.replaceWith(space);
  }
  el.removeAttribute("role");
  el.inert = true;
  el.setAttribute("aria-hidden", "true");
  el.setAttribute("data-leaving", "");
}

/** Shows `el`, which has just been taken out of `parent`, leaving. */
function leave(el: HTMLElement, kind: Kind, parent: Node, next: Node | null) {
  const layered = el instanceof HTMLDialogElement || el.hasAttribute("popover");
  const places = scrolled.get(el);
  anonymous(el);
  leaving.add(el);
  el.style.pointerEvents = "none";
  if (el instanceof HTMLDialogElement) el.removeAttribute("open");
  parent.insertBefore(el, next?.parentNode === parent ? next : null);
  if (layered) {
    try {
      el.popover = "manual";
      el.showPopover();
    } catch {
      el.remove();
      return;
    }
  }
  for (const [part, at] of places ?? []) part.scrollTo({ ...at, behavior: "instant" });
  if (kind === "pop") el.style.transformOrigin = origins.get(el) ?? "50% 50%";
  const collapsing = kind === "collapse";
  const options: KeyframeAnimationOptions = {
    duration: ms(collapsing ? "--mc-duration" : "--mc-duration-exit", 130) * (LARGE.has(kind) ? 1.4 : 1),
    easing: ease(collapsing ? "--mc-ease" : "--mc-ease-in"),
    fill: "forwards",
  };
  const clip = collapsing ? CLIPPED : {};
  const going = play(el, { ...here(kind, el), ...clip }, { ...away(kind, el), ...clip }, options);
  if (el instanceof HTMLDialogElement) backdrop(el, [{ opacity: 1 }, { opacity: 0 }], options);
  const done = () => el.remove();
  going.finished.then(done, done);
}

const kindOf = (node: Node): Kind | null => {
  if (!(node instanceof HTMLElement)) return null;
  const kind = node.dataset.anim as Kind | undefined;
  return kind && KINDS.includes(kind) ? kind : null;
};

/** Starts animating what comes and goes on the page. Returns a way to stop. Called once, by main.tsx. */
export function startMotion(root: HTMLElement = document.body): () => void {
  if (typeof MutationObserver === "undefined") return () => {};

  const onPointerDown = (e: PointerEvent) => {
    pressed = { x: e.clientX, y: e.clientY, at: performance.now() };
  };
  const onKeyDown = () => {
    const el = document.activeElement;
    if (!el || el === document.body) return;
    const box = el.getBoundingClientRect();
    pressed = { x: box.left + box.width / 2, y: box.top + box.height / 2, at: performance.now() };
  };
  const onScroll = (e: Event) => {
    const part = e.target;
    if (!(part instanceof Element)) return;
    const thing = part.closest("[data-anim]");
    if (!thing) return;
    let places = scrolled.get(thing);
    if (!places) scrolled.set(thing, (places = new Map()));
    places.set(part, { top: part.scrollTop, left: part.scrollLeft });
  };

  const observer = new MutationObserver((records) => {
    if (!motionOn()) return;
    const gone = new Set<Node>();
    for (const r of records) for (const node of r.removedNodes) gone.add(node);
    for (const record of records) {
      if (record.type === "attributes") {
        const el = record.target as HTMLElement;
        const kind = kindOf(el);
        if (!kind || leaving.has(el)) continue;
        if (!el.hidden) arrive(el, kind);
        else {
          // It stays on the page, so what is seen leaving is a copy.
          const copy = el.cloneNode(true) as HTMLElement;
          copy.hidden = false;
          origins.set(copy, origins.get(el) ?? "50% 50%");
          origins.delete(el);
          if (el.parentNode) leave(copy, kind, el.parentNode, el.nextSibling);
        }
        continue;
      }
      for (const node of record.removedNodes) {
        const kind = kindOf(node);
        // Moved rather than removed, already leaving, or its whole surroundings went with it.
        if (!kind || node.isConnected || leaving.has(node as Element) || !record.target.isConnected) continue;
        leave(node as HTMLElement, kind, record.target, record.nextSibling);
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement) || gone.has(node) || !node.isConnected || leaving.has(node)) continue;
        const kind = kindOf(node);
        if (kind && !node.hidden) arrive(node, kind);
        else if (!kind)
          for (const part of node.querySelectorAll<HTMLElement>("[data-anim]:not([hidden])"))
            arrive(part, kindOf(part) ?? "fade");
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
  document.addEventListener("keydown", onKeyDown, { capture: true, passive: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  return () => {
    observer.disconnect();
    document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    document.removeEventListener("keydown", onKeyDown, { capture: true });
    document.removeEventListener("scroll", onScroll, { capture: true });
  };
}

/** Moves `el` from where `from` was to where it is now, size and all: what slides when a choice changes. */
export function slideFrom(el: HTMLElement, from: DOMRect) {
  if (!motionOn()) return;
  const to = el.getBoundingClientRect();
  if (!to.width || !from.width) return;
  const dx = from.left - to.left;
  const dy = from.top - to.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(from.width - to.width) < 1) return;
  el.animate(
    [
      { transform: `translate(${dx}px, ${dy}px)`, width: `${from.width}px`, height: `${from.height}px` },
      { transform: "none", width: `${to.width}px`, height: `${to.height}px` },
    ],
    { duration: ms("--mc-duration") * 1.3, easing: ease("--mc-ease-out") },
  );
}

/**
 * Changes how the whole page looks (its theme, its font) as one soft fade, from a picture of the old page to the new one.
 * `change` must have taken effect when it returns (`flushSync`). Without motion, or in a browser that can't, it is simply
 * changed.
 */
export function crossfadePage(change: () => void) {
  if (motionOn() && typeof document.startViewTransition === "function" && ms("--mc-duration") > 0)
    // (Another change before it ends cuts it short, which `ready` calls an error.)
    document.startViewTransition(change).ready.catch(() => {});
  else change();
}
