import { describe, expect, it } from "vitest";
import { ALGEBRA_KEYS } from "./mathKeyboard";

const keys = ALGEBRA_KEYS.rows.flat();
const typed = keys.map((k) => (typeof k === "string" ? k : (k.latex ?? k.label ?? "")));
/** How wide a key is, in MathLive's units. */
const widthOf = (k: (typeof keys)[number]) =>
  typeof k === "string" ? (k === "[separator-5]" ? 0.5 : 1) : (k.width ?? 1);

describe("the on-screen keyboard's first page", () => {
  it("has the numbers, signs and shapes of school algebra, and the keys that move, delete and finish", () => {
    for (const d of "0123456789") expect(typed).toContain(`[${d}]`);
    for (const k of ["[+]", "[-]", "[*]", "[/]", "[=]", "[.]", "[(]", "[)]", "<", ">", "x", "y", "\\pi", ","])
      expect(typed).toContain(k);
    for (const shape of ["\\frac", "\\sqrt", "^2", "^{#0}", "\\left|"])
      expect(
        typed.some((t) => t.includes(shape)),
        shape,
      ).toBe(true);
    for (const k of ["[left]", "[right]", "[backspace]", "[action]", "[shift]"]) expect(typed).toContain(k);
    // Not the ones algebra has no use for: they are on the symbols page.
    for (const k of ["\\int", "\\forall", "\\imaginaryI"]) expect(typed.join(" ")).not.toContain(k);
  });

  it("is ten keys wide in every row, so its columns line up and it fits a phone", () => {
    for (const row of ALGEBRA_KEYS.rows) expect(row.reduce((n, k) => n + widthOf(k), 0)).toBe(10);
  });
});
