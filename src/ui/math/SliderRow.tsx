import { SlidersHorizontal } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../base";
import { FIELD } from "../base/styles";
import { NumberField } from "../fields";
import type { GraphParameter } from "../../doc/types";
import { formatNumber, parseTypedNumber } from "../../math/format";

/**
 * One slider: the letter, the track and a typed value (a value past the end widens the track). With `onRange` (Details) a
 * button at its end opens how far it goes and by what step.
 */
export function SliderRow({
  param,
  onChange,
  onType,
  onRange,
}: {
  param: GraphParameter;
  onChange(value: number): void;
  onType(value: number): void;
  onRange?(range: { min?: number; max?: number; step?: number }): void;
}) {
  const [ranging, setRanging] = useState(false);
  const rangeId = useId();
  const shown = formatNumber(param.value);
  const [draft, setDraft] = useState<string | null>(null);
  const finish = (text: string) => {
    setDraft(null);
    const value = parseTypedNumber(text);
    if (value !== null && value !== param.value) onType(value);
  };
  const row = (
    <div
      className={`grid items-center gap-2 ${onRange ? "grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_auto]" : "grid-cols-[1.25rem_minmax(0,1fr)_3.5rem]"}`}
    >
      <i aria-hidden="true" className="font-serif text-[1.25em] leading-none">
        {param.name}
      </i>
      <input
        type="range"
        aria-label={`${param.name}`}
        aria-valuetext={`${param.name} equals ${shown}`}
        min={param.min}
        max={param.max}
        step={param.step}
        value={param.value}
        data-parameter={param.name}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mc-range"
      />
      <input
        type="text"
        inputMode="decimal"
        spellCheck={false}
        autoComplete="off"
        aria-label={`${param.name} value`}
        data-parameter-value={param.name}
        value={draft ?? shown}
        onFocus={(e) => {
          setDraft(shown);
          e.currentTarget.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => finish(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            finish(e.currentTarget.value);
          }
        }}
        className={`min-h-(--mc-size-target) w-full min-w-0 px-1 text-center tabular-nums ${FIELD}`}
      />
      {onRange ? (
        <Button
          variant="quiet"
          iconOnly
          icon={<SlidersHorizontal size={18} />}
          aria-label={`Range of ${param.name}`}
          tooltip={`How far ${param.name} goes, and by what step`}
          aria-expanded={ranging}
          aria-controls={ranging ? rangeId : undefined}
          onClick={() => setRanging(!ranging)}
        />
      ) : null}
    </div>
  );
  if (!onRange) return row;
  return (
    <div className="flex flex-col gap-1.5">
      {row}
      {ranging ? (
        <div id={rangeId} data-anim="collapse" className="grid grid-cols-3 gap-2 pb-1">
          <NumberField label="Lowest" value={param.min} onCommit={(min) => onRange({ min })} />
          <NumberField label="Highest" value={param.max} onCommit={(max) => onRange({ max })} />
          <NumberField label="Step" value={param.step} min={0} step={0.1} onCommit={(step) => onRange({ step })} />
        </div>
      ) : null}
    </div>
  );
}
