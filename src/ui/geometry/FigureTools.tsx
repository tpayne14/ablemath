import { RotateCcw, RotateCw } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { MAX_HAND_MARKS, type Figure, type GeoPoint, type LengthUnit, type Point } from "../../doc/types";
import { angleSum, areaText, handMarkCount, lengthText } from "../../math/geoDescribe";
import { handArcs, handTicks, marksOf } from "../../math/geoMarks";
import { isGuide } from "../../math/geoEdits";
import {
  figureName,
  figurePoints,
  formatMeasure,
  perimeter,
  polygonArea,
  sideNames,
  sidesCross,
} from "../../math/geoMeasure";
import { parseAngle } from "../../math/geoSolve";
import { parseScale } from "../../math/normalize";
import type { Transform } from "../../math/geoTransform";
import { parseTypedNumber } from "../../math/format";
import { Button, Switch } from "../base";
import { FIELD_LOOK, FIELD_SIZE, NumberField } from "../fields";
import { PointFields } from "../inspector/PieceRow";
import { LINE, LINE_BUTTON, LINE_INPUT, LINE_LABEL } from "../lines";

const SELECT = `${FIELD_SIZE} w-0 min-w-28 flex-1 ${FIELD_LOOK}`;
const SMALL = "text-(length:--mc-text-sm) leading-snug";
const WORD = "shrink-0 text-(length:--mc-text-sm) text-muted";

/** A labeled part of the sizes panel: a heading, then its lines, with a hairline over all but the first. */
function Section({
  title,
  children,
  testId,
  plain,
}: {
  title: string;
  children: ReactNode;
  testId: string;
  /** Its one line says what it is: the heading is for screen readers. */
  plain?: boolean;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 not-first-of-type:border-0 not-first-of-type:border-t not-first-of-type:border-solid not-first-of-type:border-line not-first-of-type:pt-3"
      data-testid={testId}
    >
      <h4 id={id} className={plain ? "sr-only" : "m-0 text-(length:--mc-text-base) leading-tight font-semibold"}>
        {title}
      </h4>
      {children}
    </section>
  );
}

const Problem = ({ id, children }: { id: string; children: string }) => (
  <p
    id={id}
    role="alert"
    data-anim="collapse"
    className="m-0 text-(length:--mc-text-sm) leading-snug font-medium text-danger"
  >
    {children}
  </p>
);

/** Scale by a typed factor ("2", "1/2"): its field, what's wrong with it, and Scale. */
export function ScaleSection({ onScale }: { onScale(typed: string): string | null }) {
  const id = useId();
  const errorId = useId();
  const [scaleBy, setScaleBy] = useState("2");
  const [error, setError] = useState("");
  return (
    <Section title="Scale" testId="scale-section" plain>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(onScale(scaleBy) ?? "");
        }}
        className={LINE}
      >
        <label htmlFor={id} className={LINE_LABEL}>
          Scale by
        </label>
        <input
          id={id}
          className={LINE_INPUT}
          inputMode="decimal"
          autoComplete="off"
          value={scaleBy}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          onChange={(e) => {
            setScaleBy(e.target.value);
            setError("");
          }}
        />
        <Button type="submit" className={LINE_BUTTON}>
          Scale
        </Button>
      </form>
      {error ? <Problem id={errorId}>{error}</Problem> : null}
    </Section>
  );
}

/**
 * Measures: each polygon's perimeter, area and what its angles add up to (in
 * the geometry's unit), and a circle's radius to type. (Showing the angle sum and the unit are in the bar's menus.)
 */
