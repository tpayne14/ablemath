import { Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useMediaQuery, useSettings } from "../../settings/settings";
import { AddMenu } from "../AddMenu";
import type { AddItem } from "../addObject";
import { ToolButton } from "../base";
import { ISLAND } from "../base/styles";
import { TOOL_INFO, type AppTool } from "../tools";
import { isShapeTool, type ShapeTool } from "./shapeTools";
import { workspaceOf, workspaceTools } from "./workspaces";
import { useScrollEdges } from "./useScrollEdges";

/** Select and Move, then the drawing tools, then Text and Formula (the text and function group): every workspace has them. */
const POINTERS: readonly AppTool[] = ["select", "hand"];
const DRAWING: readonly AppTool[] = ["freehand", "highlighter", "eraser"];
// Note is reached from Text: its bar offers Text box or Sticky note (the dock has no room for another button).
const WRITING: readonly AppTool[] = ["text", "formula"];
// Grid math stands with them in the courses that have it (the owner, 1 January 2027).
const WITH_WRITING: readonly AppTool[] = ["gridMath"];

export interface ToolDockProps {
  tool: AppTool;
  onTool(tool: AppTool): void;
  /** Something chosen from the Add menu (the + button). */
  onAdd(item: AddItem): void;
  /** Counts up each time the Add menu is asked for by key (Shift + A). */
  openAddRequest?: number;
  /** Rows of whoever opened the board, in the Add menu. */
  addItems?: readonly AddItem[] | undefined;
  /** Ids of Add menu rows not offered. */
  hideAdd?: readonly string[] | undefined;
  canvasReady: boolean;
  inert?: boolean;
  /** The shell's rows have run out of room (useCramped): on a phone the + scrolls with the tools, to leave them theirs. */
  cramped?: boolean;
}

/**
 * The tool dock (docs/design-system.md, section 9; Compact UI, Step 3): one island at the bottom center
 * on every device, as in the design's Dock. Icons with a tooltip, or with Accessible sizes the name under
 * each. The tool in use is filled, lifted and `aria-pressed`. Similar tools share a flyout, and Shapes stands with the drawing tools (Pen, Highlighter, Eraser): Shapes stands
 * for Rectangle, Diamond, Oval, Line and Arrow (its kinds open in the tool style bar above, and R, D, O,
 * L and A still choose each). The dock is centered when it fits; when it doesn't it wraps into rows, and on a phone it scrolls sideways instead, beside the + button, which stays.
 */
