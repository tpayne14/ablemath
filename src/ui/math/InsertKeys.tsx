import type { MathfieldElement } from "mathlive";
import { Keyboard } from "lucide-react";
import { useSettings } from "../../settings/settings";
import { Button } from "../base";
import { showMathKeyboard } from "./keyboardPolicy";

/** The keys for what is hard to type: the island under a formula being placed and the bar of solving show these. */
const INSERTS = [
  { name: "Fraction", shown: "a⁄b", latex: "\\frac{#@}{#?}" },
  { name: "Power", shown: "x²", latex: "#@^{#?}" },
  { name: "Square root", shown: "√", latex: "\\sqrt{#0}" },
  { name: "Pi", shown: "π", latex: "\\pi" },
  // Cases, for a graph's piecewise function: y = then this, an expression and where it holds on each row.
  {
    name: "Piecewise",
    shown: "{",
    latex: "\\begin{cases}\\placeholder{}&\\placeholder{}\\\\\\placeholder{}&\\placeholder{}\\end{cases}",
    graphOnly: true,
  },
] as const satisfies readonly { name: string; shown: string; latex: string; graphOnly?: boolean }[];

/**
 * The math key buttons: Fraction, Power, Square root, Pi (and Piecewise for a graph) and the math keyboard. Each
 * puts its math into the math field `target()` gives, and gives the focus back to it. Pressing one never takes
 * the focus from the field.
 */
export function MathInsertKeys({ target, graph = false }: { target(): MathfieldElement | null; graph?: boolean }) {
  const dwell = useSettings((s) => s.dwell);
  const keyboard = {
    variant: "quiet",
    icon: <Keyboard size={20} />,
    "aria-label": "Math keyboard",
    "data-math-keyboard": "",
    onMouseDown: (e: { preventDefault(): void }) => e.preventDefault(),
    onClick: () => {
      showMathKeyboard(true);
      target()?.focus();
    },
  } as const;
  return (
    <>
      {INSERTS.filter((item) => graph || !("graphOnly" in item)).map((item) => (
        <Button
          key={item.name}
          variant="quiet"
          // The visible symbol is in the name too (WCAG 2.5.3), so someone who says what they see is understood.
          aria-label={
            item.shown.length > 1 && /[a-z]/i.test(item.shown) ? `${item.shown} ${item.name.toLowerCase()}` : item.name
          }
          tooltip={item.name}
          className="px-1.5 font-sans text-[1.0625rem]"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const field = target();
            field?.executeCommand(["insert", item.latex]);
            field?.focus();
          }}
        >
          <span aria-hidden="true">{item.shown}</span>
        </Button>
      ))}
      {dwell ? (
        // Its name too: more to rest the pointer on, and no second Keyboard button beside the box.
        <Button {...keyboard}>Keyboard</Button>
      ) : (
        <Button {...keyboard} iconOnly />
      )}
    </>
  );
}
