import { beforeAll, describe, expect, it } from "vitest";
import { MATH_KEYS } from "../ui/math/bigKeyboard";
import { serveBrailleRules } from "../test/sreMaps";
import { toNemeth } from "./nemeth";

// jsdom's XPath is not a browser's: some of the engine's layout rules don't run here (what ends an exponent, a
// numbered subscript, the factorial sign). Expect nothing of those here: they are checked in e2e/braille.spec.ts.

const L = String.raw;

async function cells(latex: string): Promise<string> {
  const result = await toNemeth(latex);
  return result.ok ? result.cells : result.error;
}

/** The digits as Nemeth writes them: in the lower part of the cell. */
const DIGITS = ["⠴", "⠂", "⠆", "⠒", "⠲", "⠢", "⠖", "⠶", "⠦", "⠔"];

beforeAll(() => serveBrailleRules());

describe("digits, infinity and roots are never taken for one another", () => {
  it.each(DIGITS.map((cell, digit) => [digit, cell]))(
    "%i alone, in a root, raised and after a letter",
    async (d, c) => {
      expect(await cells(`${d}`)).toBe(`⠼${c}`);
      expect(await cells(`\\sqrt{${d}}`)).toBe(`⠜${c}⠻`);
      expect(await cells(`√${d}`)).toBe(`⠜${c}⠻`);
      expect(await cells(`x^${d}`)).toBe(`⠭⠘${c}`);
      expect(await cells(`x${d}`)).toBe(`⠭⠐${c}`);
    },
  );

  it.each([
    ["4", "⠼⠲"],
    ["44", "⠼⠲⠲"],
    [L`\sqrt{4}`, "⠜⠲⠻"],
    [L`\sqrt{44}`, "⠜⠲⠲⠻"],
    [L`\sqrt{\left(4\right)}`, "⠜⠷⠲⠾⠻"],
    ["x^4", "⠭⠘⠲"],
    [L`\infty`, "⠠⠿"],
    ["∞", "⠠⠿"],
    [L`\infin`, "⠠⠿"],
    [L`4\infty`, "⠼⠲⠠⠿"],
    [L`\sqrt{\infty}`, "⠜⠠⠿⠻"],
    [L`-\infty`, "⠤⠠⠿"],
    [L`x<\infty`, "⠭⠀⠐⠅⠀⠠⠿"],
  ])("%s", async (latex, expected) => expect(await cells(latex)).toBe(expected));
});

describe("signs that came out missing or wrong", () => {
  it.each([
    // The converter writes a named entity, which the engine's XML parser could not read.
    [L`a\ne b`, "⠁⠀⠌⠨⠅⠀⠃"],
    [L`a\neq b`, "⠁⠀⠌⠨⠅⠀⠃"],
    [L`x\ y`, "⠭⠽"],
    [L`x\not=1`, "⠭⠀⠌⠨⠅⠀⠼⠂"],
    [L`x\not<1`, "⠭⠀⠌⠐⠅⠀⠼⠂"],
    [L`x\not\in A`, "⠭⠀⠌⠈⠑⠀⠠⠁"],
    // A root sign typed as a character was left out.
    ["√4", "⠜⠲⠻"],
    ["√x", "⠜⠭⠻"],
    ["√(x+1)", "⠜⠭⠬⠂⠻"],
    ["√12.5", "⠜⠂⠆⠨⠢⠻"],
    [L`\sqrt{√16}`, "⠜⠨⠜⠂⠖⠨⠻⠻"],
    ["√π", "⠜⠨⠏⠻"],
    [L`\surd x`, "⠜⠭⠻"],
    ["∛8", "⠣⠒⠜⠦⠻"],
    ["∜x", "⠣⠲⠜⠭⠻"],
    // A times sign was written where print has none.
    ["|x|", "⠳⠭⠳"],
    [L`\vert x\vert`, "⠳⠭⠳"],
    [L`\angle ABC`, "⠫⠪⠀⠠⠁⠠⠃⠠⠉"],
    ["90°", "⠼⠔⠴⠘⠨⠡"],
    [L`50\%`, "⠼⠢⠴⠈⠴"],
    // Primes.
    [L`f'(x)`, "⠋⠄⠷⠭⠾"],
    [L`f''(x)`, "⠋⠄⠄⠷⠭⠾"],
    [L`f'''(x)`, "⠋⠄⠄⠄⠷⠭⠾"],
    // MathLive's short names.
    [L`\R`, "⠈⠰⠠⠗"],
    [L`\Z`, "⠈⠰⠠⠵"],
    [L`\N`, "⠈⠰⠠⠝"],
    [L`\Q`, "⠈⠰⠠⠟"],
    [L`\imaginaryI`, "⠊"],
    [L`\exponentialE`, "⠑"],
    [L`\differentialD x`, "⠙⠭"],
    [L`\dots`, "⠄⠄⠄"],
    [L`\implies`, "⠫⠒⠒⠕⠕"],
    [L`\iff`, "⠫⠪⠪⠒⠒⠕⠕"],
    [L`\longrightarrow`, "⠫⠕"],
    // Marks over letters.
    [L`\overline{AB}`, "⠐⠠⠁⠠⠃⠣⠱⠻"],
    [L`\overrightarrow{AB}`, "⠐⠠⠁⠠⠃⠣⠫⠕⠻"],
    [L`\overleftrightarrow{AB}`, "⠐⠠⠁⠠⠃⠣⠫⠪⠒⠒⠕⠻"],
    [L`\vec{v}`, "⠐⠧⠣⠫⠕⠻"],
    [L`0.\overline{3}`, "⠼⠴⠨⠒⠱"],
  ])("%s", async (latex, expected) => expect(await cells(latex)).toBe(expected));
});

describe("a sign there is no braille for is never left out or passed through", () => {
  it.each([L`\prod x`, L`\neg p`, L`a\star b`, L`\overarc{AB}`, L`\hbar`])("%s", async (latex) => {
    expect(await toNemeth(latex)).toEqual({ ok: false, error: "Can't write that in braille yet" });
  });
});

describe("the math keyboard's keys", () => {
  it.each([...MATH_KEYS.values()].filter((k) => "insert" in k.action))("$name", async (key) => {
    const latex = (key.action as { insert: string }).insert.replace("#@", "x").replaceAll("#?", "2");
    const result = await toNemeth(latex);
    expect(result).toMatchObject({ ok: true });
  });
});
