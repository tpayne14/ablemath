/**
 * Writes the sheet a braille transcriber marks (docs/braille/test-sheet.*: HTML, Markdown and a PDF to print or
 * send). The braille is the app's own: src/braille/nemeth.ts with the rule files in public/sre-mathmaps for math, and
 * src/braille/wordsBraille.ts with liblouis for words, built as the app is (vite.config.ts) and run in Chromium,
 * because the Speech Rule Engine's layout rules do not all run in a test's imitation DOM. Commit first: the sheet
 * names the commit.
 *
 *     node scripts/braille-sheet.mjs            (PW_CHROMIUM=/path/to/chromium if Playwright has none of its own)
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { chromium } from "@playwright/test";
import { format } from "prettier";
import { build, preview } from "vite";

const L = String.raw;

/** What the formula is, in print, and the LaTeX AbleMath keeps for it. Made-up examples. */
const ROWS = [
  ["3/4 (a simple fraction)", L`\frac{3}{4}`],
  ["(x + 1)/(x − 2), a fraction with sums", L`\frac{x+1}{x-2}`],
  ["(1/2)/3, a fraction inside a fraction", L`\frac{\frac{1}{2}}{3}`],
  ["2 3/5, a mixed number", L`2\frac{3}{5}`],
  ["x² + 1", L`x^2+1`],
  ["x⁻², a negative exponent", L`x^{-2}`],
  ["x₁ (x sub 1)", L`x_1`],
  ["x₁², a subscript and an exponent on one letter", L`x_1^2`],
  ["2 to the power x + 1", L`2^{x+1}`],
  ["√4", L`\sqrt{4}`],
  ["√(x² + 9)", L`\sqrt{x^2+9}`],
  ["∛8, a cube root", L`\sqrt[3]{8}`],
  ["√(3/4), the root of a fraction", L`\sqrt{\frac{3}{4}}`],
  ["−2 < x ≤ 5", L`-2<x\le5`],
  ["y ≥ 2x − 1", L`y\ge2x-1`],
  ["x ≠ 0", L`x\ne0`],
  ["x = 3 ± √2", L`x=3\pm\sqrt{2}`],
  ["6 × 4 ÷ 2 = 12", L`6\times4\div2=12`],
  ["−3.5 + 0.25, negatives and decimals", L`-3.5+0.25`],
  ["0.333… with a bar over the last 3", L`0.\overline{3}`],
  ["f(x) = 2x + 3", L`f(x)=2x+3`],
  ["|x − 4| ≤ 7, absolute value", L`\left|x-4\right|\le7`],
  ["2(a + b) − [c − 1], parentheses and brackets", L`2\left(a+b\right)-\left[c-1\right]`],
  ["A = πr²", L`A=\pi r^2`],
  ["α + β = θ, Greek letters", L`\alpha+\beta=\theta`],
  ["∠ABC = 90°", L`\angle ABC=90^\circ`],
  ["△ABC ≅ △DEF", L`\triangle ABC\cong\triangle DEF`],
  ["segment AB ∥ segment CD", L`\overline{AB}\parallel\overline{CD}`],
  ["ray AB ⊥ line CD", L`\overrightarrow{AB}\perp\overleftrightarrow{CD}`],
  ["(−∞, 4], an interval with infinity", L`\left(-\infty,4\right]`],
  ["sin²θ + cos²θ = 1", L`\sin^2\theta+\cos^2\theta=1`],
  ["log₂ 8 = 3", L`\log_2 8=3`],
  ["x = (−b ± √(b² − 4ac)) / 2a, a long expression", L`x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}`],
  ["a system of two equations: 2x + y = 5 and x − y = 1", L`\begin{cases}2x+y=5\\x-y=1\end{cases}`],
];

/** Words, as a text box holds them, written in both grades of UEB. Made-up examples. */
const WORDS = [
  "The cat sat on the mat.",
  "Sam has 12 apples and 3 pears.",
  "Can you find the slope of this line?",
  "We will meet on Friday, March 5, at 2:30.",
  "Add $4.50 to $10; then take 25% off.",
  "Rosa said, “I know the answer!”",
  "Your brother and your friend went to the children’s library.",
  "STOP and check: is every step right?",
  "Word problem 1: A bus holds 48 people. How many buses are needed for 130 people?",
  String.raw`Solve \(2x+3=7\) and check your answer.`,
];

