import { useDeferredValue, useMemo } from "react";
import { createGraph, DEFAULT_GRAPH_TEXT_SIZE } from "../doc/factories";
import type { Graph } from "../doc/types";
import { showsNumberLine } from "../math/numberLine";
import { rememberedTextSize } from "../settings/settings";
import type { InlineEdit } from "./inlineEdit";
import { GraphSliders } from "./math/GraphSliders";
import { GraphView } from "./math/GraphView";
import { NumberLineView } from "./math/NumberLineView";

type NewGraph = Extract<InlineEdit, { kind: "graph" }>;

/** The graph that Done will put on the board, with the function as it is typed so far. */
export function useNewGraph(edit: InlineEdit, latex: string): Graph | null {
  const typed = useDeferredValue(latex);
  return useMemo(() => {
    if (edit.kind !== "graph") return null;
    const { position, size, display }: NewGraph = edit;
    return createGraph({
      id: "new-graph",
      position,
      size,
      functions: typed.trim() ? [typed] : [],
      textSize: rememberedTextSize("graph", DEFAULT_GRAPH_TEXT_SIZE),
      ...(display ? { display } : {}),
    });
  }, [edit, typed]);
}

const nothing = () => {};

/**
 * A new graph before it is on the board: drawn in its dashed box while its first function is typed, in the same place
 * and at the same size as it will have, so nothing jumps when it is done. Only a picture: the field is what is used.
 */
export function NewGraphPreview({
  graph,
  at,
  zoom,
  dark,
}: {
  graph: Graph;
  /** Its corner on screen. */
  at: { x: number; y: number };
  zoom: number;
  dark: boolean;
}) {
  const { width, height } = graph.size;
  return (
    <div
      aria-hidden="true"
      data-testid="new-graph-preview"
      data-anim="fade"
      className="pointer-events-none fixed z-[6] overflow-clip rounded-sm outline-2 outline-dashed outline-accent"
      style={{ left: at.x, top: at.y, width: width * zoom, height: height * zoom }}
    >
      <div
        className={`flex flex-col bg-white text-[#1e1e1e] ${dark ? "mc-embed-dark" : ""}`}
        style={{ width, height, transform: `scale(${zoom})`, transformOrigin: "0 0" }}
      >
        <div className="relative min-h-0 flex-1">
          {showsNumberLine(graph.display, graph.functions) ? (
            <NumberLineView graph={graph} interactive={false} onViewChange={nothing} />
          ) : (
            <GraphView graph={graph} id={graph.id} interactive={false} onViewChange={nothing} />
          )}
        </div>
        {graph.parameters.length ? (
          <GraphSliders parameters={graph.parameters} editing onChange={nothing} onType={nothing} />
        ) : null}
      </div>
    </div>
  );
}
