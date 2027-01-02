import { Tooltip } from "./base";
import { PanelRightOpen } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import type { ObjectId } from "../doc/types";
import { TRANSITION } from "./base/styles";

/** How far right of the object's corner it sits: clear of the corner's resize handle (22 px) and 8 px more. */
const OFFSET = 30;
/** Below a link button that is on the same corner (it is 32 px tall, centred on the object's top). */
const UNDER_LINK = 24;
const EDGE = 4;
/** How far the button's drawn box is inside its target: what it may come near the object by. */
const NEAR = 8;
/** How often a place that hasn't changed is looked at again, in case a bar has come over it. */
const LOOK_AGAIN_MS = 200;

interface Spot {
  left: number;
  top: number;
}

/** Whether nothing floats over the board in the square at `left`, `top` (`el` itself aside). */
function clearOfBars(el: HTMLElement, region: HTMLElement, left: number, top: number, size: number): boolean {
  if (typeof document.elementsFromPoint !== "function") return true;
  // Three by three points: closer together than any bar is tall.
  const steps = [1, size / 2, size - 1];
  return steps.every((x) =>
    steps.every((y) => {
      const front = document.elementsFromPoint(left + x, top + y).find((e) => !el.contains(e));
      // Nothing at all is past the edge of the screen: a panel nearly as wide as the window leaves no room beside it.
      // The bar over a selection is drawn in the board's own region.
      return Boolean(front) && region.contains(front!) && !front!.closest("[data-floating-bar]");
    }),
  );
}

/** Whether a graph's "Show equations" label stands in the square at `left`, `top`: they sit beside the graph too. */
function onLabel({ left, top }: Spot, size: number): boolean {
  return [...document.querySelectorAll("[data-function-label]")].some((label) => {
    const b = label.getBoundingClientRect();
    return b.width > 0 && left < b.right && left + size > b.left && top < b.bottom && top + size > b.top;
  });
}

/**
 * The small button beside the selected object, which opens its details: the
 * Board panel's own icon, since that is where they open. Every kind of object has a Details panel, so it shows for any one
 * object selected (Excalidraw would draw it beside equations and graphs that
 * aren't selected; see scripts/excalidraw-link-icon.ts), just past its
 * top-right corner, following it as it's dragged, resized or the board moves.
 * Where there is no room for it there (a wide object on a phone) it goes
 * above the corner, so it is never on a resize handle (or, beside a graph, on one of its equations); it steps to the other
 * corner when a bar is there, and it isn't shown where a bar is at both. The context bar's More > Details and the outline are the
 * keyboard's way to the same place, so it isn't in the tab order.
 */
export function LinkIcon({
  id,
  name,
  canvas,
  belowLink = false,
  onOpen,
}: {
  id: ObjectId;
  name: string;
  canvas: RefObject<CanvasController | null>;
  /** The object links somewhere: its Open link button has this corner, so this one sits under it. */
  belowLink?: boolean;
  onOpen(): void;
}) {
  const button = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    let frame = 0;
    /** The last place looked at, when, and which of the two corners was clear. */
    let looked = { at: "", when: 0, spot: null as Spot | null };
    const place = () => {
      const el = button.current;
      const box = canvas.current?.screenBounds(id);
      const region = document.getElementById("canvas-region");
      const board = region?.getBoundingClientRect();
      if (el) {
        // The button is a target (--mc-size-target: 44 px, more with larger buttons); the box drawn in it is smaller.
        const size = el.offsetWidth;
        // Gone with the object when it is wholly off the board, not left at the edge.
        const seen =
          box &&
          board &&
          box.left < board.right &&
          box.left + box.width > board.left &&
          box.top < board.bottom &&
          box.top + box.height > board.top;
        if (!seen) el.style.visibility = "hidden";
        else {
          const panel = document.querySelector("#board-panel")?.getBoundingClientRect();
          const end = Math.min(board.right, window.innerWidth);
          const right = panel && panel.width && panel.left > board.left ? Math.min(panel.left, end) : end;
          const bottom = Math.min(board.bottom, window.innerHeight);
          const clampX = (x: number) => Math.round(Math.min(Math.max(x, board.left + EDGE), right - size - EDGE));
          const clampY = (y: number) => Math.round(Math.min(Math.max(y, board.top + EDGE), bottom - size - EDGE));
          const level = clampY(box.top + (belowLink ? UNDER_LINK : -size / 2));
          const above = clampY(box.top - size - NEAR);
          /** Beside the corner; or over it, where the edge of the board would push it onto the corner's handle. */
          const spot = (x: number, onHandle: (x: number) => boolean): Spot => {
            const left = clampX(x);
            return { left, top: onHandle(left) || onLabel({ left, top: level }, size) ? above : level };
          };
          const corners = [
            spot(box.left + box.width + OFFSET, (x) => x < box.left + box.width + NEAR),
            spot(box.left - OFFSET - size, (x) => x + size > box.left - NEAR),
          ];
          const at = `${corners.map((c) => `${c.left},${c.top}`).join()},${size}`;
          const now = performance.now();
          if (at !== looked.at || now - looked.when > LOOK_AGAIN_MS)
            looked = {
              at,
              when: now,
              spot: corners.find((c) => clearOfBars(el, region!, c.left, c.top, size)) ?? null,
            };
          el.style.visibility = looked.spot ? "visible" : "hidden";
          if (looked.spot) el.style.transform = `translate(${looked.spot.left}px, ${looked.spot.top}px)`;
        }
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [canvas, id, belowLink]);

  return (
    <Tooltip label={"Show its details"}>
      <button
        ref={button}
        type="button"
        tabIndex={-1}
        data-testid="link-icon"
        aria-label={`Details of ${name}`}
        onClick={onOpen}
        className="group fixed top-0 left-0 z-[6] flex cursor-pointer size-[max(44px,var(--mc-size-target))] items-center justify-center border-0 bg-transparent p-0"
        style={{ visibility: "hidden" }}
      >
        <span
          className={`flex size-8 items-center justify-center rounded-(--mc-radius) border border-solid border-line bg-raised text-accent shadow-(--mc-shadow-sm) group-hover:bg-control-hover ${TRANSITION}`}
        >
          <PanelRightOpen size={18} aria-hidden="true" />
        </span>
      </button>
    </Tooltip>
  );
}
