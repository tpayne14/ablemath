import type { VirtualKeyboardKeycap, VirtualKeyboardLayout } from "mathlive";

type Key = Partial<VirtualKeyboardKeycap> | string;
const GAP = "[separator-5]";

/** A key with a second sign on it: what Shift types, shown small in its corner. */
const sign = (label: string, latex: string, shift: { label: string; latex: string }): Key => ({
  label,
  latex,
  class: "hide-shift",
  shift,
});
/** A key that puts in a shape to fill ("#@": what is selected or was just typed, "#?": a blank). */
const shape = (latex: string, shift: string): Key => ({ latex, shift, class: "hide-shift" });

const rows: Key[][] = [
  [
    { latex: "x", shift: "n", variants: ["n", "z", "t", "r", "m", "k", "h", "x^2", "x_1"] },
    { latex: "y", shift: "a", variants: ["a", "b", "c", "d", "p", "q", "y_1"] },
    GAP,
    "[7]",
    "[8]",
    "[9]",
    "[/]",
    GAP,
    // Smaller than the other shapes: two boxes and a line have to fit a key that is low on a tablet.
    { latex: "\\frac{#@}{#?}", shift: "\\frac{1}{#?}", class: "small hide-shift" },
    shape("#@^2}", "#@_{#?}"),
    shape("#@^{#0}}", "#@^{-1}}"),
  ],
  [
    sign("<", "<", { label: "≤", latex: "\\le" }),
    sign(">", ">", { label: "≥", latex: "\\ge" }),
    GAP,
    "[4]",
    "[5]",
    "[6]",
    "[*]",
    GAP,
    shape("\\sqrt{#0}", "\\sqrt[3]{#0}"),
    shape("\\left|#0\\right|", "\\ne"),
    { latex: "\\pi", shift: "\\theta", variants: ["\\theta", "\\sin", "\\cos", "\\tan", "\\exponentialE"] },
  ],
  ["[(]", "[)]", GAP, "[1]", "[2]", "[3]", "[-]", GAP, { label: ",", latex: "," }, { label: "[backspace]", width: 2 }],
  [
    { label: "[shift]", width: 2 },
    GAP,
    "[0]",
    "[.]",
    "[=]",
    "[+]",
    GAP,
    "[left]",
    "[right]",
    { label: "[action]", width: 1 },
  ],
];

/**
 * The first page of MathLive's on-screen keyboard as school algebra needs it: the letters, signs and numbers stay where
 * MathLive has them, and a fraction, absolute value and the comma of a point take the places of the integral, i, e and
 * "for all" (which are still on its ∞≠∈ page). Our own big-key keyboard (bigKeyboard.ts) is another one.
 */
export const ALGEBRA_KEYS: Partial<VirtualKeyboardLayout> & { rows: Key[][] } = {
  label: "123",
  tooltip: "keyboard.tooltip.numeric",
  rows,
};

/** Sets the on-screen keyboard's pages. */
export function setUpMathKeyboard(): void {
  const keyboard = typeof window === "undefined" ? undefined : window.mathVirtualKeyboard;
  if (keyboard) keyboard.layouts = [ALGEBRA_KEYS as VirtualKeyboardLayout, "symbols", "alphabetic", "greek"];
}
