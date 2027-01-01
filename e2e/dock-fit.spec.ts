import type { Page } from "@playwright/test";
import { openApp } from "./helpers";
import { expect, test } from "./test";

// The dock keeps to one row wherever it can, and a field's menu is never under it.

/** The dock's buttons by row (their vertical centers), top to bottom. */
const rows = (page: Page) =>
  page.getByRole("navigation", { name: "Tools" }).evaluate((nav) => {
    const seen = new Map<number, number>();
    for (const button of nav.querySelectorAll("[role=group] button")) {
      const r = button.getBoundingClientRect();
      // The tool in hand is lifted a few pixels.
      const y = Math.round((r.top + r.height / 2) / 20);
      const row = [...seen.keys()].find((k) => Math.abs(k - y) <= 1) ?? y;
      seen.set(row, (seen.get(row) ?? 0) + 1);
    }
    return [...seen.values()];
  });

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [1024, 768],
] as const)
  test(`the dock is one row at ${width} by ${height}, clear of the corners, with one page or several`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    const check = async () => {
      await expect.poll(async () => (await rows(page)).length).toBe(1);
      const dock = (await page.getByRole("navigation", { name: "Tools" }).boundingBox())!;
      for (const corner of [page.getByTestId("history-island"), page.getByRole("group", { name: "Zoom" })]) {
        const box = (await corner.boundingBox())!;
        const apart =
          dock.x >= box.x + box.width ||
          box.x >= dock.x + dock.width ||
          dock.y >= box.y + box.height ||
          box.y >= dock.y + dock.height;
        expect(apart).toBe(true);
      }
    };
    await check();
    await page.getByRole("button", { name: "New page" }).click();
    await expect(page.getByRole("button", { name: "Previous page" })).toBeVisible();
    await check();
  });

test("the bar above the dock shows whole, clear of the corners, and the dock stays where it is", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  const dock = page.getByRole("navigation", { name: "Tools" });
  for (const pages of [1, 2]) {
    if (pages === 2) await page.getByRole("button", { name: "New page" }).click();
    await page.keyboard.press("v");
    const before = (await dock.boundingBox())!;
    // The widest of them: the shapes, their colors, fill and widths.
    await page.keyboard.press("r");
    const bar = page.getByTestId("style-bar");
    await expect.poll(() => bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const box = (await bar.boundingBox())!;
    const corner = (await page.getByTestId("history-island").boundingBox())!;
    expect(box.x + box.width <= corner.x || box.y + box.height <= corner.y).toBe(true);
    expect((await dock.boundingBox())!.x).toBeCloseTo(before.x, 0);
  }
});

test("when the window is too narrow the dock folds into rows, none of them with a lone button", async ({ page }) => {
  await openApp(page);
  for (let width = 768; width >= 768 - 22 * 12; width -= 12) {
    // Down to the narrowest that still wraps; below 48rem the dock scrolls sideways.
    if (width < 768) break;
    await page.setViewportSize({ width, height: 900 });
    for (const count of await rows(page)) expect(count).toBeGreaterThan(1);
  }
  // Large buttons fold it at wider widths too.
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("ablemath-settings")!);
    saved.state.buttonSize = "largest";
    localStorage.setItem("ablemath-settings", JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Shapes" })).toBeEnabled({ timeout: 30_000 });
  for (let width = 1400; width >= 768; width -= 16) {
    await page.setViewportSize({ width, height: 900 });
    for (const count of await rows(page)) expect(count, `at ${width}`).toBeGreaterThan(1);
  }
});

/** The Math keyboard button is on top at its own center, so nothing covers it. */
async function keyboardButtonIsClear(page: Page) {
  const keys = page.getByRole("button", { name: "Math keyboard" });
  await expect
    .poll(() =>
      keys.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
  await keys.click();
}

async function placeFormula(page: Page, y: number) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await page.keyboard.press("f");
  await page.getByTestId("placement-layer").click({ position: { x: 600, y } });
  await expect(page.getByTestId("inline-math")).toBeFocused();
}

test("a formula placed low keeps its menu above the dock", async ({ page }) => {
  await placeFormula(page, 660);
  await keyboardButtonIsClear(page);
});

test("editing a formula that sits beside the dock brings its menu above it", async ({ page }) => {
  await placeFormula(page, 400);
  await page.keyboard.type("x+1");
  await page.keyboard.press("Enter");
  const object = page.locator('.mc-objects > [data-object-type="equation"]');
  const box = (await object.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, 690, { steps: 5 });
  await page.mouse.up();
  const low = (await object.boundingBox())!;
  expect(low.y).toBeGreaterThan(640);
  await page.mouse.dblclick(low.x + low.width / 2, low.y + low.height / 2);
  await expect(page.getByTestId("inline-math")).toBeFocused();
  await keyboardButtonIsClear(page);
});
