import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hand, Maximize2, Square, ZoomIn, ZoomOut } from "lucide-react";
import type { WorkspaceActions } from "../../doc/actions";
import {
  GRAPH_LINE_WIDTHS,
  nextPieceColor,
  GRAPH_TEXT_SIZES,
  graphLineWidth,
  graphTextSize,
} from "../../doc/factories";
import type { Graph } from "../../doc/types";
import { formatNumber } from "../../math/format";
import { describeFunction, functionProblem } from "../../math/graph";
import { showsNumberLine } from "../../math/numberLine";
import { Button } from "../base";
import { TRAY } from "../base/styles";
import { NumberField } from "../fields";
import { ChoiceField } from "./ChoiceField";
import { TextSizeControl } from "./TextSizeControl";
import { FunctionRow } from "../math/FunctionRow";
import { isSquareGraph, makeGraphSquare } from "../math/squareGraph";
import { GraphSound, NumberLineSound } from "./GraphSound";
import { Group } from "./Group";
import { SliderRow } from "../math/SliderRow";
import { NumberLinePiecesEditor, PlanePiecesEditor, PointsEditor } from "./PiecesEditor";
import { rememberTextSize } from "../../settings/settings";

const ICON = 20;

/** Size choices for a select, with the graph's own value added if it isn't one of them (from a file). */
function sizeOptions(choices: readonly { value: number; label: string }[], current: number) {
  const options = choices.map((c) => ({ value: String(c.value), label: c.label }));
  return choices.some((c) => c.value === current)
    ? options
    : [...options, { value: String(current), label: formatNumber(current) }];
}

/**
 * Everything about a graph without dragging: functions typed as math, sliders
 * for parameters, points by coordinates, and the visible window by numbers or buttons.
 */
