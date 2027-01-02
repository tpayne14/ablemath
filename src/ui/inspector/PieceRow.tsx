import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../base";

/** A trash button at the end of a row: quiet until it is pointed at. */
export function RowDelete({ name, onDelete }: { name: string; onDelete(): void }) {
  return (
    <Button
      variant="quiet"
      iconOnly
      icon={<Trash2 size={18} />}
      className="shrink-0 text-muted not-aria-disabled:hover:text-danger"
      aria-label={`Remove ${name}`}
      onClick={onDelete}
    />
  );
}

/**
 * Something placed on a graph or number line, in Details: how it looks (a color button, whose menu also has its other
 * looks), where it is, and its trash button on one line. What takes more room than that (a line's two points) goes on a
 * second one (`where`), with the piece's name on the first. Its description is under it.
 */
export function PieceRow({
  look,
  name,
  children,
  where,
  description,
  onDelete,
}: {
  look: ReactNode;
  /** "Line 1": what is removed, and the row's group for screen readers. */
  name: string;
  /** Where it is, on the row itself. Left out, the name stands there. */
  children?: ReactNode;
  where?: ReactNode;
  description?: string;
  onDelete(): void;
}) {
  return (
    <div role="group" aria-label={name} className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        {look}
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {children ?? (
            <span aria-hidden="true" className="truncate font-semibold">
              {name}
            </span>
          )}
        </div>
        <RowDelete name={name} onDelete={onDelete} />
      </div>
      {where ? <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">{where}</div> : null}
      {description ? <p className="m-0 text-(length:--mc-text-sm) text-muted">{description}</p> : null}
    </div>
  );
}

const Mark = ({ children }: { children: string }) => (
  <span aria-hidden="true" className="text-(length:--mc-text-lg) text-muted">
    {children}
  </span>
);

/** Two short boxes written as a point is: ( x , y ). */
export function PointFields({ x, y }: { x: ReactNode; y: ReactNode }) {
  return (
    <span className="flex min-w-32 flex-1 items-center gap-1 *:min-w-0 [&>div]:flex-1">
      <Mark>(</Mark>
      {x}
      <Mark>,</Mark>
      {y}
      <Mark>)</Mark>
    </span>
  );
}

/**
 * An end of a segment as it is drawn: a closed dot (that number or point included) or an open circle (left out). A press
 * changes it to the other.
 */
export function DotToggle({
  label,
  open,
  color,
  onToggle,
}: {
  /** "Segment 1: left end". */
  label: string;
  open: boolean;
  color: string;
  onToggle(open: boolean): void;
}) {
  return (
    <Button
      variant="quiet"
      iconOnly
      className="shrink-0"
      icon={
        <span
          className="mc-as-drawn block size-4 rounded-full"
          style={open ? { border: `3px solid ${color}`, background: "#fff" } : { background: color }}
        />
      }
      aria-label={`${label}: ${open ? "open circle" : "closed dot"}`}
      tooltip={
        open ? "Open circle: not included. Press for a closed dot" : "Closed dot: included. Press for an open circle"
      }
      onClick={() => onToggle(!open)}
    />
  );
}