export function MeasuresSection({
  selected,
  byId,
  unit,
  onRadius,
}: {
  selected: readonly Figure[];
  byId: ReadonlyMap<string, GeoPoint>;
  unit: LengthUnit | undefined;
  /** A circle's radius typed. */
  onRadius?(figureId: string, radius: number): void;
}) {
  const polygons = selected.filter((f) => f.type === "polygon");
  const circles = selected.filter((f) => f.type === "circle");
  return (
    <Section title="Measures" testId="measures-section">
      {circles.map((f) =>
        f.type === "circle" ? (
          <CircleMeasures key={f.id} circle={f} byId={byId} unit={unit} onRadius={(r) => onRadius?.(f.id, r)} />
        ) : null,
      )}
      {polygons.map((f) => {
        const corners = figurePoints(f, byId);
        const crossing = sidesCross(corners);
        return (
          <p key={f.id} className={`m-0 ${SMALL}`} data-testid="measures">
            {polygons.length > 1 ? <strong>{figureName(f, byId)}: </strong> : null}
            Perimeter {lengthText(perimeter(corners), unit)}
            {crossing ? null : (
              <>
                {" · "}Area {areaText(polygonArea(corners), unit, true)}
                {" · "}Angles add up to {formatMeasure(angleSum(corners.length))}°
              </>
            )}
          </p>
        );
      })}
    </Section>
  );
}

/** The choices for one angle's arcs (or one side's ticks): automatic (""), none, or 1 to MAX_HAND_MARKS. */
function handMarkOptions(which: "side" | "angle"): { value: string; label: string }[] {
  return [
    { value: "", label: "Automatic" },
    { value: "0", label: "None" },
    ...Array.from({ length: MAX_HAND_MARKS }, (_, i) => ({ value: String(i + 1), label: handMarkCount(which, i + 1) })),
  ];
}

/**
 * Arcs and ticks: which angles have arcs and which sides have tick marks, and
 * how many, chosen one by one (to show which are equal: two sides with one
 * tick each, two angles with two arcs each). Automatic follows the shape's
 * Angles and Equal marks. Each choice is one undo step.
 */
