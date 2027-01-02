import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { openApp } from "./helpers";

/**
 * The mode docks' flyouts (a tool with several options opens them in a row of their own above the dock, which stays
 * until another kind of tool is chosen), the modes' centered instruction line, and no focus box or handles while
 * something is being edited (the owner's requests, 1 January 2027).
 */

const box = async (l: Locator) => (await l.boundingBox())!;

const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) + 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) + 0.5;

async function textSize(page: Page, textScale: number) {
  await page.evaluate(
    (scale) => document.documentElement.style.setProperty("--mc-text-scale", String(scale)),
    textScale,
  );
}

async function openGraphing(page: Page) {
  await page.getByRole("button", { name: "Graph", exact: true }).click();
  await page.mouse.click(200, 300);
  await expect(page.getByTestId("inline-math")).toBeFocused();
  await page.keyboard.type("y=x");
  await page.getByRole("button", { name: "Interactive graphing" }).click();
  await expect(page.getByTestId("interactive-graphing")).toBeVisible();
  await page.waitForTimeout(700);
}

async function openGeometry(page: Page) {
  await page.getByRole("button", { name: "Geometry", exact: true }).click();
  await page.mouse.click(200, 300);
  await expect(page.getByTestId("geometry-mode")).toBeVisible();
  await page.waitForTimeout(1500);
}

const MODES = [
  {
    name: "Interactive graphing",
    open: openGraphing,
    flyout: "Lines",
    other: "Points",
    option: "Dashed line",
    work: "graphing-card",
    hint: "graphing-hint",
  },
  {
    name: "Geometry",
    open: openGeometry,
    flyout: "Constructions",
    other: "Shapes",
    option: "Angle bisector",
    work: "geometry-plot",
    hint: "geometry-hint",
  },
] as const;

const SIZES = [
  { label: "1280x800", width: 1280, height: 800, textScale: 1 },
  { label: "390x844", width: 390, height: 844, textScale: 1 },
  { label: "390x844 at 200% text", width: 390, height: 844, textScale: 2 },
  { label: "1280x800 at 200% text", width: 1280, height: 800, textScale: 2 },
] as const;

