import { Tooltip } from "./base";
import { ExternalLink } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import type { ObjectId } from "../doc/types";

/** How far right of the object's corner it sits: clear of the corner's resize handle (22 px) and 8 px more. */
const OFFSET = 30;
/** Below a link button that is on the same corner (it is 32 px tall, centred on the object's top). */
const UNDER_LINK = 24;
const EDGE = 4;

/**
 * The small blue box-and-arrow beside the selected object, which opens its
 * details. Every kind of object has a Details panel, so it shows for any one
 * object selected (Excalidraw would draw it beside equations and graphs that
 * aren't selected; see scripts/excalidraw-link-icon.ts), just past its
 * top-right corner, following it as it's dragged, resized or the board moves.
 * Where that is off the board (a wide object on a phone) it stays at the edge,
 * and it steps to the other corner when the contextual bar is there. The
 * context bar's More > Details and the outline are the keyboard's way to the
 * same place, so it isn't in the tab order.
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
    const place = () => {
      const el = button.current;
      const box = canvas.current?.screenBounds(id);
      const board = document.getElementById("canvas-region")?.getBoundingClientRect();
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
        el.style.visibility = seen ? "visible" : "hidden";
        if (seen) {
          const panel = document.querySelector("#board-panel")?.getBoundingClientRect();
          const right = panel && panel.width && panel.left > board.left ? panel.left : board.right;
          const clampX = (x: number) => Math.min(Math.max(x, board.left + EDGE), right - size - EDGE);
          const clampY = (y: number) => Math.min(Math.max(y, board.top + EDGE), board.bottom - size - EDGE);
          const top = clampY(box.top + (belowLink ? UNDER_LINK : -size / 2));
          let left = clampX(box.left + box.width + OFFSET);
          const bar = document.querySelector<HTMLElement>("[data-testid=context-bar]");
          const b = bar && bar.style.visibility !== "hidden" ? bar.getBoundingClientRect() : null;
          if (b && left < b.right && left + size > b.left && top < b.bottom && top + size > b.top)
            left = clampX(box.left - OFFSET - size);
          el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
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
        className="group fixed top-0 left-0 z-[6] flex size-[max(44px,var(--mc-size-target))] items-center justify-center border-0 bg-transparent p-0"
        style={{ visibility: "hidden" }}
      >
        <span className="flex size-[30px] items-center justify-center rounded-(--mc-radius) border border-border bg-raised text-accent shadow-(--mc-shadow-sm) group-hover:bg-control-hover">
          <ExternalLink size={18} strokeWidth={2.5} aria-hidden="true" />
        </span>
      </button>
    </Tooltip>
  );
}
