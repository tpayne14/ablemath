import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { serveLiblouis } from "../test/liblouisFiles";
import { toUebLine, type Grade } from "./ueb";

beforeAll(() => serveLiblouis());

const braille = async (text: string, grade: Grade): Promise<string> => {
  const result = await toUebLine(text, grade);
  return result.ok ? result.cells.replaceAll("⠀", " ") : `can't: ${result.signs}`;
};

/**
 * liblouis's contracted-braille examples are written in ASCII braille, through its display table text_nabcc.dis
 * (the file is among ours): this writes the cells that way, so the expected lines can be copied exactly.
 */
const ascii = new Map<number, string>();
for (const line of readFileSync("public/liblouis/tables/text_nabcc.dis", "utf8").split("\n")) {
  const match = /^display\s+(\S+)\s+([0-8]+)/.exec(line);
  if (!match) continue;
  const raw = match[1]!;
  const char = raw.startsWith("\\x")
    ? String.fromCodePoint(parseInt(raw.slice(2), 16))
    : raw === "\\s"
      ? " "
      : raw === "\\\\"
        ? "\\"
        : raw;
  const dots = match[2] === "0" ? 0 : [...match[2]!].reduce((bits, d) => bits | (1 << (Number(d) - 1)), 0);
  if (!ascii.has(dots)) ascii.set(dots, char);
}
const asAscii = (cells: string) =>
  [...cells].map((c) => (c === " " ? " " : (ascii.get(c.codePointAt(0)! - 0x2800) ?? "?"))).join("");

describe("contracted UEB (grade 2), as liblouis's tests/braille-specs/en-ueb.yaml has it", () => {
  // Each pair is copied from that file (liblouis 3.40.0): capitals, numbers, punctuation and contractions.
  it.each([
    ["The two CEOs met in our CEO's office.", ",! two ,,ceo,'s met 9 |r ,,ceo's (fice4"],
    ["Piano Sonata No.16 in C major is K.545.", ",piano ,sonata ,no4#af 9 ;,c major is ,k4#ede4"],
    ["There are 3 beds in this 4-bed ward.", ',"! >e #c b$s 9 ? #d-b$ w>d4'],
    ["The room is 12 ft. × 16 ft.", ',! room is #ab ft4 "8 #af ft4'],
    ["You should receive your letter tomorrow afternoon.", ",y %d rcv yr lr tm afn4"],
    ["But, would the people rather do the can-can for us?", ",b1 wd ! p r d ! c-c = u8"],
  ])("%s", async (print, expected) => {
    expect(asAscii(await braille(print, "contracted")).toLowerCase()).toBe(expected.toLowerCase());
  });
});

describe("uncontracted UEB (grade 1)", () => {
  // Letter for letter, with each sign's cells as liblouis's en-ueb-symbols_harness.yaml (grade 1) gives them:
  // capital ⠠, numeric indicator ⠼ then a–j for 1–9 and 0 ("11" is ⠼⠁⠁), comma ⠂, full stop ⠲, ? ⠦, $ ⠈⠎, % ⠨⠴.
  it.each([
    ["The cat has 12 toys.", "⠠⠞⠓⠑ ⠉⠁⠞ ⠓⠁⠎ ⠼⠁⠃ ⠞⠕⠽⠎⠲"],
    ["Can Sam add $45, and 50%?", "⠠⠉⠁⠝ ⠠⠎⠁⠍ ⠁⠙⠙ ⠈⠎⠼⠙⠑⠂ ⠁⠝⠙ ⠼⠑⠚⠨⠴⠦"],
    ["1st 2nd 3rd 4th", "⠼⠁⠎⠞ ⠼⠃⠝⠙ ⠼⠉⠗⠙ ⠼⠙⠞⠓"],
  ])("%s", async (print, expected) => expect(await braille(print, "uncontracted")).toBe(expected));

  it("writes out what grade 2 contracts", async () => {
    expect(await braille("and the", "uncontracted")).toBe("⠁⠝⠙ ⠞⠓⠑");
    expect(await braille("and the", "contracted")).toBe("⠯ ⠮");
  });
});

describe("what can't be written", () => {
  it("names a sign with no cells instead of leaving it out", async () => {
    expect(await toUebLine("good 🙂 work", "contracted")).toEqual({ ok: false, signs: "🙂" });
  });

  it("writes a long line whole", async () => {
    const line = "9% ".repeat(400).trim();
    expect((await braille(line, "uncontracted")).split(" ")).toHaveLength(400);
  });
});
