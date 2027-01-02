import type { MathfieldElement } from "mathlive";
import { Hand } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { CanvasController } from "../canvas";
import {
  DEFAULT_EQUATION_FONT_SIZE,
  DEFAULT_GEOMETRY_SIZE,
  DEFAULT_GRAPH_SIZE,
  DEFAULT_NUMBER_LINE_SIZE,
} from "../doc/factories";
import { NOTE_DEFAULT_SIZE, NOTE_MIN_SIZE } from "../doc/types";
import { plainLetters } from "../math/mathlive-setup";
import { Button } from "./base";
import { INLINE_FIELD } from "./base/styles";
import { focusField } from "./focusField";
import { rememberedTextSize } from "../settings/settings";
import { setEquationDraft } from "./canvasEditing";
import { newSystemEdit, type InlineEdit, type Placed } from "./inlineEdit";
import { functionKind } from "./system/functionKind";
import { NewGraphPreview, useNewGraph } from "./NewGraphPreview";
import { GhostDrawing } from "./PlacementGhost";
import type { PlacementTool } from "./tools";
import { onVirtualReturn } from "./math/virtualReturn";
import { bigKeyboardChosen } from "./math/keyboardPolicy";
import { EditorBar, useStayOnBoard } from "./math/EditorBar";
import { MathInsertKeys } from "./math/InsertKeys";
import { useKeyboardInset } from "./math/useKeyboardInset";
import { useKeepAboveKeyboard } from "./useKeepAboveKeyboard";
import { areaForField, boardSides, screenFoot } from "./visibleBoard";

/** A drag shorter than this (screen pixels) is a click: the graph gets its default size. */
const CLICK_SLOP = 8;
/** A press this soon after the field opens is the second click of a double-click, not clicking away. */
const DOUBLE_CLICK_MS = 500;
const MIN_GRAPH = 120;
/** What a tapped graph keeps from the screen's sides. */
const EDGE = 16;
/** Between a new graph's box and the field and buttons round it. */
const APART = 8;

/**
 * Covers the canvas while the Formula, Graph or Geometry tool is chosen. A click
 * places a formula; a drag draws a graph's or a geometry's box (a click gives the
 * default size). Scrolling still moves the board.
 */
