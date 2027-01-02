import type { MathfieldElement } from "mathlive";
import { CircleAlert, Equal } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import { calculatorLine, calculatorSize, previewOf, stepHistory } from "../doc/calculator";
import { calculatorTextToLatex, latexToCalculatorText } from "../doc/calculatorLatex";
import type { Calculator } from "../doc/types";
import { CALCULATOR_MAX_INPUT } from "../math/calculate";
import { plainLetters } from "../math/mathlive-setup";
import { Button } from "./base";
import { INLINE_FIELD, NOTICE, NOTICE_DANGER } from "./base/styles";
import { focusField } from "./focusField";
import { EditorBar, UnderBar, useStayOnBoard } from "./math/EditorBar";
import { MathInsertKeys } from "./math/InsertKeys";
import { bigKeyboardChosen } from "./math/keyboardPolicy";
import { onVirtualReturn } from "./math/virtualReturn";
import { useKeepAboveKeyboard } from "./useKeepAboveKeyboard";

/** A press this soon after the field opens is the second click of a double-click, not clicking away. */
const DOUBLE_CLICK_MS = 500;

/** About how tall the bar under the calculator is, with the gap above it, in pixels. */
const BAR_ROOM = 64;
/** The narrowest the line gets while it is typed in, however small the calculator is drawn (the board zoomed out). */
const MIN_LINE = 240;

/**
 * Typing into the calculator on the board (the owner's item 52): a math field laid over the calculator's line, like the
 * field an equation is edited in, with the answer at the line's end as it is typed. Enter works the sum out and the
 * field stays open for the next one; Escape, or clicking away, keeps what was typed and closes. Under the calculator is
 * the bar every math editor has: what is hard to type, Work it out (Enter, for someone who only points) and Done. The
 * calculator's line is saved as plain text (`calculatorLatex.ts`), the same text its keys and voice write.
 */
