import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { announce } from "../../a11y/announcer";
import type { WorkspaceActions } from "../../doc/actions";
import { newId } from "../../doc/factories";
import { displayName } from "../../doc/naming";
import type { Graph, GraphLine, NumberLinePiece } from "../../doc/types";
import { describeLine, describeNumberLinePiece, describeRegion, endOpen, pieceNames } from "../../math/pieces";
import { Button, type MenuItem } from "../base";
import { NumberField, TextField } from "../fields";
import { ColorMenu } from "../shell/ColorMenu";
import { Group } from "./Group";
import { DotToggle, PieceRow, PointFields } from "./PieceRow";
import {
  addedLabel,
  movedLabel,
  newPiece,
  PIECE_COLORS,
  piecesOf,
  removedLabel,
  restyled,
  restyleLabel,
  withoutPiece,
  withPiece,
  type Piece,
  type PieceTool,
  type Restyle,
} from "../graphing/pieceEdits";

/** A radio item of a look menu. */
const choice = (label: string, on: boolean, onSelect: () => void, groupStart = false): MenuItem => ({
  label,
  groupStart,
  check: { on, kind: "radio" },
  onSelect,
});
/** A dot's two looks: closed (that number or point included) or open (left out). */
const dotChoices = (open: boolean, change: (open: boolean) => void): MenuItem[] => [
  choice("Closed dot (included)", !open, () => change(false), true),
  choice("Open circle (not included)", open, () => change(true)),
];

/** Changes to placed pieces typed in the details panel: each its own undo step, announced like a drag. */
function usePieceEdits(graph: Graph, actions: WorkspaceActions) {
  const pieces = piecesOf(graph);
  return {
    pieces,
    /** A piece moved to where it was typed. */
    move(piece: Piece) {
      actions.setPieces(graph.id, withPiece(pieces, piece).change, movedLabel(pieces, piece));
    },
    restyle(piece: Piece, change: Restyle) {
      actions.setPieces(
        graph.id,
        withPiece(pieces, restyled(piece, change)).change,
        restyleLabel(pieces, piece, change),
      );
    },
    remove(piece: Piece) {
      actions.setPieces(graph.id, withoutPiece(pieces, piece).change, removedLabel(pieces, piece));
    },
    /** A new piece in the middle of the view, to type where it goes. */
    add(tool: PieceTool, numberLine: boolean) {
      const v = graph.viewport;
      const middle = { x: (v.xMin + v.xMax) / 2, y: (v.yMin + v.yMax) / 2 };
      // Shading's point a little off the grid, so it's never right on a line through whole numbers.
      const at = tool === "shade" ? { x: Math.round(middle.x) + 0.5, y: Math.round(middle.y) + 0.5 } : middle;
      const piece = newPiece(tool, at, graph, v, newId(), numberLine);
      actions.setPieces(graph.id, withPiece(pieces, piece).change, addedLabel(piece, displayName(graph)));
    },
  };
}

/** An Add button at the end of a group's title: a plus and what it adds ("+ Segment", named "Add segment"). */
const Add = ({ what, onClick }: { what: string; onClick(): void }) => (
  <Button
    variant="quiet"
    icon={<Plus size={18} />}
    className="gap-1! px-2!"
    aria-label={`Add ${what}`}
    onClick={onClick}
  >
    {what.charAt(0).toUpperCase() + what.slice(1)}
  </Button>
);

/**
 * The lines, segments and shading placed on a coordinate plane, typed instead
 * of dragged: each line's two points, how it's drawn (and whether a segment's
 * ends are open), its color, and the point each shaded region is around.
 * (Points are in the Points group.)
 */
