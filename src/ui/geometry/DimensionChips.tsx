import { useEffect, useId, useState, type FormEvent } from "react";
import { pythagorean, readField, type Preset } from "../../math/geoPresets";
import { Button, CloseButton } from "../base";
import { POPUP } from "../base/styles";
import { FIELD_LOOK, FIELD_SIZE } from "../fields";
import { useCloseOnOutsidePress, type Spot } from "../floatingMenu";
import { AT_ITS_SIDE, usePlacedBeside, type MenuRoom } from "../shell/menuPlace";

const INPUT = `${FIELD_SIZE} w-20 ${FIELD_LOOK}`;

/**
 * A ready-made shape's numbers, beside it just after it's placed
 * (docs/geometry-spec.md, section 6): a field for each (a rectangle's width
 * and height), Enter to make the shape that size. A right triangle's three
 * sides work as a Pythagorean helper: type two and the third is worked out,
 * exactly ("√41") and as a decimal. Escape, × or pressing elsewhere closes it.
 */
export function DimensionChips({
  preset,
  name,
  spot,
  room,
  onApply,
  onClose,
}: {
  preset: Preset;
  /** The shape's name: "Quadrilateral ABCD". */
  name: string;
  /** Where the shape is on screen, and the room there is round the figure. */
  spot(): Spot | null;
  room(): MenuRoom | null;
  /** Makes the shape these sizes (a field left empty is undefined); returns why it can't, or null when done. */
  onApply(values: Record<string, number | undefined>): string | null;
  onClose(): void;
}) {
  const { menu, placed, style } = usePlacedBeside(spot, room, AT_ITS_SIDE);
  useCloseOnOutsidePress(menu, onClose);
  const baseId = useId();
  const errorId = useId();
  const statusId = useId();
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    Object.fromEntries(preset.fields.map((f) => [f.key, f.value ? String(f.value) : ""])),
  );
  const [error, setError] = useState("");
  const right = preset.id === "right";

  useEffect(() => {
    if (!placed) return;
    const input = menu.current?.querySelector<HTMLInputElement>("input");
    input?.focus();
    input?.select();
  }, [menu, placed]);

  /** The typed numbers, or the first problem with them. */
  const read = (): { values: Record<string, number | undefined> } | { error: string } => {
    const values: Record<string, number | undefined> = {};
    for (const f of preset.fields) {
      const text = typed[f.key]?.trim() ?? "";
      if (!text && right) {
        values[f.key] = undefined;
        continue;
      }
      const value = readField(f, text);
      if ("error" in value) return value;
      values[f.key] = value.value;
    }
    return { values };
  };
  const now = read();
  const helper = right && "values" in now ? pythagorean(now.values) : null;

  const apply = (e: FormEvent) => {
    e.preventDefault();
    if ("error" in now) {
      setError(now.error);
      return;
    }
    setError(onApply(now.values) ?? "");
  };

  return (
    <div
      ref={menu}
      role="dialog"
      aria-label={`Sizes of ${name}`}
      data-testid="dimension-chips"
      data-anim="pop"
      className={`${POPUP} fixed z-[40] flex w-max max-w-[min(26rem,calc(100vw-1rem))] flex-col gap-2 p-3`}
      style={style}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 flex min-w-0 flex-col leading-tight">
          <span className="font-bold">{preset.label.replace("…", "")}</span>
          <span className="truncate text-(length:--mc-text-sm) text-muted">{name}</span>
        </p>
        <CloseButton aria-label="Close sizes" onClick={onClose} />
      </div>
      <form onSubmit={apply} className="flex flex-wrap items-end gap-2">
        {preset.fields.map((f, i) => (
          <div key={f.key} className="flex flex-col gap-1">
            <label htmlFor={`${baseId}-${i}`} className="text-(length:--mc-text-sm) text-muted">
              {f.label}
              {f.kind === "angle" ? " (degrees)" : ""}
            </label>
            <input
              id={`${baseId}-${i}`}
              className={INPUT}
              inputMode="decimal"
              autoComplete="off"
              value={typed[f.key] ?? ""}
              placeholder={helper?.missing === f.key ? "?" : undefined}
              aria-describedby={[error ? errorId : "", right ? statusId : ""].filter(Boolean).join(" ") || undefined}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setTyped({ ...typed, [f.key]: e.target.value });
                setError("");
              }}
            />
          </div>
        ))}
        <Button type="submit" variant="primary">
          Make it
        </Button>
      </form>
      {right ? (
        <p
          id={statusId}
          aria-live="polite"
          className="m-0 text-(length:--mc-text-sm) font-medium"
          data-testid="pythagorean"
        >
          {helper ? helper.text : "Type two of the sides."}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          data-anim="collapse"
          className="m-0 text-(length:--mc-text-sm) font-medium text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