export function GraphEditor({
  graph,
  actions,
  registerFirstField,
  onInteractive,
}: {
  graph: Graph;
  actions: WorkspaceActions;
  registerFirstField(el: HTMLElement | null): void;
  /** Opens it in Interactive graphing. */
  onInteractive?(): void;
}) {
  const v = graph.viewport;
  const numberLine = showsNumberLine(graph.display, graph.functions);
  const several = graph.functions.length > 1;

  return (
    <div className="flex flex-col gap-3">
      {onInteractive ? (
        <Button variant="primary" icon={<Hand size={ICON} />} onClick={onInteractive} className="self-start">
          Move points
        </Button>
      ) : null}
      <Group heading="Functions">
        {graph.functions.map((fn, i) => (
          <FunctionRow
            key={fn.id}
            index={i}
            latex={fn.latex}
            color={fn.color}
            dash={fn.dash}
            summary={functionProblem(fn.latex, graph) || describeFunction(fn, graph)}
            error={Boolean(fn.latex.trim()) && functionProblem(fn.latex, graph) !== ""}
            register={i === 0 ? registerFirstField : undefined}
            onCommit={(latex) => actions.updateGraphFunction(graph.id, fn.id, { latex })}
            onColor={(color) => actions.updateGraphFunction(graph.id, fn.id, { color })}
            onDash={(dash) => actions.updateGraphFunction(graph.id, fn.id, { dash })}
            // At least one function always remains.
            keepRoom={several}
            onDelete={several ? () => actions.removeGraphFunction(graph.id, fn.id) : undefined}
          />
        ))}
        {/* The empty row: typing a function into it adds one (and it starts over, empty, below). */}
        <FunctionRow
          key={`new-${graph.functions.length}`}
          index={graph.functions.length}
          latex=""
          color={nextPieceColor(graph.functions.length)}
          isNew
          keepRoom={several}
          placeholder="Type a function"
          register={graph.functions.length === 0 ? registerFirstField : undefined}
          onCommit={(latex) => {
            if (latex.trim()) actions.addGraphFunction(graph.id, latex);
          }}
        />
      </Group>

      {graph.parameters.length ? (
        <Group heading="Sliders">
          {graph.parameters.map((p) => (
            <SliderRow
              key={p.name}
              param={p}
              onChange={(value) => actions.setParameter(graph.id, p.name, value)}
              onType={(value) => actions.typeParameter(graph.id, p.name, value)}
              onRange={(range) => actions.setParameterRange(graph.id, p.name, range)}
            />
          ))}
        </Group>
      ) : null}

      {numberLine ? null : <PointsEditor graph={graph} actions={actions} />}

      {numberLine ? (
        <NumberLinePiecesEditor graph={graph} actions={actions} />
      ) : (
        <PlanePiecesEditor graph={graph} actions={actions} />
      )}

      <Group
        heading="View"
        actions={
          <>
            {numberLine || isSquareGraph(graph) ? null : (
              <Button
                variant="quiet"
                className="px-2.5"
                icon={<Square size={18} />}
                title="Square the graph, with the same scale on both axes, so circles look round"
                onClick={() => makeGraphSquare(actions, graph)}
              >
                Make square
              </Button>
            )}
            <Button
              variant="quiet"
              className="px-2.5"
              icon={<Maximize2 size={18} />}
              onClick={() => actions.resetGraphView(graph.id)}
            >
              Reset view
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5">
          <Span axis="x" />
          <NumberField
            compact
            label={numberLine ? "From" : "x from"}
            value={v.xMin}
            onCommit={(xMin) => actions.setViewport(graph.id, { ...v, xMin })}
          />
          <To />
          <NumberField
            compact
            label={numberLine ? "To" : "x to"}
            value={v.xMax}
            onCommit={(xMax) => actions.setViewport(graph.id, { ...v, xMax })}
          />
          {numberLine ? null : (
            <>
              <Span axis="y" />
              <NumberField
                compact
                label="y from"
                value={v.yMin}
                onCommit={(yMin) => actions.setViewport(graph.id, { ...v, yMin })}
              />
              <To />
              <NumberField
                compact
                label="y to"
                value={v.yMax}
                onCommit={(yMax) => actions.setViewport(graph.id, { ...v, yMax })}
              />
            </>
          )}
        </div>
        {/* One joined control: closer and farther, then which way to look. */}
        <div
          role="group"
          aria-label="Zoom and move the graph"
          className={`flex flex-wrap justify-around gap-(--mc-size-gap) ${TRAY}`}
        >
          {(
            [
              ["Zoom out", ZoomOut, () => actions.zoomGraph(graph.id, 0.5)],
              ["Zoom in", ZoomIn, () => actions.zoomGraph(graph.id, 2)],
              ["Show more to the left", ArrowLeft, () => actions.panGraph(graph.id, -0.25, 0)],
              ["Show more to the right", ArrowRight, () => actions.panGraph(graph.id, 0.25, 0)],
              ...(numberLine
                ? []
                : ([
                    ["Show more above", ArrowUp, () => actions.panGraph(graph.id, 0, 0.25)],
                    ["Show more below", ArrowDown, () => actions.panGraph(graph.id, 0, -0.25)],
                  ] as const)),
            ] as const
          ).map(([label, Icon, run]) => (
            <Button
              key={label}
              variant="quiet"
              iconOnly
              className="flex-1"
              icon={<Icon size={20} />}
              aria-label={label}
              onClick={run}
            />
          ))}
        </div>
      </Group>
    </div>
  );
}

/** The axis a row of the view is about, as it is written in math. */
const Span = ({ axis }: { axis: string }) => (
  <i aria-hidden="true" className="w-4 font-serif text-[1.25em] leading-none">
    {axis}
  </i>
);
const To = () => (
  <span aria-hidden="true" className="text-(length:--mc-text-sm) text-muted">
    to
  </span>
);

/** What equations and tables linked to this graph add to it, in words: Details' Links section. */
export function GraphLinked({ linked }: { linked: string }) {
  return (
    <>
      <p className="m-0" data-testid="graph-linked">
        {linked}.
      </p>
      <p className="m-0 text-sm text-muted">
        To change them, select the equation or table; “Unlink from graph” takes one away.
      </p>
    </>
  );
}

export function GraphListen({ graph }: { graph: Graph }) {
  return showsNumberLine(graph.display, graph.functions) ? (
    <NumberLineSound graph={graph} />
  ) : (
    <GraphSound graph={graph} />
  );
}

/** How thick a graph's lines are and how big its numbers: Details' Look section. */
export function GraphLook({ graph, actions }: { graph: Graph; actions: WorkspaceActions }) {
  return (
    <>
      <ChoiceField
        label="Line width"
        value={String(graphLineWidth(graph))}
        options={sizeOptions(GRAPH_LINE_WIDTHS, graphLineWidth(graph))}
        onChange={(value) => actions.setGraphLook(graph.id, { lineWidth: Number(value) })}
      />
      <TextSizeControl
        label="Numbers"
        value={graphTextSize(graph)}
        options={[...GRAPH_TEXT_SIZES]}
        onChange={(size) => {
          rememberTextSize("graph", size);
          actions.setGraphLook(graph.id, { textSize: size });
        }}
      />
    </>
  );
}
