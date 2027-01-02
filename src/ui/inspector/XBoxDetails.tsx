import { Lightbulb, Minus, Plus } from "lucide-react";
import { useState } from "react";
import type { WorkspaceActions } from "../../doc/actions";
import { XBOX_MAX, type XBox, type XBoxEntries } from "../../doc/types";
import {
  BOX_LABELS,
  BOX_NAMES,
  quadraticLatex,
  quadraticSpoken,
  xboxChecks,
  xboxDone,
  xboxFactored,
  xboxHint,
} from "../../doc/xbox";
import { runTypedCommand } from "../../voice/voice";
import { Button } from "../base/Button";
import { TRAY } from "../base/styles";
import { useHintsAllowed } from "../classRules";
import { TextField } from "../fields";
import { LINE } from "../lines";
import { EquationView } from "../math/EquationView";

const MARKS = { right: "✓ Right", wrong: "✗ Not yet", empty: "? Empty" } as const;
/** What goes in each box, in a word or two beside its name. */
const KINDS = { top: "product", bottom: "sum", left: "number", right: "number" } as const;

/**
 * The X-box's details (roadmap 2.10, B3): the four boxes as number fields, each on one line with − and + and its
 * check in a word and a mark (never color alone), a Hint button that says the next step, and Write factored form. Each change is one undo
 * step. The same things can be said ("x box product 6") or typed in the command box.
 */
export function XBoxDetails({
  box,
  actions,
  registerFirstField,
}: {
  box: XBox;
  actions: WorkspaceActions;
  registerFirstField(el: HTMLElement | null): void;
}) {
  const [hint, setHint] = useState("");
  const hintsAllowed = useHintsAllowed();
  const checks = xboxChecks(box);
  const factored = xboxFactored(box);
  const commit = (name: keyof XBoxEntries, text: string) => {
    const trimmed = text.trim().replace("−", "-");
    const next: Record<string, number> = { ...box.entries };
    if (!trimmed) delete next[name];
    else {
      const n = Number(trimmed);
      if (!Number.isInteger(n) || Math.abs(n) > XBOX_MAX) return;
      next[name] = n;
    }
    actions.update(box.id, { entries: next as XBoxEntries }, `Set the ${name} box of the X-box`);
  };
  /** A box one more or one less: for a switch or dwell user, who can't type a number into the field. */
  const step = (name: keyof XBoxEntries, by: number) => {
    const next = (box.entries[name] ?? 0) + by;
    if (Math.abs(next) > XBOX_MAX) return;
    actions.update(box.id, { entries: { ...box.entries, [name]: next } }, `Set the ${name} box of the X-box`);
  };
  return (
    <div className="flex flex-col gap-3" data-testid="xbox-details">
      <p className="m-0">
        Factor{" "}
        <span data-testid="xbox-quadratic">
          <span aria-hidden="true">
            <EquationView latex={quadraticLatex(box)} fontSize={20} decorative className="align-baseline" />
          </span>
          <span className="sr-only">{quadraticSpoken(box)}</span>
        </span>
      </p>
      <div className="flex flex-col gap-2">
        {BOX_NAMES.map((name, i) => {
          const { state, note } = checks[name];
          // "Right" says it all; what is not right yet, or only a start, says why.
          const more = state !== "empty" && note !== "Right";
          return (
            <div key={name} className={`${LINE} gap-y-1!`} data-testid={`xbox-field-${name}`}>
              <span aria-hidden="true" className="w-16 shrink-0 leading-tight">
                <span className="block font-semibold capitalize">{name}</span>
                <span className="block text-(length:--mc-text-sm) text-muted">{KINDS[name]}</span>
              </span>
              <div
                role="group"
                aria-label={`Change the ${name} box`}
                className={`flex min-w-0 flex-1 items-center gap-(--mc-size-gap) ${TRAY}`}
              >
                <Button
                  variant="quiet"
                  iconOnly
                  icon={<Minus size={18} />}
                  aria-label={`−1 from the ${name} box`}
                  onClick={() => step(name, -1)}
                />
                <div className="min-w-10 flex-1">
                  <TextField
                    compact
                    label={BOX_LABELS[name]}
                    value={box.entries[name] === undefined ? "" : String(box.entries[name])}
                    onCommit={(v) => commit(name, v)}
                    inputRef={i === 0 ? registerFirstField : undefined}
                  />
                </div>
                <Button
                  variant="quiet"
                  iconOnly
                  icon={<Plus size={18} />}
                  aria-label={`+1 to the ${name} box`}
                  onClick={() => step(name, 1)}
                />
              </div>
              <p
                className={`m-0 text-(length:--mc-text-sm) leading-snug ${more ? "contents" : "w-17 shrink-0"}`}
                data-testid={`xbox-note-${name}`}
                data-state={state}
              >
                <strong
                  className={`w-17 shrink-0 font-semibold ${state === "right" ? "text-ok" : state === "wrong" ? "text-danger" : "text-muted"}`}
                >
                  {MARKS[state]}
                </strong>
                {more ? (
                  <span className="basis-full text-(length:--mc-text-sm) leading-snug text-muted">
                    {note.replace(/^Not yet\. /, "")}
                  </span>
                ) : null}
              </p>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-(--mc-size-gap)">
        {hintsAllowed ? (
          <Button icon={<Lightbulb size={18} />} onClick={() => setHint(xboxHint(box))}>
            Hint
          </Button>
        ) : null}
        <Button
          onClick={() => {
            runTypedCommand("write the factored form");
          }}
          disabled={!factored}
        >
          Write factored form
        </Button>
        <Button
          variant="quiet"
          onClick={() => actions.update(box.id, { entries: {} }, "Cleared the X-box")}
          disabled={!Object.keys(box.entries).length}
        >
          Clear the boxes
        </Button>
      </div>
      <p className="m-0 empty:hidden" role="status" data-testid="xbox-hint">
        {hint}
        {xboxDone(box) && factored ? ` Factored form: ${factored.replace(/\^2/g, "²")}.` : ""}
      </p>
    </div>
  );
}
