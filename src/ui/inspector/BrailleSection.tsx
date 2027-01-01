import { Copy } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { announce } from "../../a11y/announcer";
import type { Braille } from "../../braille/nemeth";
import type { PrintLine } from "../../braille/words";
import type { WordsBraille } from "../../braille/wordsBraille";
import { useSettings } from "../../settings/settings";
import { Button } from "../base/Button";
import { ChoiceField } from "./ChoiceField";

const count = (cells: string) => [...cells].filter((c) => c !== " " && c !== "\n" && c !== "⠀").length;

/** The cells, a line of braille for each line of print, wrapping at blank cells. */
function Cells({ cells }: { cells: string }) {
  return (
    <p lang="en" className="m-0 text-xl wrap-anywhere whitespace-pre-wrap" data-testid="braille-cells">
      {cells.split("⠀").map((part, i) => (
        <Fragment key={i}>
          {i ? (
            <>
              ⠀<wbr />
            </>
          ) : null}
          {part}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * A button that shows the braille, a Copy button, and a plain note that no braille transcriber has checked it. What
 * writes it loads only when this is first opened. The cells are Unicode braille, so a screen reader sends them to a
 * braille display as they are.
 */
function Shown<T extends Braille | WordsBraille>({
  source,
  write,
  describe,
  children,
}: {
  /** What is being written: a change writes it again. */
  source: string;
  write: () => Promise<T>;
  /** The line under the cells: which braille, and how much. */
  describe: (result: T & { ok: true }) => string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ source: string; result: T } | null>(null);
  const result = done?.source === source ? done.result : null;
  const noteId = useId();
  const writer = useRef(write);
  useEffect(() => {
    writer.current = write;
  });
  useEffect(() => {
    if (!open) return;
    let current = true;
    void writer.current().then((r) => {
      if (current) setDone({ source, result: r });
    });
    return () => {
      current = false;
    };
  }, [open, source]);
  const copy = () => {
    if (result?.ok) {
      void navigator.clipboard?.writeText(result.cells);
      announce("Copied the braille", "polite");
    }
  };
  return (
    <div className="flex flex-col gap-2" data-testid="braille-section">
      <div className="flex flex-wrap gap-2">
        <Button aria-expanded={open} onClick={() => setOpen(!open)} data-braille-toggle="">
          {open ? "Hide braille" : "Show braille"}
        </Button>
        {open && result?.ok ? (
          <Button icon={<Copy size={20} />} onClick={copy} data-braille-copy="">
            Copy the braille
          </Button>
        ) : null}
      </div>
      {children}
      {open ? (
        <div role="status" className="flex flex-col gap-1">
          {result === null ? (
            <p className="text-sm text-muted">Writing it in braille…</p>
          ) : result.ok ? (
            <>
              <Cells cells={result.cells} />
              <p className="m-0 text-sm text-muted">{describe(result as T & { ok: true })}</p>
            </>
          ) : (
            <p className="m-0 text-sm" data-testid="braille-error">
              {result.error}
            </p>
          )}
          <p id={noteId} className="m-0 text-sm text-muted">
            Not yet checked by a braille transcriber. Check it before you rely on it.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Nemeth braille for a formula (roadmap 2.17, Track H step H2). */
export function BrailleSection({ latex }: { latex: string }) {
  return (
    <Shown<Braille>
      source={latex}
      write={() => import("../../braille/nemeth").then(({ toNemeth }) => toNemeth(latex))}
      describe={(r) => `Nemeth braille, ${count(r.cells)} cells.`}
    />
  );
}

const GRADES = [
  { value: "contracted", label: "Contracted" },
  { value: "uncontracted", label: "Uncontracted" },
] as const;

/** The grade of braille for words, remembered in Settings: chosen here or there. */
export function BrailleGrade() {
  const grade = useSettings((s) => s.brailleWords);
  const update = useSettings((s) => s.update);
  return (
    <ChoiceField
      label="Braille for words"
      value={grade}
      options={GRADES}
      onChange={(brailleWords) => update({ brailleWords })}
    />
  );
}

/** UEB braille for the words on an object (roadmap 2.17), with any math among them in Nemeth. */
export function WordsBrailleSection({ print }: { print: readonly PrintLine[] }) {
  const grade = useSettings((s) => s.brailleWords);
  return (
    <Shown<WordsBraille>
      source={JSON.stringify([grade, print])}
      write={() => import("../../braille/wordsBraille").then(({ toWordsBraille }) => toWordsBraille(print, grade))}
      describe={(r) =>
        `UEB braille, ${grade}, ${count(r.cells)} cells.${r.math ? " The math in it is in Nemeth, between ⠸⠩ and ⠸⠱." : ""}`
      }
    >
      <BrailleGrade />
    </Shown>
  );
}