export function ToolDock({
  tool,
  onTool,
  openAddRequest = 0,
  onAdd,
  addItems,
  hideAdd,
  canvasReady,
  inert,
  cramped = false,
}: ToolDockProps) {
  const letters = useSettings((s) => s.letterShortcuts);
  const workspace = workspaceOf(useSettings((s) => s.workspace));
  const nav = useRef<HTMLElement>(null);
  const phone = useMediaQuery("(width < 48rem)");
  const addStays = phone && !cramped;
  // The + button's Add menu: a searchable menu above it.
  const addButton = useRef<HTMLButtonElement>(null);
  const [addOpen, setAddOpen] = useState(false);
  const addMenuId = useId();
  const [seenRequest, setSeenRequest] = useState(openAddRequest);
  if (openAddRequest !== seenRequest) {
    setSeenRequest(openAddRequest);
    setAddOpen(true);
  }
  const others = workspaceTools(workspace.id);
  const writing = [...WRITING, ...others.filter((t) => WITH_WRITING.includes(t))];
  const inline = others.filter((t) => !isShapeTool(t) && !WITH_WRITING.includes(t));
  const hasShapes = others.some(isShapeTool);

  // The shape the Shapes button stands for: the last one used (Rectangle to start).
  const [lastShape, setLastShape] = useState<ShapeTool>("rectangle");
  if (isShapeTool(tool) && tool !== lastShape) setLastShape(tool);

  // The chosen tool is kept in view when the dock scrolls (a phone, or a short list of room).
  useEffect(() => {
    const chosen = nav.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    chosen?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
  }, [tool]);

  const tools = useRef<HTMLDivElement>(null);
  useScrollEdges(tools);

  const button = (t: AppTool) => {
    const info = TOOL_INFO[t];
    return (
      <ToolButton
        key={t}
        look="dock"
        nameBySize
        label={info.label}
        icon={info.icon}
        pressed={tool === t}
        onSelect={() => onTool(t)}
        disabled={!canvasReady}
        shortcut={letters ? info.key : undefined}
        aria-keyshortcuts={letters ? info.key : undefined}
        className="shrink-0"
      />
    );
  };
  const divider = (
    <span
      aria-hidden="true"
      data-scan-break=""
      className={`my-1.5 w-px shrink-0 self-stretch bg-line ${phone ? "" : "mx-1"}`}
    />
  );
  const shape = TOOL_INFO[lastShape];
  // The first two and the last two are never split between rows, so no row is ever left with one button (the + alone).
  const pair = "flex shrink-0 items-center gap-(--mc-size-gap)";
  const tail = inline.length ? inline.slice(-1) : writing.slice(-1);
  const add = (
    <ToolButton
      look="dock"
      nameBySize
      label="Add object"
      shortLabel="Add"
      icon={<Plus size={20} />}
      pressed={null}
      onSelect={() => setAddOpen((was) => !was)}
      ref={addButton}
      disabled={!canvasReady}
      shortcut={letters ? "Shift + A" : undefined}
      aria-keyshortcuts={letters ? "Shift+A" : undefined}
      aria-haspopup="listbox"
      aria-expanded={addOpen}
      aria-controls={addOpen ? addMenuId : undefined}
      className="shrink-0"
    />
  );
  return (
    <nav
      ref={nav}
      aria-label="Tools"
      data-floating-bar=""
      inert={inert}
      className={`${ISLAND} relative z-(--mc-z-dock) max-w-full`}
    >
      {/* On a phone the tools are one row that scrolls sideways, and the + stays beside it, always in reach. On anything
          wider they wrap into rows, so the dock never scrolls sideways at large text or button sizes (the owner,
          17 December 2026, T48). */}
      <div
        ref={tools}
        role="group"
        aria-label="Tools"
        className={`flex items-center gap-(--mc-size-gap) ${
          // The scroller's own padding keeps the chosen tool's glow and the focus ring from being cut off.
          phone ? "mc-scroll-fade -m-1.5 min-w-0 flex-1 overflow-x-auto p-1.5" : "flex-wrap justify-center"
        }`}
      >
        <span className={pair}>{POINTERS.map(button)}</span>
        {divider}
        {DRAWING.map(button)}
        {hasShapes ? (
          <ToolButton
            look="dock"
            nameBySize
            label="Shapes"
            icon={shape.icon}
            pressed={isShapeTool(tool)}
            onSelect={() => onTool(isShapeTool(tool) ? tool : lastShape)}
            disabled={!canvasReady}
            className="shrink-0"
          />
        ) : null}
        {divider}
        {writing.filter((t) => !tail.includes(t)).map(button)}
        {inline.length ? divider : null}
        {workspace.id === "all" ? null : (
          // The course's name, then only its tools. The other tools stay reachable from the command box and by key.
          <span className="shrink-0 px-2 text-(length:--mc-text-sm) leading-tight font-semibold text-muted">
            {workspace.label}
          </span>
        )}
        {inline.filter((t) => !tail.includes(t)).map(button)}
        {addStays ? (
          tail.map(button)
        ) : (
          <span className={pair}>
            {tail.map(button)}
            {divider}
            {add}
          </span>
        )}
      </div>
      {addStays ? (
        <>
          <span aria-hidden="true" data-scan-break="" className="mx-1 my-1.5 w-px shrink-0 self-stretch bg-line" />
          {add}
        </>
      ) : null}
      <AddMenu
        open={addOpen}
        anchor={addButton}
        id={addMenuId}
        onClose={(returnFocus) => {
          setAddOpen(false);
          if (returnFocus) addButton.current?.focus();
        }}
        onChoose={onAdd}
        shortcut={letters ? "Shift + A" : undefined}
        extra={addItems}
        hide={hideAdd}
      />
    </nav>
  );
}
