import { useState } from "react";
import { announce } from "../../a11y/announcer";
import type { WorkspaceActions } from "../../doc/actions";
import { describeCalculator } from "../../doc/calculator";
import { CALCULATOR_KEY_GROUPS, calculateLine, pressKey, type CalculatorKey } from "../../doc/calculatorKeys";
import { shownSum } from "../../doc/calculatorLatex";
import type { Calculator } from "../../doc/types";
import { CALCULATOR_MAX_INPUT } from "../../math/calculate";
import { useSettings } from "../../settings/settings";
import { Button } from "../base/Button";
import { CALCULATOR_OFF, useCalculatorAllowed } from "../classRules";
import { bigKeyboardAvailable } from "../math/keyboardPolicy";
import { TextField } from "../fields";

/** A key's accessible name always starts with what is written on it (so "sin" is "sin, sine"). */
function keyName(key: CalculatorKey, calc: Calculator): string {
  if (key.action === "angle") return `${calc.angle === "degrees" ? "DEG" : "RAD"}, in ${calc.angle}, press to switch`;
  return /[a-z]/i.test(key.label) ? `${key.label}, ${key.name}` : key.name;
}

/**
 * The calculator's details (roadmap 2.15, Track F step F3): a field to type a sum into (Enter works it out), then
 * every key as a button, in groups, and the lines so far as text. Each key press is one undo step and is said aloud;
 * the same things can be said ("calculate 3 times 4") or typed in the command box. The keys are plain buttons, so a
 * switch scans them and dwell presses them.
 */
export function CalculatorDetails({
  calc,
  actions,
  registerFirstField,
}: {
  calc: Calculator;
  actions: WorkspaceActions;
  registerFirstField(el: HTMLElement | null): void;
}) {
  const [problem, setProblem] = useState("");
  // The keys are for switch, dwell and big-key users (item 38); everyone else types in the field on the board.
  const keysShown = useSettings(bigKeyboardAvailable);
  const allowed = useCalculatorAllowed();
  const apply = (result: ReturnType<typeof pressKey>, label: string) => {
    setProblem(result.ok ? "" : result.message);
    if (Object.keys(result.patch).length) actions.update(calc.id, result.patch, label);
    announce(result.message, result.ok ? "polite" : "assertive");
  };
  const press = (key: CalculatorKey) => apply(pressKey(calc, key), `Pressed ${key.name} on the calculator`);
  return (
    <div className="flex flex-col gap-3" data-testid="calculator-details">
      {/* Said, not shown: the lines below show it. */}
      <p className="sr-only" data-testid="calculator-summary">
        {describeCalculator(calc)}
      </p>
      {allowed ? null : (
        <p className="m-0 font-bold" data-testid="calculator-off">
          {CALCULATOR_OFF}
        </p>
      )}
      <TextField
        label="Sum to work out"
        readOnly={!allowed}
        value={calc.input}
        maxLength={CALCULATOR_MAX_INPUT}
        inputRef={registerFirstField}
        onCommit={(v) => {
          if (!allowed) return;
          // Enter or leaving the field saves what was typed; Enter in it also works the sum out.
          if (v !== calc.input) actions.update(calc.id, { input: v }, "Typed on the calculator");
        }}
        onEnter={(v) => allowed && apply(calculateLine({ ...calc, input: v }, v), "Calculated")}
      />
      <p className="m-0 font-semibold text-danger empty:hidden" role="status" data-testid="calculator-problem">
        {problem}
      </p>
      {keysShown ? (
        // Three keys across in every group, as on a number pad: two groups side by side where there is room.
        <div className="flex flex-wrap gap-3">
          {CALCULATOR_KEY_GROUPS.map((group) => (
            <div
              key={group.name}
              role="group"
              aria-label={group.name}
              className="grid grow basis-32 auto-rows-fr grid-cols-[repeat(3,minmax(max-content,1fr))] gap-(--mc-size-gap)"
            >
              {group.keys.map((key) => (
                <Button
                  key={key.id}
                  variant={key.action === "equals" ? "primary" : "default"}
                  className="px-1"
                  aria-label={keyName(key, calc)}
                  aria-disabled={!allowed || undefined}
                  onClick={() => allowed && press(key)}
                  data-testid={`calc-key-${key.id}`}
                >
                  {key.action === "angle" ? (calc.angle === "degrees" ? "DEG" : "RAD") : key.label}
                </Button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {calc.lines.length ? (
        <ol
          className="m-0 flex list-none flex-col divide-y divide-solid divide-line rounded-(--mc-radius) bg-surface p-0 px-3 *:border-x-0"
          aria-label="Lines so far"
          data-testid="calculator-lines"
        >
          {calc.lines.map((line, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
              <span className="min-w-0 wrap-anywhere text-muted">{shownSum(line.expr)}</span>
              <span className="ms-auto font-semibold"> = {line.result.replace("-", "−")}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