export function CalculatorEditor(props: {
  calc: Calculator;
  /** Where the calculator's top-left corner is on screen, and the canvas zoom. */
  at: { x: number; y: number };
  zoom: number;
  /** The board, so the view can move to keep the input line above the keyboard. */
  canvas?: RefObject<CanvasController | null>;
  /** Enter: works the text out. `ok` false leaves the text in the field, with `message` said. */
  onCalculate(text: string): { ok: boolean; message: string };
  /** Done typing: the text is kept. `byKeyboard`: focus should go back to the board. */
  onDone(text: string, byKeyboard: boolean): void;
}) {
  const { calc, at, zoom } = props;
  const field = useRef<MathfieldElement | null>(null);
  const finished = useRef(false);
  const finishRef = useRef<(byKeyboard: boolean) => void>(() => {});
  const calculateRef = useRef<() => void>(() => {});
  const [openedAt] = useState(() => performance.now());
  const [preview, setPreview] = useState(() => previewOf(calc, calc.input));
  const [problem, setProblem] = useState("");
  const handlers = useRef(props);
  useEffect(() => {
    handlers.current = props;
  });

  const u = calc.unit;
  const size = calculatorSize(u);
  const line = calculatorLine(u);
  const holder = useRef<HTMLDivElement>(null);
  const top = line.y * zoom;
  const { pos } = useKeepAboveKeyboard({
    canvas: props.canvas,
    holder,
    position: calc.position,
    at,
    objectId: calc.id,
    below: top,
    // The bar under the calculator stays above the keyboard with it.
    spare: BAR_ROOM,
  });
  const left = pos.x + line.x * zoom;
  const shift = useStayOnBoard(holder, left);

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.value = calculatorTextToLatex(calc.input);
    plainLetters(el);
    el.mathVirtualKeyboardPolicy = bigKeyboardChosen() ? "manual" : "auto";
    const text = () => latexToCalculatorText(el.value).slice(0, CALCULATOR_MAX_INPUT);
    let lastText = text();
    // The sum that could not be worked out: its problem stays until the text changes from it.
    let failedText: string | null = null;
    const finish = (byKeyboard: boolean) => {
      if (finished.current) return;
      finished.current = true;
      handlers.current.onDone(text(), byKeyboard);
    };
    let shown: number | null = null;
    const calculateNow = () => {
      shown = null;
      const typed = text();
      const r = handlers.current.onCalculate(typed);
      failedText = r.ok ? null : typed;
      setProblem(r.ok ? "" : r.message);
      if (r.ok) {
        el.value = "";
        lastText = "";
        setPreview("");
      }
      return r.ok;
    };
    const onInput = () => {
      // MathLive also sends an input event for keys that change nothing (Enter): the problem stays then.
      const now = text();
      if (now === lastText || now === failedText) return;
      // Typing over an earlier sum makes it the one being typed.
      shown = null;
      lastText = now;
      setProblem("");
      setPreview(previewOf(handlers.current.calc, now));
    };
    // Up and down go through earlier sums (T45): the one showing (null: the field being typed in) and what was
    // typed there before going back, which down brings back.
    let draft = "";
    const show = (latex: string) => {
      el.value = latex;
      lastText = text();
      failedText = null;
      setProblem("");
      setPreview(previewOf(handlers.current.calc, lastText));
      el.executeCommand("moveToMathfieldEnd");
    };
    const stepThrough = (direction: "up" | "down") => {
      const lines = handlers.current.calc.lines;
      const next = stepHistory(lines.length, shown, direction);
      if (next === shown) return;
      if (shown === null) draft = el.value;
      shown = next;
      show(next === null ? draft : calculatorTextToLatex(lines[next]!.expr));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        // Inside a fraction or a power the arrows still move between its parts: only when the caret could not
        // move, and the field did not change, is it the history's turn.
        const position = el.position;
        const value = el.value;
        const direction = e.key === "ArrowUp" ? "up" : "down";
        requestAnimationFrame(() => {
          if (el.position === position && el.value === value) stepThrough(direction);
        });
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        // A frame later, once the field has taken in every key typed before this one.
        requestAnimationFrame(calculateNow);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => finish(true));
      }
    };
    const onFocusOut = () => {
      requestAnimationFrame(() => {
        const now = document.activeElement;
        if (now !== el && !holder.current?.contains(now) && !now?.closest("[data-big-keyboard], .ML__keyboard"))
          finish(false);
      });
    };
    const stopReturn = onVirtualReturn(el, () => {
      calculateNow();
      finish(true);
    });
    el.addEventListener("input", onInput);
    el.addEventListener("keydown", onKeyDown, true);
    el.addEventListener("focusout", onFocusOut);
    finishRef.current = finish;
    calculateRef.current = calculateNow;
    const stopFocusing = focusField(el, () => finished.current);
    return () => {
      stopFocusing();
      stopReturn();
      el.removeEventListener("input", onInput);
      el.removeEventListener("keydown", onKeyDown, true);
      el.removeEventListener("focusout", onFocusOut);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one editor per edit
  }, []);

  return (
    <>
      {/* Covers the board while typing: pressing it is clicking away, except the second press of a double-click. */}
      <div
        aria-hidden="true"
        data-testid="inline-math-shield"
        className="absolute inset-0 z-[5] touch-none"
        onPointerDown={(e) => {
          e.preventDefault();
          const doubleClick =
            performance.now() - openedAt < DOUBLE_CLICK_MS && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 16;
          if (!doubleClick) finishRef.current(true);
        }}
        onMouseDown={(e) => e.preventDefault()}
      />
      {/* Escape is caught here for the bar's buttons; the div itself isn't a control. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={holder}
        className="fixed z-(--mc-z-drawer) flex flex-col gap-1.5"
        onKeyDown={(e) => {
          if (e.key === "Escape" && e.target !== field.current) {
            e.preventDefault();
            finishRef.current(true);
          }
        }}
        style={{
          left,
          top: pos.y + top,
          width: Math.max(MIN_LINE, line.width * zoom),
          translate: shift ? `${shift}px` : undefined,
        }}
      >
        <div
          className={`${INLINE_FIELD} flex items-center gap-2`}
          style={{ minHeight: line.height * zoom, fontSize: Math.max(16, u * 0.62 * zoom) }}
          data-problem={problem ? "" : undefined}
        >
          <math-field
            ref={field}
            aria-label="Sum to work out. Enter to calculate, Escape to finish."
            data-testid="calculator-math"
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-fg outline-none"
          />
          <span role="status" className="shrink-0 font-bold whitespace-nowrap">
            {problem || !preview ? null : <span data-testid="calculator-preview">{preview}</span>}
          </span>
          <span aria-hidden="true" className="shrink-0 pe-1 text-(length:--mc-text-sm) font-semibold text-muted">
            {calc.angle === "degrees" ? "DEG" : "RAD"}
          </span>
        </div>
        {problem ? (
          <p
            data-testid="calculator-preview"
            data-anim="drop"
            className={`m-0 w-max py-2! ps-2.5! pe-3.5! ${NOTICE} ${NOTICE_DANGER}`}
          >
            <CircleAlert size={18} aria-hidden="true" className="shrink-0" />
            {problem}
          </p>
        ) : null}
      </div>
      <UnderBar
        under={() => {
          const box = props.canvas?.current?.screenBounds(calc.id);
          const typed = holder.current?.getBoundingClientRect();
          if (!box && !typed) return null;
          const whole = { left: pos.x, top: pos.y, bottom: pos.y + size.height * zoom };
          return {
            left: box?.left ?? whole.left,
            top: box?.top ?? whole.top,
            bottom: Math.max(box ? box.top + box.height : whole.bottom, typed?.bottom ?? 0),
          };
        }}
      >
        <EditorBar
          label="Calculator"
          data-floating-bar=""
          onDone={() => finishRef.current(true)}
          more={
            <Button variant="quiet" icon={<Equal size={18} />} onClick={() => calculateRef.current()}>
              Work it out
            </Button>
          }
        >
          <MathInsertKeys target={() => field.current} />
        </EditorBar>
      </UnderBar>
    </>
  );
}