const UNSURE = [
  "∥ (parallel) and ⊥ (perpendicular) are written with no spaces around them, and in △ABC ≅ △DEF there is no space before the second triangle. Should there be spaces?",
  "The angle sign: AbleMath puts a space after it in ∠ABC alone, but not in m∠ABC. Which is right?",
  "A bar, ray or line over two letters (segment AB, ray AB, line CD), and a repeating decimal: are these right?",
  "An arc over two letters: AbleMath says it can’t write it. What should the cells be?",
  "A number with a comma for thousands (1,000): AbleMath reads the comma as one between list items, with a space.",
  "Words inside math (“x and y”, “if x”) lose the spaces around them.",
  "Long arrows are written as short ones (⟶ as →, ⟹ as ⇒). Is that right?",
  "The set names ℝ, ℤ, ℕ, ℚ and the empty set ∅: are these the cells you would use?",
  "Double and triple primes (f″, f‴): are these right?",
  "A system of equations: is this layout acceptable, or must it be laid out on separate lines?",
  "AbleMath says it can’t write the product sign ∏, “not” (¬) or a star (⋆). What should the cells be?",
  "Words: are the Nemeth opening and terminator indicators around math in a sentence (W10) placed and spaced correctly?",
  "Words: bold, italic and underlined text are not marked in the braille. Is that acceptable?",
];

