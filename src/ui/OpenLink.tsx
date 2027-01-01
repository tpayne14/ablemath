import { Tooltip } from "./base";
import { ExternalLink } from "lucide-react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import { linkName } from "../doc/links";
import type { ObjectId } from "../doc/types";
import { TRANSITION } from "./base/styles";

/** Its height on screen, in pixels. */
const HEIGHT = 32;
/** How far right of the object's corner it sits, clear of the corner's resize handle. */
const OFFSET = 14;
/** Kept this far from the edge of the board, or of the panel over it. */
const EDGE = 4;
/** As wide as it gets, and the least that still shows some of the name: with less room it is its icon alone. */
const WIDEST = 288;
const LEAST_NAMED = 84;
const ICON_ALONE = 38;

/**
 * "↗ example.com" beside a selected object that links somewhere: tapping it
 * opens the link in a new tab. Excalidraw draws its own link icon beside a
 * linked object only while it isn't selected; this takes its place once it is,
 * just past its top-right corner, following it as it's dragged, resized or the
 * board moves. The details panel's Open link is the keyboard's way to the
 * same link, so this isn't in the tab order.
 */
export function OpenLink({
  id,
  link,
  canvas,
}: {
  id: ObjectId;
  link: string;
  canvas: RefObject<CanvasController | null>;
}) {
  const anchor = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    let frame = 0;
    const place = () => {
      const el = anchor.current;
      const box = canvas.current?.screenBounds(id);
      if (el) {
        el.style.visibility = box ? "visible" : "hidden";
        if (box) {
          const panel = document.querySelector("#board-panel")?.getBoundingClientRect();
          const end = panel?.width && panel.left > 0 ? Math.min(panel.left, window.innerWidth) : window.innerWidth;
          const beside = box.left + box.width + OFFSET;
          // A name too long for the room there is cut short, never run off the screen; its tooltip has all of it.
          const room = end - EDGE - beside;
          el.style.maxWidth = `${Math.round(room < LEAST_NAMED ? ICON_ALONE : Math.min(room, WIDEST))}px`;
          el.toggleAttribute("data-icon-alone", room < LEAST_NAMED);
          const left = Math.round(Math.min(beside, Math.max(beside - 8, end - EDGE - ICON_ALONE)));
          const top = Math.round(box.top - HEIGHT / 2);
          el.style.transform = `translate(${left}px, ${top}px)`;
        }
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [canvas, id]);

  const name = linkName(link);
  return (
    <Tooltip label={`Open ${name} in a new tab (or Ctrl + click the object)`}>
      <a
        ref={anchor}
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        data-testid="board-link"
        aria-label={`Open ${name} (opens in a new tab)`}
        className={`fixed top-0 left-0 z-[6] group flex items-center gap-1.5 rounded-(--mc-radius) border border-solid border-line bg-raised px-2.5 text-(length:--mc-text-sm) font-medium text-accent shadow-(--mc-shadow-sm) hover:bg-control-hover ${TRANSITION}`}
        style={{ height: HEIGHT, visibility: "hidden" }}
      >
        <ExternalLink size={16} aria-hidden="true" className="shrink-0" />
        <span className="truncate underline underline-offset-2 group-data-icon-alone:sr-only">{name}</span>
      </a>
    </Tooltip>
  );
}
