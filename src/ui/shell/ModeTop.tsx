import { Check } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../base";
import { ISLAND } from "../base/styles";
import { useShortWindow } from "./useShortWindow";

/** The room the hint needs between the two ends, in rem, to sit between them; less, and it has a row of its own. */
const BETWEEN_REM = 28;
/** The space kept between the hint and each end, and the row's padding at both sides together, in pixels. */
const BESIDE = 12;
const PADDING = 24;

/**
 * Where the hint goes: between the ends, the same distance from both edges (so it is centered whatever their
 * widths), when that leaves it room, else on a row of its own. `side`: that distance, in pixels.
 */
function useHintPlace(inset: number) {
  const row = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const s = Math.max(start.current?.scrollWidth ?? 0, end.current?.offsetWidth ?? 0) + BESIDE;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setSide(el.clientWidth - PADDING - inset - 2 * s >= BETWEEN_REM * rem ? s : null);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    for (const part of [el, start.current, end.current]) if (part) observer.observe(part);
    return () => observer.disconnect();
  }, [inset]);
  return { row, start, end, side };
}

/**
 * The top row of a mode (docs/modes-plan.md, Step 1; the design's Done / name / hint / tools row): Done at the
 * left with "Editing {name}" in bold beside it, the mode's key hint centered over the board's visible area (on a
 * row of its own where there isn't room), in a box the size of its words, and one island of icon buttons at the
 * right. The `<h2>` keeps the mode's old wording for screen readers (the visible words are the
 * name). `doneProps` carries the mode's own hook (`data-geometry-done`).
 */
export function ModeTop({
  titleId,
  heading,
  name,
  onDone,
  doneProps,
  hint,
  actions,
  actionsLabel,
  hintInset = 0,
}: {
  titleId: string;
  /** What screen readers hear: "Geometry: Triangle ABC (Escape also goes back)". */
  heading: ReactNode;
  /** What shows: "Editing triangle ABC". */
  name: string;
  onDone(): void;
  doneProps?: Record<`data-${string}`, string>;
  hint: ReactNode;
  /** The island's buttons, at the right. Left out: no island. */
  actions?: ReactNode;
  actionsLabel?: string;
  /** Room at the right that a panel takes: the hint is centered over what is left. */
  hintInset?: number;
}) {
  const { row, start, end, side } = useHintPlace(hintInset);
  const short = useShortWindow();
  // A hint that has to scroll is a stop for the keyboard, so its arrows scroll it.
  const strip = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setScrolls(el.scrollHeight > el.clientHeight + 1);
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    for (const child of el.children) sizes.observe(child);
    measure();
    return () => sizes.disconnect();
  }, [short, hint]);
  return (
    <div
      ref={row}
      data-floating-bar=""
      // With the hint between them, the two ends get columns of the same width, so it is centered.
      style={side === null ? undefined : { gridTemplateColumns: `${side}px minmax(0, 1fr) ${side + hintInset}px` }}
      className={`pointer-events-none relative z-[1] px-3 pt-3 pb-1 ${
        side === null ? "flex flex-wrap items-center gap-x-3 gap-y-1" : "grid items-center"
      }`}
    >
      <h2 id={titleId} className="sr-only">
        {heading}
      </h2>
      <div
        ref={start}
        className="pointer-events-auto flex min-w-0 items-center gap-3 justify-self-start max-md:min-w-min max-md:flex-[1_1_0]"
      >
        <Button
          variant="primary"
          icon={<Check size={20} />}
          onClick={onDone}
          className="min-h-(--mc-size-target-key)"
          {...doneProps}
        >
          Done
        </Button>
        {/* On a phone its name alone, in what room the buttons leave it, so they all share one row. */}
        <p
          aria-hidden="true"
          className="truncate text-(length:--mc-text-base) font-bold text-fg max-md:w-0 max-md:min-w-0 max-md:flex-1"
        >
          <span className="max-md:hidden">Editing </span>
          {name}
        </p>
      </div>
      {/* The hint's room is kept, two lines on a row of its own, so a longer one never moves what's below. */}
      <div
        data-testid="mode-hint-area"
        style={side === null ? { paddingRight: hintInset } : undefined}
        className={`flex min-w-0 items-center justify-center text-(length:--mc-text-sm) leading-snug ${
          side === null ? "order-last min-h-[calc(2lh+0.5rem)] basis-full" : "min-h-[calc(2lh+0.5rem)]"
        }`}
      >
        {/* A solid strip the size of the words, so the hint is read on the board's own color. */}
        {/* On a short window a long line scrolls in three lines' height, so the graph keeps its room. */}
        <div
          data-testid="mode-hint-strip"
          ref={strip}
          {...(scrolls ? { tabIndex: 0, role: "group", "aria-label": "How to use it" } : {})}
          className={`w-fit max-w-full rounded-(--mc-radius) bg-raised px-3 py-1 leading-snug ${
            short ? "pointer-events-auto max-h-[calc(3lh+0.5rem)] overflow-y-auto" : ""
          }`}
        >
          {hint}
        </div>
      </div>
      {actions ? (
        <div
          ref={end}
          role="group"
          aria-label={actionsLabel ?? "Tools"}
          className={`${ISLAND} ms-auto justify-self-end`}
        >
          {actions}
        </div>
      ) : null}
    </div>
  );
}
