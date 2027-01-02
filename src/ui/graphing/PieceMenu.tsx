import { Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { colorName } from "../../doc/palette";
import { formatPair } from "../../math/format";
import { endOpen } from "../../math/pieces";
import { Button, SegmentedControl } from "../base";
import { POPUP } from "../base/styles";
import { useCloseOnOutsidePress, type Spot } from "../floatingMenu";
import { Swatch } from "../shell/StyleControls";
import { besideGraph, underGraph, underPiece, type MenuRoom } from "../shell/menuPlace";
import { groupName, PIECE_COLORS, pieceName, type Piece, type Pieces, type Restyle } from "./pieceEdits";

export type { Spot } from "../floatingMenu";

/** One kind of option the selected pieces share, and its choices (`is` says whether a piece has that one). */
interface Option {
  readonly label: string;
  /** The words shown beside it, where the label says more than is needed. */
  readonly short?: string;
  readonly choices: readonly { label: string; change: Restyle; is: (p: Piece) => boolean }[];
}

const isPoint = (p: Piece) => p.list === "plotPoints" || (p.list === "numberLinePieces" && p.value.kind === "point");
const isRay = (p: Piece) => p.list === "numberLinePieces" && p.value.kind === "ray";
const isSegment = (p: Piece) => p.list === "plotLines" && p.value.kind === "segment";
const isLineSegment = (p: Piece) => p.list === "numberLinePieces" && p.value.kind === "segment";
const open = (p: Piece) => Boolean((p.value as { open?: boolean }).open);
const value = <K extends string>(p: Piece, key: K) => (p.value as unknown as Record<K, unknown>)[key];

/**
 * Where the options go, and their form: a small panel beside the graph, or, without room for one there, a bar of one
 * or two rows under the graph (menuPlace.ts). Measured before it's painted, and again when its own size changes.
 */
function usePlace(anchor: Spot, room: () => MenuRoom | null, start: "panel" | "bar", selected: string) {
  const menu = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState(start);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  // Something else selected: a panel again, if there is room for one.
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setForm(start);
  }
  const roomNow = useRef(room);
  useLayoutEffect(() => {
    roomNow.current = room;
  });
  const { left, top, right, bottom } = anchor;
  useLayoutEffect(() => {
    const el = menu.current;
    if (!el) return;
    const place = () => {
      const size = { width: el.offsetWidth, height: el.offsetHeight };
      const spot = { left, top, right, bottom };
      const area = roomNow.current();
      const beside = form === "panel" && area ? besideGraph(size, spot, area) : null;
      if (form === "panel" && !beside) return setForm("bar");
      const next =
        beside ??
        (area && underGraph(size, spot, area)) ??
        underPiece(size, spot, { width: window.innerWidth, height: window.innerHeight });
      setAt((was) => (was && was.left === next.left && was.top === next.top ? was : next));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [form, left, top, right, bottom]);
  return { menu, at, form };
}

/**
 * The options for the pieces selected (one tapped, or several in a box), beside
 * the graph: what they all share of their look (closed or open, solid or dashed,
 * each end of a segment, which way a ray points), their color, and Delete. Each
 * choice applies to them all at once, as one undo step; a choice is shown
 * pressed when they all have it. Escape or tapping elsewhere closes it.
 */
export function PieceMenu({
  selected,
  pieces,
  anchor,
  room,
  phone,
  dark,
  onChange,
  onDelete,
  onClose,
}: {
  selected: readonly Piece[];
  pieces: Pieces;
  /** Where the pieces are on screen: the options open level with them. */
  anchor: Spot;
  /** Where the graph is, and the room around it. */
  room(): MenuRoom | null;
  phone: boolean;
  /** The board is dark: the colors show as it draws them. */
  dark: boolean;
  onChange(change: Restyle): void;
  onDelete(): void;
  onClose(): void;
}) {
  const ids = selected.map((p) => p.value.id).join(" ");
  const { menu, at, form } = usePlace(anchor, room, phone ? "bar" : "panel", ids);
  const panel = form === "panel";
  const single = selected.length === 1 ? selected[0]! : null;
  const name = single ? pieceName(pieces, single) : groupName(selected);
  const title = name.charAt(0).toUpperCase() + name.slice(1);

  // Opens with its first choice focused, once it has its place, so the keyboard and screen readers land in it.
  const placed = at !== null;
  useEffect(() => {
    if (placed) menu.current?.querySelector<HTMLElement>("button, [role=radio]")?.focus();
  }, [ids, menu, placed]);

  // Tapping anywhere else closes it (Escape is handled by Interactive graphing, which closes it first).
  useCloseOnOutsidePress(menu, onClose);

  const options: Option[] = [];
  const all = (test: (p: Piece) => boolean) => selected.length > 0 && selected.every(test);
  const closedOpen = (key: "open" | "aOpen" | "bOpen" | "fromOpen" | "toOpen", is: (p: Piece) => boolean) => [
    { label: "Closed", change: { [key]: false } as Restyle, is: (p: Piece) => !is(p) },
    { label: "Open", change: { [key]: true } as Restyle, is },
  ];
  if (all(isPoint) || all(isRay) || all((p) => isPoint(p) || isRay(p))) {
    const label = all(isPoint) ? "Point" : all(isRay) ? "End" : "Dot";
    options.push({ label, choices: closedOpen("open", open) });
  }
  if (all((p) => p.list === "plotLines")) {
    options.push({
      label: "Line",
      choices: [
        { label: "Solid", change: { dashed: false }, is: (p) => !value(p, "dashed") },
        { label: "Dashed", change: { dashed: true }, is: (p) => Boolean(value(p, "dashed")) },
      ],
    });
  }
  // A segment's two ends, each closed or open, named as their handles are (with where they are, for one).
  if (all(isSegment)) {
    const where = (end: "a" | "b") =>
      single?.list === "plotLines" ? formatPair(single.value[end].x, single.value[end].y) : undefined;
    const end = (e: "a" | "b") => (p: Piece) => p.list === "plotLines" && endOpen(p.value, e);
    const named = (words: string, e: "a" | "b") => ({
      label: [words, where(e)].filter(Boolean).join(" "),
      short: where(e),
    });
    options.push(
      { ...named("First point", "a"), choices: closedOpen("aOpen", end("a")) },
      { ...named("Second point", "b"), choices: closedOpen("bOpen", end("b")) },
    );
  }
  if (all(isLineSegment)) {
    options.push(
      { label: "Left end", choices: closedOpen("fromOpen", (p) => Boolean(value(p, "fromOpen"))) },
      { label: "Right end", choices: closedOpen("toOpen", (p) => Boolean(value(p, "toOpen"))) },
    );
  }
  if (all(isRay)) {
    options.push({
      label: "Points",
      choices: [
        { label: "Left", change: { toward: "left" }, is: (p) => value(p, "toward") === "left" },
        { label: "Right", change: { toward: "right" }, is: (p) => value(p, "toward") === "right" },
      ],
    });
  }

  // A choice is pressed when every selected piece has it; with a mix, none is.
  const color = selected.every((p) => p.value.color === selected[0]?.value.color) ? selected[0]?.value.color : null;

  return (
    <div
      ref={menu}
      role="toolbar"
      aria-label={`${title} options`}
      data-testid="piece-menu"
      data-form={form}
      data-anim="pop"
      data-floating-bar=""
      className={`${POPUP} fixed z-[40] flex max-w-[calc(100vw-1rem)] text-fg ${
        panel ? "w-max flex-col gap-2.5 p-3" : "flex-wrap items-center gap-x-3 gap-y-1 p-1.5"
      }`}
      style={at ? { left: at.left, top: at.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      {panel ? (
        <p
          aria-hidden="true"
          className="m-0 flex min-h-(--mc-size-target) items-center pe-[calc(var(--mc-size-target)+0.5rem)] font-bold"
        >
          {title}
        </p>
      ) : null}
      {options.map((o) => (
        <div key={o.label} className="flex items-center justify-between gap-3">
          {/* Two alike (a segment's ends) say which is which; one alone needs no words. */}
          {options.length > 1 ? (
            <span aria-hidden="true" className={`text-(length:--mc-text-sm) text-muted ${panel ? "" : "ps-1.5"}`}>
              {o.short ?? o.label}
            </span>
          ) : null}
          <SegmentedControl
            label={o.label}
            options={o.choices.map((c) => ({ value: c.label, label: c.label }))}
            value={o.choices.find((c) => all(c.is))?.label ?? ""}
            onValueChange={(v) => onChange(o.choices.find((c) => c.label === v)!.change)}
            className={panel && options.length === 1 ? "flex-1" : undefined}
          />
        </div>
      ))}
      <div role="group" aria-label="Color" className={`flex items-center ${panel ? "-mx-1.5" : ""}`}>
        {PIECE_COLORS.map((c) => (
          <Swatch
            key={c}
            color={c}
            name={colorName(c)}
            chosen={color === c}
            dark={dark}
            onPick={() => onChange({ color: c })}
          />
        ))}
      </div>
      {panel ? null : <span aria-hidden="true" className="mx-1 my-1.5 w-px self-stretch bg-line" />}
      <Button
        variant="quiet"
        iconOnly
        icon={<Trash2 size={20} />}
        aria-label={`Delete ${name}`}
        tooltip={single ? undefined : "Delete or Backspace removes them all"}
        className={`text-muted not-aria-disabled:hover:text-danger ${panel ? "absolute end-2 top-3" : ""}`}
        onClick={onDelete}
      />
    </div>
  );
}