export function PlanePiecesEditor({ graph, actions }: { graph: Graph; actions: WorkspaceActions }) {
  const edits = usePieceEdits(graph, actions);
  const names = pieceNames(graph);
  const { plotLines, shadedRegions } = edits.pieces;

  const moveEnd = (line: GraphLine, end: "a" | "b", axis: "x" | "y", value: number) => {
    const p = { ...line[end], [axis]: value };
    const other = end === "a" ? line.b : line.a;
    if (p.x === other.x && p.y === other.y) {
      announce(`A ${line.kind} needs two different points, so that wasn't changed.`, "assertive");
      return;
    }
    edits.move({ list: "plotLines", value: { ...line, [end]: p } });
  };

  return (
    <>
      <Group
        heading="Lines"
        name="Lines and segments"
        actions={
          <>
            <Add what="line" onClick={() => edits.add("line", false)} />
            <Add what="segment" onClick={() => edits.add("segment", false)} />
          </>
        }
      >
        {plotLines.map((line) => {
          const name = names.get(line.id) ?? "Line";
          const piece: Piece = { list: "plotLines", value: line };
          const end = (e: "a" | "b") => {
            const which = e === "a" ? "first" : "second";
            const open = endOpen(line, e);
            return (
              <div className={`flex flex-1 items-center gap-0.5 ${line.kind === "segment" ? "min-w-48" : "min-w-36"}`}>
                {line.kind === "segment" ? (
                  <DotToggle
                    label={`${name}: ${which} point`}
                    open={open}
                    color={line.color}
                    onToggle={(next) => edits.restyle(piece, e === "a" ? { aOpen: next } : { bOpen: next })}
                  />
                ) : null}
                <PointFields
                  x={
                    <NumberField
                      compact
                      label={`${name}: ${which} point x`}
                      value={line[e].x}
                      onCommit={(v) => moveEnd(line, e, "x", v)}
                    />
                  }
                  y={
                    <NumberField
                      compact
                      label={`${name}: ${which} point y`}
                      value={line[e].y}
                      onCommit={(v) => moveEnd(line, e, "y", v)}
                    />
                  }
                />
              </div>
            );
          };
          return (
            <PieceRow
              key={line.id}
              name={name}
              description={describeLine(line, name)}
              onDelete={() => edits.remove(piece)}
              look={
                <ColorMenu
                  label={`Look of ${name}`}
                  colors={PIECE_COLORS}
                  color={line.color}
                  look={line.dashed ? "dashed" : "solid"}
                  onPick={(color) => edits.restyle(piece, { color })}
                  more={[
                    choice("Solid line", !line.dashed, () => edits.restyle(piece, { dashed: false }), true),
                    choice("Dashed line", line.dashed, () => edits.restyle(piece, { dashed: true })),
                    choice(
                      "Across the graph",
                      line.kind === "line",
                      () => edits.restyle(piece, { kind: "line" }),
                      true,
                    ),
                    choice("Between its points", line.kind === "segment", () =>
                      edits.restyle(piece, { kind: "segment" }),
                    ),
                  ]}
                />
              }
              where={
                <>
                  {end("a")}
                  {end("b")}
                </>
              }
            />
          );
        })}
      </Group>

      <Group heading="Shading" actions={<Add what="shading" onClick={() => edits.add("shade", false)} />}>
        {shadedRegions.map((region) => {
          const name = names.get(region.id) ?? "Shaded region";
          const piece: Piece = { list: "shadedRegions", value: region };
          return (
            <PieceRow
              key={region.id}
              name={name}
              description={describeRegion(region, name, graph)}
              onDelete={() => edits.remove(piece)}
              look={
                <ColorMenu
                  label={`Look of ${name}`}
                  colors={PIECE_COLORS}
                  color={region.color}
                  onPick={(color) => edits.restyle(piece, { color })}
                />
              }
            >
              <span aria-hidden="true" className="shrink-0 text-(length:--mc-text-sm) text-muted">
                around
              </span>
              <PointFields
                x={
                  <NumberField
                    compact
                    label={`${name}: point x`}
                    value={region.at.x}
                    step={0.5}
                    onCommit={(x) => edits.move({ ...piece, value: { ...region, at: { ...region.at, x } } })}
                  />
                }
                y={
                  <NumberField
                    compact
                    label={`${name}: point y`}
                    value={region.at.y}
                    step={0.5}
                    onCommit={(y) => edits.move({ ...piece, value: { ...region, at: { ...region.at, y } } })}
                  />
                }
              />
            </PieceRow>
          );
        })}
      </Group>
    </>
  );
}

/** The points placed on a coordinate plane: each its name, where it is, and its look (closed or open, and its color). */
export function PointsEditor({ graph, actions }: { graph: Graph; actions: WorkspaceActions }) {
  const edits = usePieceEdits(graph, actions);
  const v = graph.viewport;
  return (
    <Group
      heading="Points"
      actions={
        <Add
          what="point"
          onClick={() =>
            actions.addPlotPoint(graph.id, {
              x: Math.round((v.xMin + v.xMax) / 2),
              y: Math.round((v.yMin + v.yMax) / 2),
            })
          }
        />
      }
    >
      {graph.plotPoints.map((p) => {
        const piece: Piece = { list: "plotPoints", value: p };
        return (
          <PieceRow
            key={p.id}
            name={`point ${p.name}`}
            onDelete={() => actions.removePlotPoint(graph.id, p.id)}
            look={
              <ColorMenu
                label={`Look of point ${p.name}`}
                colors={PIECE_COLORS}
                color={p.color ?? "#1e1e1e"}
                look={p.open ? "open" : "solid"}
                onPick={(color) => edits.restyle(piece, { color })}
                more={dotChoices(Boolean(p.open), (open) => edits.restyle(piece, { open }))}
              />
            }
          >
            <div className="w-13 shrink-0">
              <TextField
                compact
                label={`Name of point ${p.name}`}
                value={p.name}
                onCommit={(name) => actions.renamePlotPoint(graph.id, p.id, name)}
              />
            </div>
            <PointFields
              x={
                <NumberField
                  compact
                  label={`${p.name}: x`}
                  value={p.x}
                  step={0.5}
                  onCommit={(x) => actions.movePlotPoint(graph.id, p.id, { x, y: p.y })}
                />
              }
              y={
                <NumberField
                  compact
                  label={`${p.name}: y`}
                  value={p.y}
                  step={0.5}
                  onCommit={(y) => actions.movePlotPoint(graph.id, p.id, { x: p.x, y })}
                />
              }
            />
          </PieceRow>
        );
      })}
    </Group>
  );
}