export function PlacementLayer(props: {
  tool: PlacementTool;
  canvas: RefObject<CanvasController | null>;
  onPlace(placed: Placed): void;
}) {
  const { tool, canvas, onPlace } = props;
  const layer = useRef<HTMLDivElement>(null);
  /** The drag in screen pixels; `left`/`top` is where the layer starts on screen. */
  const [drag, setDrag] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    left: number;
    top: number;
  } | null>(null);

  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      canvas.current?.forwardWheel(e);
    };
    // A touch screen tap sends mouse events after it; keep them from moving focus.
    const onMouseDown = (e: MouseEvent) => e.preventDefault();
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("mousedown", onMouseDown);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("mousedown", onMouseDown);
    };
  }, [canvas]);

  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    // Focus stays put, and a touch screen's tap sends no mouse events afterwards:
    // either would land on the board once the field opens and take its focus.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { left, top } = e.currentTarget.getBoundingClientRect();
    setDrag({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, left, top });
  };
  const move = (e: ReactPointerEvent) => {
    if (drag) setDrag({ ...drag, x1: e.clientX, y1: e.clientY });
  };
  const up = (e: ReactPointerEvent) => {
    const view = canvas.current;
    if (!drag || !view) return;
    setDrag(null);
    const start = view.toScene(drag.x0, drag.y0);
    if (tool === "formula" && functionKind() === "system") {
      onPlace(newSystemEdit(start));
      return;
    }
    if (tool === "formula") {
      onPlace({
        kind: "formula",
        position: start,
        latex: "",
        fontSize: rememberedTextSize("equation", DEFAULT_EQUATION_FONT_SIZE),
      });
      return;
    }
    const zoom = view.getZoom();
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    // A sticky note: a click puts one of the usual size there, a drag draws the size.
    if (tool === "note") {
      if (Math.abs(dx) < CLICK_SLOP && Math.abs(dy) < CLICK_SLOP) {
        onPlace({ kind: "note", position: start, size: { width: NOTE_DEFAULT_SIZE, height: NOTE_DEFAULT_SIZE } });
        return;
      }
      onPlace({
        kind: "note",
        position: view.toScene(Math.min(drag.x0, e.clientX), Math.min(drag.y0, e.clientY)),
        size: {
          width: Math.max(NOTE_MIN_SIZE, Math.round(Math.abs(dx) / zoom)),
          height: Math.max(NOTE_MIN_SIZE, Math.round(Math.abs(dy) / zoom)),
        },
      });
      return;
    }
    // The Graph tool's graphs are on the plane; the Number line tool's are number lines (the owner's request),
    // as long as they're dragged (their height is a row for each line, so only the drag's length counts).
    const line = tool === "numberLine";
    const what =
      tool === "geometry"
        ? ({ kind: "geometry" } as const)
        : ({ kind: "graph", display: line ? "numberLine" : "plane" } as const);
    if (Math.abs(dx) < CLICK_SLOP && Math.abs(dy) < CLICK_SLOP) {
      const size = tool === "geometry" ? DEFAULT_GEOMETRY_SIZE : line ? DEFAULT_NUMBER_LINE_SIZE : DEFAULT_GRAPH_SIZE;
      if (e.pointerType !== "touch") return onPlace({ ...what, position: start, size });
      // A finger shows no outline of it beforehand: it goes where it was tapped, moved and made smaller as it takes to
      // be on the screen from side to side.
      const sides = boardSides();
      const room = sides.right - sides.left - 2 * EDGE;
      const width = Math.max(MIN_GRAPH, Math.min(size.width, Math.floor(room / zoom)));
      const left = Math.max(sides.left + EDGE, Math.min(e.clientX, sides.right - EDGE - width * zoom));
      // A number line keeps its height; the others keep their shape.
      const height = line ? size.height : Math.round((size.height * width) / size.width);
      onPlace({ ...what, position: view.toScene(left, e.clientY), size: { width, height } });
      return;
    }
    const corner = view.toScene(Math.min(drag.x0, e.clientX), Math.min(drag.y0, e.clientY));
    onPlace({
      ...what,
      position: corner,
      size: {
        width: Math.max(MIN_GRAPH, Math.round(Math.abs(dx) / zoom)),
        height: line ? DEFAULT_NUMBER_LINE_SIZE.height : Math.max(MIN_GRAPH, Math.round(Math.abs(dy) / zoom)),
      },
    });
  };

  return (
    <div
      ref={layer}
      data-testid="placement-layer"
      className="absolute inset-0 z-[5] cursor-crosshair touch-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
    >
      {drag && tool !== "formula" ? (
        <GhostDrawing
          tool={tool}
          style={{
            left: Math.min(drag.x0, drag.x1) - drag.left,
            top: Math.min(drag.y0, drag.y1) - drag.top,
            width: Math.abs(drag.x1 - drag.x0),
            height: Math.abs(drag.y1 - drag.y0),
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Types math right where it will go, like Excalidraw's text: Enter, Escape or
 * clicking away finishes. For a graph, the field takes its first function, and the
 * graph is drawn in its outlined box as it's typed.
 */
export function InlineMathEditor(props: {
  edit: InlineEdit;
  /** Where `edit.position` is on screen, and the canvas zoom, when editing started. */
  at: { x: number; y: number };
  zoom: number;
  /** `byKeyboard`: finished with Enter or Escape, so focus should go back to the canvas. */
  onDone(latex: string, byKeyboard: boolean): void;
  /** A new graph only: finishes it with what's typed and opens it in Interactive graphing. */
  onInteractive?(latex: string): void;
  /** The board, so the view can move to keep the formula above the keyboard (`bringIntoView`, T48). */
  canvas?: RefObject<CanvasController | null>;
  /** The board is dark: a new graph is drawn as it will be. */
  dark?: boolean;
}) {
  const { edit, zoom, canvas } = props;
  const { at } = props;
  const field = useRef<MathfieldElement | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const objectId = edit.kind === "formula" ? edit.id : undefined;
  // With a keyboard up, the view moves so the formula, its object and its menu show above it; the field stays on them.
  const { pos, overhang } = useKeepAboveKeyboard({ canvas, holder, position: edit.position, at, objectId });
  const bar = useRef<HTMLDivElement>(null);
  const fieldShift = useStayOnBoard(field, pos.x);
  const barShift = useStayOnBoard(bar, pos.x);
  const [typed, setTyped] = useState(edit.latex ?? "");
  const graph = useNewGraph(edit, typed);
  // A new graph's field stands over its box and its buttons under it (or over them both, low on the board, or else
  // under it across the tools, which are of no use meanwhile), so neither hides the plot. `offset`: how far each is moved from where it starts, in the box's top left corner.
  const keyboard = useKeyboardInset();
  const [offset, setOffset] = useState({ field: 0, bar: 0 });
  const graphHeight = graph ? graph.size.height * zoom : 0;
  useLayoutEffect(() => {
    const [el, buttons] = [field.current, bar.current];
    if (!el || !buttons || !graphHeight) return;
    const measure = () => {
      const [typing, keys] = [el.offsetHeight + APART, buttons.offsetHeight + APART];
      const under = pos.y + graphHeight + keys;
      const area = areaForField({ left: pos.x, right: pos.x + buttons.offsetWidth, top: pos.y, bottom: under });
      if (!area) return;
      const foot = screenFoot();
      const lift = pos.y - typing >= area.top ? -typing : 0;
      const below = graphHeight - el.offsetHeight;
      const over = lift - keys - typing;
      const next = {
        field: lift,
        bar:
          under <= Math.min(area.bottom, foot)
            ? below
            : lift && pos.y - typing - keys >= area.top
              ? over
              : under <= foot
                ? below
                : lift && APART - typing,
      };
      setOffset((was) => (was.field === next.field && was.bar === next.bar ? was : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(buttons);
    watch.observe(el);
    return () => watch.disconnect();
  }, [keyboard, graphHeight, pos]);
  const finished = useRef(false);
  const finishRef = useRef<(byKeyboard: boolean) => void>(() => {});
  const [openedAt] = useState(() => performance.now());
  const shield = useRef<HTMLDivElement>(null);

  // The board stays still under the field while typing (the field doesn't follow it),
  // and Ctrl + scroll mustn't zoom the whole page instead.
  useEffect(() => {
    const el = shield.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener("wheel", stop, { passive: false });
    return () => el.removeEventListener("wheel", stop);
  }, []);
  const onDone = useRef(props.onDone);
  useEffect(() => {
    onDone.current = props.onDone;
  });

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.value = edit.latex ?? "";
    if (edit.kind === "graph") el.placeholder = edit.display === "numberLine" ? "x>" : "y=";
    plainLetters(el);
    el.mathVirtualKeyboardPolicy = bigKeyboardChosen() ? "manual" : "auto";
    const finish = (byKeyboard: boolean) => {
      if (finished.current) return;
      finished.current = true;
      onDone.current(el.value, byKeyboard);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        // A frame later, once the field has taken in every key typed before this one.
        requestAnimationFrame(() => finish(true));
      }
    };
    const onFocusOut = () => {
      // MathLive's on-screen keyboard keeps focus in the field; anything else is
      // "clicking away", except the Interactive graphing button beside it.
      requestAnimationFrame(() => {
        const now = document.activeElement;
        // The big keyboard's keys (reached with Tab) are part of typing here too.
        if (!holder.current?.contains(now) && !now?.closest("[data-big-keyboard]")) finish(false);
      });
    };
    // An equation being edited tells the graph linked to it what's typed, as it's typed.
    const onInput = () => {
      setTyped(el.value);
      if (edit.kind === "formula" && edit.id) setEquationDraft(edit.id, el.value);
    };
    el.addEventListener("input", onInput);
    el.addEventListener("keydown", onKeyDown, true);
    el.addEventListener("focusout", onFocusOut);
    const stopReturn = onVirtualReturn(el, () => finish(true));
    finishRef.current = finish;
    // If something takes focus as the field opens (the end of the click or tap
    // that placed it, or a busy computer), it's given back until the field has it.
    const stopFocusing = focusField(el, () => finished.current);
    return () => {
      stopFocusing();
      stopReturn();
      el.removeEventListener("input", onInput);
      el.removeEventListener("keydown", onKeyDown, true);
      el.removeEventListener("focusout", onFocusOut);
      if (edit.kind === "formula" && edit.id) setEquationDraft(edit.id, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one editor per edit
  }, []);

  const isGraph = edit.kind === "graph";
  const interactive = isGraph && props.onInteractive ? props.onInteractive : null;
  const label = isGraph
    ? edit.display === "numberLine"
      ? "Inequality for the new number line, like x > 3. Enter to finish."
      : "Function for the new graph, like y = 2x + 1. Enter to finish."
    : edit.id
      ? "Edit the formula. Enter to finish."
      : "Type a formula. Enter to finish.";
  return (
    <>
      {/* Covers the board while typing. Pressing it is clicking away (back to the
          board), except the second press of a double-click, which would
          otherwise reach the board and open a text box there. */}
      <div
        aria-hidden="true"
        ref={shield}
        data-testid="inline-math-shield"
        className="absolute inset-0 z-[5] touch-none"
        onPointerDown={(e) => {
          e.preventDefault();
          const doubleClick =
            performance.now() - openedAt < DOUBLE_CLICK_MS && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 16;
          if (!doubleClick) finishRef.current(true);
        }}
        onMouseDown={(e) => e.preventDefault()}
      />
      {graph ? <NewGraphPreview graph={graph} at={pos} zoom={zoom} dark={props.dark ?? false} /> : null}
      {/* Escape is caught here for the island's buttons; the div itself isn't a control. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={holder}
        className="fixed z-(--mc-z-drawer) flex flex-col items-start gap-2"
        onKeyDown={(e) => {
          // Escape from the island's buttons finishes too, as it does in the field.
          if (e.key === "Escape" && e.target !== field.current) {
            e.preventDefault();
            finishRef.current(true);
          }
        }}
        style={{ left: pos.x, top: pos.y }}
      >
        <math-field
          ref={field}
          aria-label={label}
          data-testid="inline-math"
          className={INLINE_FIELD}
          style={{
            fontSize: isGraph ? undefined : Math.max(16, edit.fontSize * zoom),
            translate: fieldShift || offset.field ? `${fieldShift}px ${offset.field}px` : undefined,
          }}
        />
        {/* What's hard to type, and Done. No Cancel: clicking away or Escape does that. */}
        <div
          ref={bar}
          data-anim="rise"
          className="w-max max-w-[calc(100vw-1rem)]"
          style={{
            marginTop: overhang || undefined,
            translate: barShift || offset.bar ? `${barShift}px ${offset.bar}px` : undefined,
          }}
        >
          <EditorBar
            label="Formula"
            onDone={() => finishRef.current(false)}
            more={
              interactive ? (
                <Button
                  variant="quiet"
                  icon={<Hand size={18} />}
                  title="Place points, lines and shading by dragging them onto a bigger graph"
                  data-inline-interactive=""
                  onClick={() => {
                    if (finished.current) return;
                    finished.current = true;
                    interactive(field.current?.value ?? "");
                  }}
                  onBlur={() =>
                    requestAnimationFrame(() => {
                      if (!holder.current?.contains(document.activeElement)) finishRef.current(false);
                    })
                  }
                >
                  Interactive graphing
                </Button>
              ) : undefined
            }
          >
            <MathInsertKeys target={() => field.current} graph={isGraph} />
          </EditorBar>
        </div>
      </div>
    </>
  );
}