export function HandMarksSection({
  figure,
  byId,
  onChange,
}: {
  figure: Figure;
  byId: ReadonlyMap<string, GeoPoint>;
  /** One angle's arcs or one side's ticks: how many (0: none), or null: automatic. */
  onChange(which: "side" | "angle", index: number, count: number | null): void;
}) {
  const id = useId();
  if (figure.type !== "polygon") return null;
  const names = figurePoints(figure, byId).map((p) => p.name);
  const marks = marksOf(figure);
  const row = (which: "side" | "angle", index: number, label: string, value: number | undefined) => {
    const selectId = `${id}-${which}-${index}`;
    return (
      <div key={selectId} className="flex min-w-0 flex-col gap-1">
        <label htmlFor={selectId} className={WORD}>
          {label}
        </label>
        <select
          id={selectId}
          className={`${FIELD_SIZE} w-full min-w-0 ${FIELD_LOOK}`}
          data-hand-mark={`${which}:${index}`}
          value={value === undefined ? "" : String(value)}
          onChange={(e) => onChange(which, index, e.target.value === "" ? null : Number(e.target.value))}
        >
          {handMarkOptions(which).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  };
  return (
    <Section title="Marks by hand" testId="hand-marks-section">
      <p className={`m-0 text-muted ${SMALL}`}>
        Give equal angles the same number of arcs, and equal sides the same number of ticks.
      </p>
      <div role="group" aria-label="Angle arcs" className="grid grid-cols-2 gap-2">
        {names.map((n, i) => row("angle", i, `Angle ${n}`, handArcs(marks, i)))}
      </div>
      <div role="group" aria-label="Side tick marks" className="grid grid-cols-2 gap-2">
        {sideNames(names).map((n, i) => row("side", i, `Side ${n}`, handTicks(marks, i)))}
      </div>
    </Section>
  );
}

/** In the list, the words that tell them apart come first: "Up and down through its middle", "Side AB of Triangle ABC". */
const lineOption = (name: string) => name.replace(/^a line /, "").replace(/^./, (c) => c.toUpperCase());

/** A line a shape can be flipped across: through `a` and `b`, said as `name`. */
export interface LineChoice {
  readonly key: string;
  readonly name: string;
  readonly a: Point;
  readonly b: Point;
  /** A side's or line's two points, by id (none for an axis or a line through the middle). */
  readonly ids?: readonly [string, string];
}

/**
 * Turn, flip or slide: a copy (Make a copy, on to start with) or the shapes
 * themselves, turned by 90, −90 or 180 degrees or any typed angle about their
 * middle or a point; flipped across a line through their middle, an axis, or
 * any side or line; slid by a typed x and y; dilated by a scale factor from
 * their middle or a point. Each is one undo step.
 */
export function TransformSection({
  points,
  lines,
  middle,
  onTransform,
}: {
  /** Points they can be turned about (the geometry's, not guides). */
  points: readonly GeoPoint[];
  lines: readonly LineChoice[];
  /** The middle of the shapes selected. */
  middle: Point;
  onTransform(t: Transform, copy: boolean): void;
}) {
  const ids = {
    copy: useId(),
    degrees: useId(),
    about: useId(),
    across: useId(),
    dx: useId(),
    dy: useId(),
    error: useId(),
  };
  const [copy, setCopy] = useState(true);
  const [degrees, setDegrees] = useState("45");
  const [about, setAbout] = useState("middle");
  const [across, setAcross] = useState(lines[0]?.key ?? "");
  const [dx, setDx] = useState("2");
  const [dy, setDy] = useState("0");
  const [factor, setFactor] = useState("2");
  const [from, setFrom] = useState("middle");
  const dilateIds = { factor: useId(), from: useId() };
  const dilate = (e: FormEvent) => {
    e.preventDefault();
    const read = parseScale(factor);
    if ("error" in read) {
      setError(read.error);
      return;
    }
    setError("");
    const p = points.find((q) => q.id === from);
    onTransform(
      {
        kind: "dilate",
        factor: read.value,
        center: p ?? middle,
        centerName: p ? `point ${p.name}` : "its middle",
      },
      copy,
    );
  };
  const [error, setError] = useState("");
  const center = (): { at: Point; name: string } => {
    const p = points.find((q) => q.id === about);
    return p ? { at: p, name: `point ${p.name}` } : { at: middle, name: "its middle" };
  };
  const turn = (by: number) => {
    setError("");
    const c = center();
    onTransform({ kind: "rotate", degrees: by, about: c.at, aboutName: c.name }, copy);
  };
  const typedTurn = (e: FormEvent) => {
    e.preventDefault();
    const t = degrees.trim().replace(/°|degrees?/gi, "");
    const negative = t.startsWith("-") || t.startsWith("−");
    const read = parseAngle(t.replace(/^[-−]/, ""));
    if ("error" in read) {
      setError("Type how many degrees to turn, like 45, or −45 to turn clockwise.");
      return;
    }
    turn(negative ? -read.value : read.value);
  };
  const flip = (e: FormEvent) => {
    e.preventDefault();
    const line = lines.find((l) => l.key === across);
    if (!line) return;
    setError("");
    onTransform({ kind: "reflect", a: line.a, b: line.b, acrossName: line.name }, copy);
  };
  const slide = (e: FormEvent) => {
    e.preventDefault();
    const x = parseTypedNumber(dx);
    const y = parseTypedNumber(dy);
    if (x === null || y === null) {
      setError("Type how far to slide across and up, like 3 and −2.");
      return;
    }
    setError("");
    onTransform({ kind: "translate", dx: x, dy: y }, copy);
  };
  const pointOptions = points.map((p) => (
    <option key={p.id} value={p.id}>
      Point {p.name}
    </option>
  ));
  return (
    <Section title="Turn, flip and slide" testId="transform-section">
      <Switch
        label="Make a copy"
        title="On, the shape stays where it is and its image is a copy. Off, the shape itself moves"
        checked={copy}
        onCheckedChange={setCopy}
        className="-mx-2 w-auto! px-2!"
      />
      <div className={LINE}>
        <label htmlFor={ids.about} className={LINE_LABEL}>
          Turn about
        </label>
        <select id={ids.about} className={SELECT} value={about} onChange={(e) => setAbout(e.target.value)}>
          <option value="middle">Its middle</option>
          {pointOptions}
        </select>
      </div>
      <div role="group" aria-label="Turn" className="flex flex-wrap gap-(--mc-size-gap) *:flex-1">
        <Button icon={<RotateCcw size={18} />} aria-label="Turn 90° left" className="px-2!" onClick={() => turn(90)}>
          90°
        </Button>
        <Button icon={<RotateCw size={18} />} aria-label="Turn 90° right" className="px-2!" onClick={() => turn(-90)}>
          90°
        </Button>
        <Button aria-label="Turn 180°" className="px-2!" onClick={() => turn(180)}>
          180°
        </Button>
      </div>
      <form onSubmit={typedTurn} className={LINE}>
        <label htmlFor={ids.degrees} className={LINE_LABEL}>
          Turn left by<span className="sr-only">, in degrees</span>
        </label>
        <input
          id={ids.degrees}
          className={LINE_INPUT}
          inputMode="decimal"
          autoComplete="off"
          value={degrees}
          onChange={(e) => setDegrees(e.target.value)}
        />
        <Button type="submit" className={LINE_BUTTON}>
          Turn
        </Button>
      </form>
      <form onSubmit={flip} className="flex flex-col gap-1 pt-1">
        <label htmlFor={ids.across} className={WORD}>
          Flip across
        </label>
        <span className={LINE}>
          <select id={ids.across} className={SELECT} value={across} onChange={(e) => setAcross(e.target.value)}>
            {lines.map((l) => (
              <option key={l.key} value={l.key}>
                {lineOption(l.name)}
              </option>
            ))}
          </select>
          <Button type="submit" className={LINE_BUTTON}>
            Flip
          </Button>
        </span>
      </form>
      <form onSubmit={slide} className={`${LINE} pt-1`}>
        <label htmlFor={ids.dx} className={WORD}>
          <span className="sr-only">Slide </span>Across
        </label>
        <input
          id={ids.dx}
          className={`${LINE_INPUT} min-w-12! px-2!`}
          inputMode="decimal"
          autoComplete="off"
          value={dx}
          onChange={(e) => setDx(e.target.value)}
        />
        <label htmlFor={ids.dy} className={WORD}>
          <span className="sr-only">and </span>Up
        </label>
        <input
          id={ids.dy}
          className={`${LINE_INPUT} min-w-12! px-2!`}
          inputMode="decimal"
          autoComplete="off"
          value={dy}
          onChange={(e) => setDy(e.target.value)}
        />
        <Button type="submit" className={LINE_BUTTON}>
          Slide
        </Button>
      </form>
      <form onSubmit={dilate} className="flex flex-col gap-2 pt-1">
        <span className={LINE}>
          <label htmlFor={dilateIds.factor} className={LINE_LABEL}>
            Dilate by
          </label>
          <input
            id={dilateIds.factor}
            className={LINE_INPUT}
            inputMode="decimal"
            autoComplete="off"
            value={factor}
            onChange={(e) => setFactor(e.target.value)}
          />
        </span>
        <span className={LINE}>
          <label htmlFor={dilateIds.from} className={WORD}>
            from
          </label>
          <select id={dilateIds.from} className={SELECT} value={from} onChange={(e) => setFrom(e.target.value)}>
            <option value="middle">Its middle</option>
            {pointOptions}
          </select>
          <Button type="submit" className={LINE_BUTTON}>
            Dilate
          </Button>
        </span>
      </form>
      {error ? <Problem id={ids.error}>{error}</Problem> : null}
    </Section>
  );
}

/** A corner's letter and where it is, to type: A ( x , y ), on one line. */
export function CornerRow({
  kind,
  point,
  onMove,
}: {
  kind: "Point" | "Vertex";
  point: GeoPoint;
  onMove(to: Point): void;
}) {
  const { name, x, y } = point;
  return (
    <div role="group" aria-label={`${kind} ${name}`} className="flex items-center gap-2">
      <span aria-hidden="true" className="min-w-6 shrink-0 font-semibold">
        {name}
      </span>
      <PointFields
        x={<NumberField compact label={`${name}: x`} value={x} step={1} onCommit={(to) => onMove({ x: to, y })} />}
        y={<NumberField compact label={`${name}: y`} value={y} step={1} onCommit={(to) => onMove({ x, y: to })} />}
      />
    </div>
  );
}

/**
 * Coordinates: each point of the shape with its x and y to type (y going up),
 * the typed alternative to dragging. A constructed point says what it follows.
 */
export function CornersSection({
  figure,
  byId,
  describe,
  onMove,
}: {
  figure: Figure;
  byId: ReadonlyMap<string, GeoPoint>;
  /** A constructed point in words ("Point D, the midpoint of AB…"). */
  describe(pointId: string): string;
  onMove(pointId: string, to: Point): void;
}) {
  return (
    <Section title="Corners" testId="corners-section">
      {figurePoints(figure, byId).map((p) =>
        isGuide(p) ? null : p.rule ? (
          <p key={p.id} className={`m-0 ${SMALL}`}>
            {describe(p.id)}.
          </p>
        ) : (
          <CornerRow key={p.id} kind="Point" point={p} onMove={(to) => onMove(p.id, to)} />
        ),
      )}
    </Section>
  );
}

/**
 * A circle's measures: its radius to type, its circumference and area, and an
 * arc of a typed angle with its length and its sector's area.
 */
function CircleMeasures({
  circle,
  byId,
  unit,
  onRadius,
}: {
  circle: Extract<Figure, { type: "circle" }>;
  byId: ReadonlyMap<string, GeoPoint>;
  unit: LengthUnit | undefined;
  onRadius(radius: number): void;
}) {
  const angleId = useId();
  const [angle, setAngle] = useState("90");
  const r = circle.radius;
  const read = parseAngle(angle);
  const degrees = "value" in read ? read.value : null;
  return (
    <div className="flex flex-col gap-2" data-testid="circle-measures">
      <p className={`m-0 ${SMALL}`} data-testid="measures">
        <strong className="font-semibold">{figureName(circle, byId)}: </strong>
        Circumference {lengthText(2 * Math.PI * r, unit)} · Area {areaText(Math.PI * r * r, unit, true)}
      </p>
      <div className={LINE}>
        <span aria-hidden="true" className={LINE_LABEL}>
          Radius
        </span>
        <div className="w-0 min-w-16 flex-1">
          <NumberField compact label="Radius" value={r} step={1} min={0.01} onCommit={(v) => v > 0 && onRadius(v)} />
        </div>
      </div>
      <div className={LINE}>
        <label htmlFor={angleId} className={LINE_LABEL}>
          An arc of (°)
        </label>
        <input
          id={angleId}
          className={`${LINE_INPUT} text-center`}
          inputMode="decimal"
          autoComplete="off"
          value={angle}
          onChange={(e) => setAngle(e.target.value)}
        />
      </div>
      <p className={`m-0 text-muted ${SMALL}`} aria-live="polite" data-testid="arc-measures">
        {degrees === null
          ? "Type an angle, like 90."
          : `Arc length ${lengthText((degrees / 360) * 2 * Math.PI * r, unit)} · Sector area ${areaText((degrees / 360) * Math.PI * r * r, unit, true)}`}
      </p>
    </div>
  );
}

/** Two shapes compared: similar, congruent, or neither and why. */
export function CompareSection({ sentence }: { sentence: string }) {
  return (
    <Section title="Compare" testId="compare-section">
      <p className={`m-0 ${SMALL}`} data-testid="comparison">
        {sentence}.
      </p>
    </Section>
  );
}
