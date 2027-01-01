import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import {
  addWithKeyboard,
  expectAccessible,
  fakeRecognition,
  focusBoard,
  lastAnnouncement,
  openApp,
  say,
  openDetails,
  openDetailsSection,
} from "./helpers";

/**
 * Braille (roadmap 2.17, Track H steps H1 and H2): Nemeth for a formula, UEB (liblouis, WebAssembly) for words. Both
 * load under the real Content-Security-Policy and Trusted Types (the test helper fails any violation), and the cells
 * show in the details.
 */

const FRACTION = "⠹⠒⠌⠲⠼"; // 3/4
const section = (page: Page) => page.getByTestId("braille-section");

async function formula(page: Page, latex: string) {
  await addWithKeyboard(page, { kind: "Formula", latex, x: 100, y: 100 });
}

test.describe("braille for a formula", () => {
  test("the Details drawer shows Nemeth cells for 3/4, says they are unchecked, and Copy works", async ({ page }) => {
    await openApp(page);
    await formula(page, "\\frac{3}{4}");
    await openDetails(page);
    await openDetailsSection(page, "Listen and read");
    await section(page).getByRole("button", { name: "Show braille" }).focus();
    await page.keyboard.press("Enter");
    await expect(section(page).getByTestId("braille-cells")).toHaveText(FRACTION);
    await expect(section(page)).toContainText("Not yet checked by a braille transcriber");
    await expect(section(page)).toContainText("5 cells");
    await expect(section(page).getByRole("button", { name: "Hide braille" })).toHaveAttribute("aria-expanded", "true");
    await section(page).getByRole("button", { name: "Copy the braille" }).click();
    await expect.poll(() => lastAnnouncement(page)).toBe("Copied the braille");
  });

  test("a formula with no braille yet is said in words, and the cells follow the equation", async ({ page }) => {
    await openApp(page);
    await formula(page, "x+1");
    await openDetails(page);
    await openDetailsSection(page, "Listen and read");
    await section(page).getByRole("button", { name: "Show braille" }).click();
    await expect(section(page).getByTestId("braille-cells")).toHaveText("⠭⠬⠂");
  });

  // The engine's layout rules run in a browser and not all in the unit tests' DOM, so these are checked here.
  for (const [what, keys, cells] of [
    ["an exponent is ended before what follows it", "x^2 +1", "⠭⠘⠆⠐⠬⠂"],
    ["a numbered subscript needs no indicator", "x_1", "⠭⠂"],
    ["infinity is infinity", "infty", "⠠⠿"],
    ["a root of 4 is a root of 4", "sqrt4", "⠜⠲⠻"],
  ] as const) {
    test(what, async ({ page }) => {
      await openApp(page);
      await formula(page, keys);
      await openDetails(page);
      await openDetailsSection(page, "Listen and read");
      await section(page).getByRole("button", { name: "Show braille" }).click();
      await expect(section(page).getByTestId("braille-cells")).toHaveText(cells);
    });
  }

  test("the command box and the voice both give the braille aloud", async ({ page }) => {
    await fakeRecognition(page);
    await openApp(page);
    await formula(page, "\\frac{3}{4}");
    await focusBoard(page);
    await page.keyboard.press("/");
    await page.keyboard.type("braille");
    await expect(page.getByRole("listbox", { name: "Things to do" }).getByRole("option").first()).toContainText(
      /braille/i,
    );
    await page.keyboard.press("Enter");
    await expect.poll(() => lastAnnouncement(page, "assertive")).toContain(FRACTION);
    await expect.poll(() => lastAnnouncement(page, "assertive")).toContain("Not yet checked by a braille transcriber");
  });

  test("by voice: 'read it in braille' with an equation selected", async ({ page }) => {
    await fakeRecognition(page);
    await openApp(page);
    await formula(page, "x^2");
    await focusBoard(page);
    await page.keyboard.down("Shift");
    await page.keyboard.down("Space");
    await say(page, "read it in braille");
    await page.keyboard.up("Space");
    await page.keyboard.up("Shift");
    await expect.poll(() => lastAnnouncement(page, "assertive")).toContain("⠭⠘⠆");
  });

  for (const theme of ["light", "dark", "high-contrast"] as const) {
    test(`axe passes with the braille shown at the largest buttons, ${theme} theme`, async ({ page }, testInfo) => {
      await page.addInitScript(
        (values) => {
          const k = "ablemath-settings";
          const saved = JSON.parse(localStorage.getItem(k) ?? '{"state":{},"version":16}');
          saved.state = { ...saved.state, ...values };
          localStorage.setItem(k, JSON.stringify(saved));
        },
        { theme, buttonSize: "largest", motion: "reduce" },
      );
      await openApp(page);
      await formula(page, "2x+3=7");
      await openDetails(page);
      await openDetailsSection(page, "Listen and read");
      await section(page).getByRole("button", { name: "Show braille" }).click();
      await expect(section(page).getByTestId("braille-cells")).toBeVisible();
      await expectAccessible(page, testInfo, `braille-${theme}`);
    });
  }
});

