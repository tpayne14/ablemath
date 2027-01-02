import { Ban } from "lucide-react";
import { CALCULATOR_OFF, useCalculatorAllowed } from "../../ui/classRules";

/** Over a calculator the teacher turned off: said in words, on a plate that covers what was on its lines. */
export function CalculatorOffNote({ width, height, unit }: { width: number; height: number; unit: number }) {
  if (useCalculatorAllowed()) return null;
  return (
    <foreignObject x={0} y={0} width={width} height={height} data-part="calculator-off">
      <div
        className="mc-calculator-off flex h-full w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[12px] border border-solid p-3 text-center font-semibold text-balance wrap-anywhere"
        style={{ fontSize: Math.max(14, unit * 0.5) }}
      >
        <Ban aria-hidden="true" className="shrink-0 opacity-70" size={Math.max(18, unit * 0.8)} />
        {CALCULATOR_OFF}
      </div>
    </foreignObject>
  );
}