const dots = (cells) =>
  [...cells]
    .map((c) => {
      const bits = c.codePointAt(0) - 0x2800;
      return c === " " || bits === 0 ? "space" : [1, 2, 3, 4, 5, 6, 7, 8].filter((d) => bits & (1 << (d - 1))).join("");
    })
    .join(", ");

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The braille for each row, from the built app code in a real browser. */
async function braille(latexes, texts, pdf) {
  mkdirSync("docs/braille", { recursive: true });
  // A page of its own, inside the project so that it is built with the app's settings, and removed afterwards.
  const source = mkdtempSync(join(process.cwd(), ".braille-sheet-"));
  const out = mkdtempSync(join(tmpdir(), "braille-sheet-"));
  let server;
  let browser;
  try {
    const page = relative(process.cwd(), join(source, "index.html"));
    writeFileSync(page, '<!doctype html><meta charset="utf-8"><script type="module" src="./entry.ts"></script>');
    writeFileSync(
      join(source, "entry.ts"),
      [
        'import { createText } from "../src/doc/factories";',
        'import { printLines } from "../src/braille/words";',
        'import { toNemeth } from "../src/braille/nemeth";',
        'import { toWordsBraille } from "../src/braille/wordsBraille";',
        "const words = (text, grade) =>",
        "  toWordsBraille(printLines(createText({ text, position: { x: 0, y: 0 } })), grade);",
        "Object.assign(window, { toNemeth, words });",
        "",
      ].join("\n"),
    );
    const config = { logLevel: "error", build: { outDir: out, emptyOutDir: true, rollupOptions: { input: page } } };
    await build(config);
    server = await preview({ ...config, preview: { port: 4399 } });
    browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
    const tab = await browser.newPage();
    await tab.goto(new URL(page, server.resolvedUrls.local[0]).href);
    await tab.waitForFunction(() => "toNemeth" in window);
    const results = await tab.evaluate(
      async ({ latexes, texts }) => {
        const math = [];
        for (const latex of latexes) math.push(await window.toNemeth(latex));
        const words = [];
        for (const text of texts) {
          words.push({
            uncontracted: await window.words(text, "uncontracted"),
            contracted: await window.words(text, "contracted"),
          });
        }
        return { math, words };
      },
      { latexes, texts },
    );
    if (pdf) {
      // The sheet itself, as printed: its page size and margins are in its own styles.
      const paper = await browser.newPage();
      await paper.setContent(pdf.html(results));
      await paper.pdf({ path: pdf.path, preferCSSPageSize: true });
    }
    return results;
  } finally {
    await browser?.close();
    await server?.close();
    rmSync(source, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
}

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date());
const title = "AbleMath braille test sheet";
const intro = [
  "AbleMath is an accessible math workspace for students. It writes a formula in Nemeth braille with the Speech Rule Engine, and words in Unified English Braille (UEB), contracted and uncontracted, with liblouis. Both are open-source programs. No braille transcriber has checked what comes out yet.",
  "Please mark each row Y or N. Where it is wrong, write the correct braille (cells or dot numbers) and any notes. There are questions at the end. Send it back to support@ablemath.app. Thank you!",
  "Every example is made up. In the dot numbers, each group is one cell, and “space” is a blank cell.",
];
const stamp = `${date}. AbleMath ${version}, commit ${commit}.`;

/** The whole sheet as HTML, from the braille the app wrote. */
function page(results) {
  const rows = ROWS.map(([print, latex], i) => {
    const result = results.math[i];
    if (!result.ok) throw new Error(`No braille for ${latex}: ${result.error}`);
    return { n: i + 1, print, latex, cells: result.cells };
  });
  const words = WORDS.map((text, i) => {
    const { uncontracted, contracted } = results.words[i];
    for (const r of [uncontracted, contracted]) if (!r.ok) throw new Error(`No braille for ${text}: ${r.error}`);
    const print = text.replace(/\\\((.*?)\\\)/g, "$1");
    return { n: `W${i + 1}`, print, uncontracted: uncontracted.cells, contracted: contracted.cells };
  });
  return { rows, words, html: sheet(rows, words) };
}

const written = (cells) =>
  `<div class="cells">${cells.replaceAll("⠀", "⠀<wbr>")}</div><div class="dots">${dots(cells)}</div>`;

function sheet(rows, words) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
@page { size: letter landscape; margin: 0.4in; }
body { font: 13pt/1.25 Verdana, Arial, sans-serif; color: #000; background: #fff; margin: 0 auto; max-width: 10.2in; padding: 0.1in; }
h1 { font-size: 22pt; margin: 0 0 6pt; } h2 { font-size: 18pt; margin: 14pt 0 6pt; } section { break-inside: avoid; }
p { margin: 0 0 6pt; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { border: 1.5pt solid #000; padding: 3pt 5pt; vertical-align: top; text-align: left; overflow-wrap: break-word; }
thead { display: table-header-group; }
tr, li { break-inside: avoid; }
.n { width: 5%; } .f { width: 25%; } .b { width: 44%; } .y { width: 9%; } .c { width: 17%; } .u { width: 29%; }
.words .n { width: 5%; } .words .f { width: 16%; } .words .y { width: 8%; } .words .c { width: 13%; }
.words .cells { font-size: 16pt; } .words .dots { font-size: 9pt; }
.latex { font: 10pt/1.3 "DejaVu Sans Mono", Consolas, monospace; margin-top: 4pt; overflow-wrap: anywhere; }
.cells { font: 23pt/1.2 "DejaVu Sans", "Segoe UI Symbol", "Apple Braille", sans-serif; overflow-wrap: anywhere; }
.dots { font-size: 11pt; margin-top: 4pt; }
li { margin-bottom: 8pt; }
</style>
</head>
<body>
<h1>${title}</h1>
<p><strong>${escape(stamp)}</strong></p>
${intro.map((p) => `<p>${escape(p)}</p>`).join("\n")}
<h2>Math (Nemeth)</h2>
<table>
<thead><tr><th class="n">No.</th><th class="f">Formula in print</th><th class="b">AbleMath’s Nemeth</th><th class="y">Correct? (Y/N)</th><th class="c">Correct Nemeth / notes</th></tr></thead>
<tbody>
${rows
  .map(
    (r) =>
      `<tr><td>${r.n}</td><td><div>${escape(r.print)}</div><div class="latex">${escape(r.latex)}</div></td><td><div class="cells">${r.cells.replaceAll("⠀", "⠀<wbr>")}</div><div class="dots">${dots(r.cells)}</div></td><td></td><td></td></tr>`,
  )
  .join("\n")}
</tbody>
</table>
<h2>Words (Unified English Braille)</h2>
<table class="words">
<thead><tr><th class="n">No.</th><th class="f">Print</th><th class="u">Uncontracted (grade 1)</th><th class="u">Contracted (grade 2)</th><th class="y">Correct? (Y/N)</th><th class="c">Correct braille / notes</th></tr></thead>
<tbody>
${words
  .map(
    (w) =>
      `<tr><td>${w.n}</td><td>${escape(w.print)}</td><td>${written(w.uncontracted)}</td><td>${written(w.contracted)}</td><td></td><td></td></tr>`,
  )
  .join("\n")}
</tbody>
</table>
<section>
<h2>Questions we are unsure about</h2>
<ol>
${UNSURE.map((u) => `<li>${escape(u)}</li>`).join("\n")}
</ol>
</section>
</body>
</html>
`;
}

const { rows, words, html } = page(
  await braille(
    ROWS.map(([, latex]) => latex),
    WORDS,
    { path: "docs/braille/test-sheet.pdf", html: (results) => page(results).html },
  ),
);

const cell = (text) => text.replace(/\|/g, "\\|");
const md = [
  `# ${title}`,
  `**${stamp}**`,
  ...intro,
  "## Math (Nemeth)",
  "| No. | Formula in print | LaTeX | AbleMath’s Nemeth | Dot numbers | Correct? (Y/N) | Correct Nemeth / notes |",
].join("\n\n");
const table = [
  "| --- | --- | --- | --- | --- | --- | --- |",
  ...rows.map((r) => `| ${r.n} | ${cell(r.print)} | \`${cell(r.latex)}\` | ${r.cells} | ${dots(r.cells)} |  |  |`),
  "",
  "## Words (Unified English Braille)",
  "",
  "| No. | Print | Uncontracted (grade 1) | Dot numbers | Contracted (grade 2) | Dot numbers | Correct? (Y/N) | Correct braille / notes |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...words.map(
    (w) =>
      `| ${w.n} | ${cell(w.print)} | ${w.uncontracted} | ${dots(w.uncontracted)} | ${w.contracted} | ${dots(w.contracted)} |  |  |`,
  ),
  "",
  "## Questions we are unsure about",
  "",
  ...UNSURE.map((u, i) => `${i + 1}. ${u}`),
].join("\n");

writeFileSync("docs/braille/test-sheet.html", await format(html, { parser: "html", printWidth: 120 }));
writeFileSync("docs/braille/test-sheet.md", await format(`${md}\n${table}\n`, { parser: "markdown" }));