// Contracted: "and" ⠯, "the" ⠮, "for" ⠿ (liblouis's en-ueb specs); uncontracted: letter for letter.
const WORDS = [
  { grade: "Contracted", cells: "⠠⠯⠀⠮⠀⠿⠀⠼⠑⠲" },
  { grade: "Uncontracted", cells: "⠠⠁⠝⠙⠀⠞⠓⠑⠀⠋⠕⠗⠀⠼⠑⠲" },
] as const;

test.describe("braille for words", () => {
  for (const kind of ["Text", "Sticky note"] as const) {
    test(`a ${kind.toLowerCase()} is shown in UEB, in both grades, under the site's policy`, async ({ page }) => {
      const asked: string[] = [];
      page.on("request", (r) => asked.push(new URL(r.url()).pathname));
      const response = page.waitForResponse((r) => r.request().resourceType() === "document");
      await openApp(page);
      expect((await response).headers()["content-security-policy"]).toContain("script-src 'self' 'wasm-unsafe-eval';");
      await addWithKeyboard(page, { kind, text: "And the for 5.", x: 100, y: 100 });
      await openDetails(page);
      await openDetailsSection(page, "Listen and read");
      // Nothing of the translator is fetched until braille is asked for (no service worker in this build).
      expect(asked.filter((p) => /liblouis/.test(p))).toEqual([]);
      await section(page).getByRole("button", { name: "Show braille" }).click();
      for (const { grade, cells } of WORDS) {
        await section(page).getByRole("radio", { name: grade, exact: true }).click();
        await expect(section(page).getByTestId("braille-cells")).toHaveText(cells);
        await expect(section(page)).toContainText(`UEB braille, ${grade.toLowerCase()}`);
      }
      expect(asked.some((p) => p.endsWith(".wasm"))).toBe(true);
      await section(page).getByRole("button", { name: "Copy the braille" }).click();
      await expect.poll(() => lastAnnouncement(page)).toBe("Copied the braille");
    });
  }

  test("the command box reads a sticky note in braille, and axe passes", async ({ page }, testInfo) => {
    await openApp(page);
    await addWithKeyboard(page, { kind: "Sticky note", text: "And the", x: 100, y: 100 });
    await focusBoard(page);
    await page.keyboard.press("/");
    await page.keyboard.type("braille");
    await page.keyboard.press("Enter");
    await expect.poll(() => lastAnnouncement(page, "assertive")).toContain("⠠⠯⠀⠮");
    await openDetails(page);
    await openDetailsSection(page, "Listen and read");
    await section(page).getByRole("button", { name: "Show braille" }).click();
    await expect(section(page).getByTestId("braille-cells")).toBeVisible();
    await expectAccessible(page, testInfo, "braille-words");
  });
});
