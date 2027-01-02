import { Eye, EyeOff } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { MAX_HAND_MARKS, type LabelOverride } from "../../doc/types";
import { Button, CloseButton, ToggleButton } from "../base";
import { POPUP, TRAY } from "../base/styles";
import { useCloseOnOutsidePress, type Spot } from "../floatingMenu";
import { AT_ITS_SIDE, usePlacedBeside, type MenuRoom } from "../shell/menuPlace";
import { LINE, LINE_BUTTON, LINE_INPUT, LINE_LABEL } from "../lines";

/**
 * A measurement's own options (docs/geometry-spec.md, sections 4.3 and 5), in a small panel beside the figure, so the
 * shape is seen changing: type a side's length or an angle and the shape changes to make it so; write text like "x" or
 * "2x+1" in its place; choose how many arcs the angle (or tick marks the side) has; or, at the top, hide it (a puzzle:
 * "side AB, hidden"). One line for each. Escape, × or pressing elsewhere closes it.
 */
export function LabelEditor({
  title,
  which,
  value,
  override,
  spot,
  room,
  onSolve,
  onHide,
  onShow,
  onWrite,
  handMark,
  onHandMark,
  onClose,
}: {
  /** "Side AB of Triangle ABC", "Angle B of Triangle ABC". */
  title: string;
  which: "side" | "angle";
  /** Its value now, as it reads ("5", "53.13"). */
  value: string;
  override: LabelOverride | undefined;
  /** Where the shape is on screen, and the room there is round the figure. */
  spot(): Spot | null;
  room(): MenuRoom | null;
  /** Makes it this; returns why it can't, or null when it's done. Missing: it can't be typed (where lines cross). */
  onSolve?(typed: string, keepCenter: boolean): string | null;
  onHide(): void;
  onShow(): void;
  onWrite(text: string): void;
  /** The arcs (or tick marks) chosen for it by hand; undefined: automatic. */
  handMark: number | undefined;
  /** Chooses how many (0: none), or null: automatic. */
  onHandMark(count: number | null): void;
  onClose(): void;
}) {
  const { menu, placed, style } = usePlacedBeside(spot, room, AT_ITS_SIDE);
  const [text, setText] = useState(override && "text" in override ? override.text : "");
  // Text written in its place, emptied: the value shows again, as with Show (the owner's request, 2 December 2026).
  const emptied = !text.trim() && override !== undefined && "text" in override;
  const close = () => (emptied ? onShow() : onClose());
  useCloseOnOutsidePress(menu, close);
  const valueId = useId();
  const textId = useId();
  const centerId = useId();
  const errorId = useId();
  const [typed, setTyped] = useState(value);
  const [keepCenter, setKeepCenter] = useState(false);
  const [error, setError] = useState("");
  const side = which === "side";

  // Opens with the value selected, ready to type over.
  useEffect(() => {
    if (!placed) return;
    const input = menu.current?.querySelector<HTMLInputElement>("input");
    input?.focus();
    input?.select();
  }, [menu, placed]);

  const solve = (e: FormEvent) => {
    e.preventDefault();
    if (!onSolve) return;
    const problem = onSolve(typed, keepCenter);
    setError(problem ?? "");
  };
  const write = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) onWrite(text.trim());
    else if (emptied) onShow();
    else setError("Type what to write instead, like x.");
  };

  const noun = side ? "length" : "angle";
  // "Side AB of Triangle ABC": what it is, and under it, whose.
  const [what, whose] = title.split(/ (?=of )/, 2) as [string, string?];
  return (
    <div
      ref={menu}
      role="dialog"
      aria-label={`${title} options`}
      data-testid="label-editor"
      data-anim="pop"
      className={`${POPUP} fixed z-[40] flex w-[min(18rem,calc(100vw-1rem))] flex-col gap-2 p-3`}
      style={style}
    >
      <div className="flex items-center gap-1">
        <p className="m-0 flex min-w-0 flex-1 flex-col leading-tight">
          <span className="font-bold">{what}</span>
          {whose ? <span className="truncate text-(length:--mc-text-sm) text-muted">{whose}</span> : null}
        </p>
        <Button
          variant="quiet"
          iconOnly
          icon={override ? <Eye size={20} /> : <EyeOff size={20} />}
          aria-label={`${override ? "Show" : "Hide"} the ${noun}`}
          onClick={override ? onShow : onHide}
        />
        <CloseButton aria-label="Close options" onClick={close} />
      </div>
      {onSolve ? (
        <>
          <form onSubmit={solve} className={LINE}>
            <label htmlFor={valueId} className={LINE_LABEL}>
              {side ? (
                "Length"
              ) : (
                <>
                  Angle<span className="sr-only">, in degrees</span>
                </>
              )}
            </label>
            <input
              id={valueId}
              className={LINE_INPUT}
              inputMode="decimal"
              autoComplete="off"
              value={typed}
              aria-describedby={error ? errorId : undefined}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                setError("");
              }}
            />
            <Button type="submit" variant="primary" className={LINE_BUTTON}>
              Set<span className="sr-only"> {noun}</span>
            </Button>
          </form>
          {side ? (
            <label
              htmlFor={centerId}
              className="flex min-h-(--mc-size-target) cursor-pointer items-center gap-2.5 text-(length:--mc-text-sm)"
            >
              <input
                id={centerId}
                type="checkbox"
                className="size-5"
                checked={keepCenter}
                onChange={(e) => setKeepCenter(e.target.checked)}
              />
              Keep its middle still
            </label>
          ) : null}
        </>
      ) : (
        <p className="m-0 flex min-h-(--mc-size-target) items-center gap-2">
          <span className={LINE_LABEL}>{side ? "Length" : "Angle"}</span> <strong>{value}</strong>
        </p>
      )}
      <form onSubmit={write} className={LINE}>
        <label htmlFor={textId} className={LINE_LABEL}>
          Write instead
        </label>
        <input
          id={textId}
          className={LINE_INPUT}
          autoComplete="off"
          placeholder="x"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError("");
          }}
        />
        <Button type="submit" className={LINE_BUTTON}>
          Write<span className="sr-only"> it</span>
        </Button>
      </form>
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
      <div role="group" aria-label={side ? "Tick marks" : "Arcs"} className={`flex flex-wrap gap-0.5 ${TRAY}`}>
        {[null, 0, ...Array.from({ length: MAX_HAND_MARKS }, (_, i) => i + 1)].map((count) => {
          const same = {
            variant: "quiet" as const,
            pressed: handMark === (count ?? undefined),
            onPressedChange: () => onHandMark(count),
            className: "flex-1 px-0! [&_svg]:size-7!",
          };
          return count ? (
            <ToggleButton
              key={count}
              {...same}
              iconOnly
              icon={<MarkIcon which={which} count={count} />}
              aria-label={`${count} ${side ? "tick mark" : "arc"}${count === 1 ? "" : "s"}`}
            />
          ) : (
            <ToggleButton
              key={String(count)}
              {...same}
              title={
                count === 0
                  ? undefined
                  : side
                    ? "Tick marks only if it's as long as another side (with equal marks on)"
                    : "An arc while the angles are shown, a square at 90 degrees"
              }
            >
              {count === 0 ? "None" : "Auto"}
            </ToggleButton>
          );
        })}
      </div>
    </div>
  );
}

/** A side with its tick marks across it, or an angle with its arcs, as the figure draws them. */
function MarkIcon({ which, count }: { which: "side" | "angle"; count: number }) {
  return (
    <svg
      viewBox="0 0 28 24"
      width={28}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden="true"
    >
      {which === "side" ? (
        <>
          <path d="M2 12h24" />
          {Array.from({ length: count }, (_, i) => (
            <path key={i} d={`M${14 + (i - (count - 1) / 2) * 4} 7v10`} />
          ))}
        </>
      ) : (
        <>
          <path d="M25 20H3L19 3" strokeLinejoin="round" />
          {Array.from({ length: count }, (_, i) => {
            const r = (count === 1 ? 11 : 8) + i * 4;
            // From the lower side round to the upper one (46.7 degrees).
            return (
              <path
                key={i}
                strokeWidth={1.75}
                d={`M${3 + r} 20A${r} ${r} 0 0 0 ${(3 + r * 0.685).toFixed(2)} ${(20 - r * 0.728).toFixed(2)}`}
              />
            );
          })}
        </>
      )}
    </svg>
  );
}