for (const mode of MODES) {
  test.describe(`${mode.name}: the tool flyouts`, () => {
    test("one opens with its tool, stays through its options and closes with another kind", async ({ page }) => {
      await openApp(page);
      await mode.open(page);
      const flyout = page.getByRole("group", { name: mode.flyout, exact: true });
      await expect(flyout).toHaveCount(0);
      const before = await box(page.getByTestId(mode.work));
      await page.getByRole("button", { name: new RegExp(`^${mode.flyout}: `) }).click();
      await expect(flyout).toBeVisible();
      await flyout.getByRole("button", { name: mode.option }).click();
      await expect(flyout.getByRole("button", { name: mode.option })).toHaveAttribute("aria-pressed", "true");
      await flyout.getByRole("button", { name: mode.option }).click();
      await expect(flyout).toBeVisible();
      // Nothing on the graph or figure moved for it.
      expect(await box(page.getByTestId(mode.work))).toEqual(before);
      // Another tool with options: its flyout takes its place.
      await page.getByRole("button", { name: new RegExp(`^${mode.other}: `) }).click();
      await expect(page.getByRole("group", { name: mode.other, exact: true })).toBeVisible();
      await expect(flyout).toHaveCount(0);
      for (const name of ["Select", "Move and zoom"]) {
        await page.getByRole("button", { name: new RegExp(`^${mode.flyout}: `) }).click();
        await expect(flyout).toBeVisible();
        await page.getByRole("button", { name, exact: true }).click();
        await expect(flyout).toHaveCount(0);
      }
    });

    test("from the keyboard: Arrow Up, Tab order, Escape back to the tool, and the hint says how", async ({ page }) => {
      await openApp(page);
      await mode.open(page);
      const tool = page.getByRole("button", { name: new RegExp(`^${mode.flyout}: `) });
      const flyout = page.getByRole("group", { name: mode.flyout, exact: true });
      await tool.focus();
      await page.keyboard.press("ArrowUp");
      await expect(flyout.getByRole("button").first()).toBeFocused();
      await expect(page.getByTestId(mode.hint)).toContainText("Esc closes them");
      await page.keyboard.press("Shift+Tab");
      await expect(tool).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(flyout.getByRole("button").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(flyout).toHaveCount(0);
      await expect(tool).toBeFocused();
      await expect(page.getByTestId(mode.name === "Geometry" ? "geometry-mode" : "interactive-graphing")).toBeVisible();
    });

    for (const size of SIZES) {
      test(`at ${size.label} the flyout is on screen and clear of the work area`, async ({ page }) => {
        await page.setViewportSize(size);
        await openApp(page);
        await mode.open(page);
        await textSize(page, size.textScale);
        await page.waitForTimeout(500);
        await page.getByRole("button", { name: new RegExp(`^${mode.flyout}: `) }).click();
        const flyout = page.getByRole("group", { name: mode.flyout, exact: true });
        await expect(flyout).toBeVisible();
        const f = await box(flyout);
        const work = await box(page.getByTestId(mode.work));
        expect(overlap(f, work)).toBe(false);
        const dock = await box(page.getByRole("navigation", { name: / tools$/ }));
        if (size.textScale === 1) {
          // A row of its own above the dock, all of it on screen.
          expect(overlap(f, dock)).toBe(false);
          expect(f.x).toBeGreaterThanOrEqual(0);
          expect(f.x + f.width).toBeLessThanOrEqual(size.width);
          expect(work.height).toBeGreaterThan(250);
        } else {
          // Large text: in the dock itself, taking no room from the work area.
          expect(f.y).toBeGreaterThanOrEqual(dock.y);
          expect(f.y + f.height).toBeLessThanOrEqual(dock.y + dock.height);
          await expect(flyout.getByRole("button", { name: mode.option })).toBeVisible();
          expect(work.height).toBeGreaterThan(120);
        }
      });
    }
  });

  test.describe(`${mode.name}: the instruction line`, () => {
    for (const size of SIZES) {
      test(`at ${size.label} it is centered in a box the size of its words`, async ({ page }) => {
        await page.setViewportSize(size);
        await openApp(page);
        await mode.open(page);
        await textSize(page, size.textScale);
        await page.waitForTimeout(500);
        const strip = page.getByTestId("mode-hint-strip");
        const s = await box(strip);
        const area = await box(page.getByTestId(mode.name === "Geometry" ? "geometry-mode" : "interactive-graphing"));
        expect(Math.abs(s.x - area.x - (area.x + area.width - s.x - s.width))).toBeLessThanOrEqual(2);
        // The box is the words and their padding: no taller, and (on one line) no wider.
        const words = await page.getByTestId(mode.hint).evaluate((p) => {
          const range = document.createRange();
          range.selectNodeContents(p);
          const lines = [...range.getClientRects()];
          const tops = new Set(lines.map((r) => Math.round(r.top)));
          const all = range.getBoundingClientRect();
          return { width: all.width, height: p.getBoundingClientRect().height, rows: tops.size };
        });
        expect(s.height - words.height).toBeLessThanOrEqual(18);
        // (The padding grows with the text.)
        if (words.rows === 1) expect(s.width - words.width).toBeLessThanOrEqual(28 * size.textScale);
      });
    }
  });
}

test.describe("no focus box or handles while something is edited", () => {
  const shown = (page: Page) =>
    page.locator("#canvas-region").locator(".mc-selection-outline, .mc-handle-dot, .mc-focus-ring").filter({
      visible: true,
    });

  test("a function, while its field is typed in", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Formula", exact: true }).click();
    await page.mouse.click(400, 300);
    await expect(page.getByTestId("inline-math")).toBeFocused();
    await page.keyboard.type("y=x+1");
    await page.keyboard.press("Enter");
    const glyphs = page.locator('[data-math="equation"]');
    await expect(glyphs).toHaveCount(1);
    await page.getByRole("button", { name: "Select", exact: true }).click();
    const b = await box(glyphs);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(shown(page).first()).toBeVisible();
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.getByTestId("inline-math")).toBeFocused();
    await expect(shown(page)).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("inline-math")).toHaveCount(0);
    await expect(shown(page).first()).toBeVisible();
  });

  test("a graph, while it is edited and in Interactive graphing", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Graph", exact: true }).click();
    await page.mouse.click(400, 300);
    await expect(page.getByTestId("inline-math")).toBeFocused();
    await page.keyboard.type("y=x");
    await page.keyboard.press("Enter");
    const graph = page.locator('[data-math="graph"]');
    await page.getByRole("button", { name: "Select", exact: true }).click();
    const b = await box(graph);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(shown(page).first()).toBeVisible();
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await expect(graph).toHaveAttribute("data-editing", "");
    await expect(shown(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(graph).not.toHaveAttribute("data-editing", "");
    await expect(shown(page).first()).toBeVisible();
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await page.locator("[data-graph-interactive]").click();
    await expect(page.getByTestId("interactive-graphing")).toBeVisible();
    await expect(shown(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("interactive-graphing")).toHaveCount(0);
    await expect(shown(page).first()).toBeVisible();
  });
});