/** What's placed on a number line, typed instead of dragged: each dot, segment and ray, where it is and how it looks. */
export function NumberLinePiecesEditor({ graph, actions }: { graph: Graph; actions: WorkspaceActions }) {
  const edits = usePieceEdits(graph, actions);
  const names = pieceNames(graph);
  const placed = edits.pieces.numberLinePieces;
  const moveTo = (p: NumberLinePiece, change: Partial<NumberLinePiece>) => {
    const next = { ...p, ...change } as NumberLinePiece;
    if (next.kind === "segment" && !(next.from < next.to)) {
      announce("A segment's left end has to be less than its right end, so that wasn't changed.", "assertive");
      return;
    }
    edits.move({ list: "numberLinePieces", value: next });
  };
  const word = (text: string) => (
    <span aria-hidden="true" className="shrink-0 text-(length:--mc-text-sm) text-muted">
      {text}
    </span>
  );

  return (
    <Group
      heading="On the line"
      name="Placed on the line"
      actions={
        <>
          <Add what="point" onClick={() => edits.add("closedPoint", true)} />
          <Add what="segment" onClick={() => edits.add("lineSegment", true)} />
          <Add what="ray" onClick={() => edits.add("ray", true)} />
        </>
      }
    >
      {placed.map((p) => {
        const name = names.get(p.id) ?? "Piece";
        const piece: Piece = { list: "numberLinePieces", value: p };
        const box = (label: string, value: number, onCommit: (v: number) => void) => (
          <div className="min-w-12 flex-1">
            <NumberField compact label={`${name}: ${label}`} value={value} onCommit={onCommit} />
          </div>
        );
        return (
          <PieceRow
            key={p.id}
            name={name}
            description={describeNumberLinePiece(p, name)}
            onDelete={() => edits.remove(piece)}
            look={
              <ColorMenu
                label={`Look of ${name}`}
                colors={PIECE_COLORS}
                color={p.color}
                look={p.kind !== "segment" && p.open ? "open" : "solid"}
                onPick={(color) => edits.restyle(piece, { color })}
                more={p.kind === "segment" ? [] : dotChoices(p.open, (open) => edits.restyle(piece, { open }))}
              />
            }
            where={
              p.kind === "segment" ? (
                <>
                  <DotToggle
                    label={`${name}: left end`}
                    open={p.fromOpen}
                    color={p.color}
                    onToggle={(fromOpen) => edits.restyle(piece, { fromOpen })}
                  />
                  {box("from", p.from, (from) => moveTo(p, { from }))}
                  {word("to")}
                  {box("to", p.to, (to) => moveTo(p, { to }))}
                  <DotToggle
                    label={`${name}: right end`}
                    open={p.toOpen}
                    color={p.color}
                    onToggle={(toOpen) => edits.restyle(piece, { toOpen })}
                  />
                </>
              ) : undefined
            }
          >
            {p.kind === "segment" ? undefined : (
              <>
                {word(p.kind === "ray" ? "from" : "at")}
                {box("at", p.at, (at) => moveTo(p, { at }))}
                {p.kind === "ray" ? (
                  <Button
                    variant="quiet"
                    className="shrink-0 px-2.5"
                    icon={p.toward === "right" ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
                    aria-label={`${name}: points ${p.toward}`}
                    title={`Press to point it ${p.toward === "right" ? "left" : "right"}`}
                    onClick={() => edits.restyle(piece, { toward: p.toward === "right" ? "left" : "right" })}
                  >
                    {p.toward === "right" ? "Right" : "Left"}
                  </Button>
                ) : null}
              </>
            )}
          </PieceRow>
        );
      })}
    </Group>
  );
}
