/**
 * Gets a formula ready for the Speech Rule Engine. MathLive's LaTeX-to-MathML converter gets some things wrong, and
 * each of them showed up as missing or wrong braille, so they are put right here, before the engine sees them.
 */
import { convertLatexToMathMl } from "mathlive";

/** Commands the converter drops or cannot write, and the same thing written a way it can. */
const SAME: Readonly<Record<string, string>> = {
  // MathLive's own short names (typing "RR" in a math box gives \R): the converter writes nothing for them.
  R: "\\mathbb{R}",
  Z: "\\mathbb{Z}",
  N: "\\mathbb{N}",
  Q: "\\mathbb{Q}",
  C: "\\mathbb{C}",
  infin: "\\infty",
  // "…", "if and only if" and the long arrows: Nemeth writes them as the ordinary ones.
  dots: "\\ldots",
  iff: "\\Leftrightarrow",
  implies: "\\Rightarrow",
  Longrightarrow: "\\Rightarrow",
  Longleftrightarrow: "\\Leftrightarrow",
  longrightarrow: "\\rightarrow",
  longleftarrow: "\\leftarrow",
  // The converter writes the double-struck letters for these, which the engine writes without their letter.
  imaginaryI: "i",
  imaginaryJ: "j",
  exponentialE: "e",
  differentialD: "d",
};

/** `\not` and what follows it, as the single sign. */
const NEGATED: readonly (readonly [RegExp, string])[] = [
  [/\\not\s*=/g, "\\ne "],
  [/\\not\s*</g, "\\nless "],
  [/\\not\s*>/g, "\\ngtr "],
  [/\\not\s*\\in(?![a-zA-Z])/g, "\\notin "],
];

/** Marks over something: the converter loses what is under them (or writes "undefined"), but not with `\overset`. */
const OVER: Readonly<Record<string, string>> = {
  overline: "¯",
  overrightarrow: "\\rightarrow",
  vec: "\\rightarrow",
  overleftarrow: "\\leftarrow",
  overleftrightarrow: "\\leftrightarrow",
  overarc: "\\frown",
};

const ROOTS: Readonly<Record<string, string>> = { "√": "", "\\surd": "", "∛": "[3]", "∜": "[4]" };

/** Where the group opened at `from` ends (the index of its closing mark), or -1. */
function closing(text: string, from: number, open: string, close: string): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i;
  }
  return -1;
}

/**
 * A root sign typed as a character (√4, ∛x) has no braille of its own in the engine, so it was silently left out and
 * "√4" came out as a lone 4. It is written as a root, over the group, number or letter that follows it.
 */
function roots(latex: string): string {
  const sign = /√|∛|∜|\\surd(?![a-zA-Z])/;
  const found = sign.exec(latex);
  if (!found) return latex;
  const before = latex.slice(0, found.index);
  // Roots inside the rest first, so "√√16" is a root of a root.
  const rest = roots(latex.slice(found.index + found[0].length)).replace(/^\s+/, "");
  let under = "";
  let length = 0;
  const group = rest[0] === "{" ? closing(rest, 0, "{", "}") : -1;
  const paren = rest[0] === "(" ? closing(rest, 0, "(", ")") : -1;
  if (group > 0) [under, length] = [rest.slice(1, group), group + 1];
  else if (paren > 0) [under, length] = [rest.slice(1, paren), paren + 1];
  else {
    const next = /^(\d*\.?\d+|\\sqrt(?:\[[^\]]*\])?\{.*\}|\\[a-zA-Z]+|[a-zA-Zπ])/.exec(rest);
    if (next) [under, length] = [next[0], next[0].length];
  }
  return `${before}\\sqrt${ROOTS[found[0]]}{${under || "?"}}${rest.slice(length)}`;
}

function prepareLatex(latex: string): string {
  let out = latex.replace(/\\placeholder(\[[^\]]*\])?\{[^}]*\}/g, "?");
  for (const [pattern, sign] of NEGATED) out = out.replace(pattern, sign);
  out = out.replace(/\\([a-zA-Z]+)/g, (all, name: string) => (Object.hasOwn(SAME, name) ? SAME[name]! : all));
  out = out.replace(
    /\\(overline|overrightarrow|vec|overleftarrow|overleftrightarrow|overarc)(?![a-zA-Z])\s*(?=\{)|\\(vec)\s+([a-zA-Z])/g,
    (_all, name: string | undefined, short: string | undefined, letter: string | undefined) =>
      name ? `\\overset{${OVER[name]}}` : `\\overset{${OVER[short!]}}{${letter}}`,
  );
  return roots(out);
}

/** The named entities the converter writes: an XML parser knows none of them, so "≠" could not be written at all. */
const ENTITIES: Readonly<Record<string, string>> = {
  ne: "≠",
  nbsp: " ",
  infin: "∞",
  times: "×",
  divide: "÷",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  omicron: "ο",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
};

/** The MathML of a formula, as the engine should get it. */
export function mathmlForBraille(latex: string): string {
  return (
    convertLatexToMathMl(prepareLatex(latex))
      .replace(/&([a-zA-Z]+);/g, (all, name: string) => ENTITIES[name] ?? all)
      // Multiplication that isn't written in print isn't written in Nemeth. The engine wrote a times sign for it in
      // places ("|x|" came out as "| × x × |", "∠ABC" as "∠ × ABC").
      .replace(/<mo>(&#8290;|&#x2062;|\u2062)<\/mo>/g, "")
      // A prime on a function's name (f′) came with a stray "apply function" mark, and the prime was lost.
      .replace(/(<msup><mi>[^<]*<\/mi>)<mo>(&#x2061;|&#8289;|\u2061)<\/mo>/g, "$1")
      // Primes that belong together came in pieces (or as one raised piece): one single, double or triple prime.
      .replace(/(?:<mi>′+<\/mi>)+/g, (run) => {
        const primes = run.split("′").length - 1;
        return `<mi>${["′", "″", "‴"][primes - 1] ?? run.replace(/<\/?mi>/g, "")}</mi>`;
      })
  );
}
