import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import {
  createTable,
  DEFAULT_EQUATION_FONT_SIZE,
  DEFAULT_GEOMETRY_SIZE,
  DEFAULT_GRAPH_SIZE,
  DEFAULT_NUMBER_LINE_SIZE,
  DEFAULT_TABLE_FONT_SIZE,
} from "../doc/factories";
import { NOTE_DEFAULT_SIZE, type Size } from "../doc/types";
import { rememberedTextSize } from "../settings/settings";

/** The tools that put one thing where the board is pressed: what it will be is shown under the pointer until then. */
export type GhostTool = "note" | "formula" | "graph" | "numberLine" | "geometry" | "table";

/** What a press puts there, in canvas units. */
function sizeOf(tool: GhostTool): Size {
  switch (tool) {
    case "note":
      return { width: NOTE_DEFAULT_SIZE, height: NOTE_DEFAULT_SIZE };
    case "graph":
      return DEFAULT_GRAPH_SIZE;
    case "numberLine":
      return DEFAULT_NUMBER_LINE_SIZE;
    case "geometry":
      return DEFAULT_GEOMETRY_SIZE;
    case "table":
      return createTable({
        position: { x: 0, y: 0 },
        fontSize: rememberedTextSize("table", DEFAULT_TABLE_FONT_SIZE),
      }).size;
    case "formula": {
      const size = rememberedTextSize("equation", DEFAULT_EQUATION_FONT_SIZE);
      return { width: size * 3, height: size * 1.4 };
    }
  }
}

/** A faint picture of it, filling its box: a note's card, a graph's axes, a number line's ticks, a table's cells. */
export function GhostDrawing({ tool, style }: { tool: GhostTool; style: CSSProperties }) {
  return (
    <div aria-hidden="true" className="mc-ghost" data-ghost={tool} style={style}>
      {tool === "note" || tool === "formula" ? null : (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {tool === "graph" ? (
            <path d="M50 4V96M4 50H96" />
          ) : tool === "geometry" ? (
            <path d="M30 72H70L50 32Z" />
          ) : tool === "numberLine" ? (
            <path d="M3 50H97M20 38V62M35 38V62M50 38V62M65 38V62M80 38V62" />
          ) : (
            <path d="M50 0V100M0 25H100M0 50H100M0 75H100" />
          )}
        </svg>
      )}
    </div>
  );
}

/**
 * Follows a mouse or a pen held above the screen (a finger has nowhere to hover). It only looks: the pointer goes
 * through it, and it is gone while the board is pressed, when a drag draws the real box.
 */
export function PlacementGhost({ tool, canvas }: { tool: GhostTool; canvas: RefObject<CanvasController | null> }) {
  const [at, setAt] = useState<{ x: number; y: number; zoom: number } | null>(null);
  useEffect(() => {
    const region = document.getElementById("canvas-region");
    if (!region) return;
    const move = (e: PointerEvent) => {
      const onBoard =
        e.target instanceof Element && Boolean(e.target.closest(".mc-board, [data-testid=placement-layer]"));
      if (e.pointerType === "touch" || e.buttons || !onBoard) return setAt(null);
      const { left, top } = region.getBoundingClientRect();
      setAt({ x: e.clientX - left, y: e.clientY - top, zoom: canvas.current?.getZoom() ?? 1 });
    };
    const away = () => setAt(null);
    region.addEventListener("pointermove", move);
    region.addEventListener("pointerdown", away);
    region.addEventListener("pointerleave", away);
    region.addEventListener("wheel", away, { passive: true });
    return () => {
      region.removeEventListener("pointermove", move);
      region.removeEventListener("pointerdown", away);
      region.removeEventListener("pointerleave", away);
      region.removeEventListener("wheel", away);
    };
  }, [canvas]);
  if (!at) return null;
  const { width, height } = sizeOf(tool);
  return (
    <GhostDrawing
      tool={tool}
      style={{ transform: `translate(${at.x}px, ${at.y}px)`, width: width * at.zoom, height: height * at.zoom }}
    />
  );
}
