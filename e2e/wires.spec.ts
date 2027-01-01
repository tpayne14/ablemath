import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { addWithKeyboard, boardObjects, expectAccessible, openApp, typeMath } from "./helpers";

/** One object wired to several others, and choosing a wire to disconnect it. */

async function functionGraphTable(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await page.mouse.click(760, 560);
  const editor = page.locator(".mc-table-editor");
  await expect(editor.getByRole("textbox", { name: "x, row 1" })).toBeFocused();
  await page.keyboard.type("2");
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await addWithKeyboard(page, { kind: "Graph", latex: "", x: 520, y: 100 });
  await addWithKeyboard(page, { kind: "Formula", latex: "y=3x", x: 80, y: 380 });
  const objects = await boardObjects(page);
  const id = (type: string) => objects.find((o) => o.type === type)!.id;
  return { graph: id("graph"), table: id("table"), equation: id("equation") };
}

const wires = (page: Page) => page.locator("path.mc-wire");
const shown = (page: Page, table: string) => page.locator(`[data-object-id="${table}"] text`);
const box = (page: Page) => page.getByRole("combobox", { name: "What would you like to do?" });
const say = async (page: Page, text: string) => {
  await box(page).fill(text);
  await page.keyboard.press("Enter");
};

/** The equation wired to the graph and to the table's y column. */
async function wireBoth(page: Page) {
  await say(page, "connect equation 1 to graph 1");
  await say(page, "connect equation 1 to table 1 column y");
  await expect(wires(page)).toHaveCount(2);
}

/** A point on the drawn wire, on screen. */
const onWire = (page: Page, index: number, fraction: number) =>
  wires(page)
    .nth(index)
    .evaluate((el, f) => {
      const path = el as SVGPathElement;
      const p = path.getPointAtLength(path.getTotalLength() * f);
      const q = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()!);
      return { x: q.x, y: q.y };
    }, fraction);

/** A place on a wire where only the board is under the pointer. */
async function clearPoint(page: Page, index: number) {
  for (const f of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const p = await onWire(page, index, f);
    const free = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return Boolean(el?.closest(".mc-board")) && !el!.closest("[data-object-id], button, .mc-board-chrome");
    }, p);
    if (free) return p;
  }
  throw new Error("The wire is covered everywhere");
}

test("one function is wired to a graph and a table, and both follow it", async ({ page }) => {
  const { table, equation } = await functionGraphTable(page);
  await wireBoth(page);
  await expect(shown(page, table).filter({ hasText: /^6$/ })).toHaveCount(1);
  const graphSays = page.locator("g[data-object-type=graph]").first();
  await expect(graphSays).toHaveAccessibleDescription(/3 x/);
  await page.mouse.click(5, 5);
  await page.locator(`[data-object-id="${equation}"]`).first().click();
  await page.getByTestId("context-bar").getByRole("button", { name: "Edit", exact: true }).click();
  await typeMath(page, page.locator("math-field").first(), "y=5x");
  await page.keyboard.press("Enter");
  await expect(shown(page, table).filter({ hasText: /^10$/ })).toHaveCount(1);
  await expect(graphSays).toHaveAccessibleDescription(/5 x/);
});

test("a third wire dragged to empty board loses nothing", async ({ page }) => {
  const { table, equation } = await functionGraphTable(page);
  await wireBoth(page);
  await page.locator(`g[data-object-id="${equation}"]`).focus();
  const output = page.getByRole("button", { name: /^Output of/ });
  const from = (await output.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 150, { steps: 5 });
  await page.mouse.move(from.x + 80, from.y + 260, { steps: 5 });
  await page.mouse.up();
  await expect(wires(page)).toHaveCount(2);
  await expect(shown(page, table).filter({ hasText: /^6$/ })).toHaveCount(1);
});

test("a wire is chosen by pressing it; Disconnect takes only that one, and undo brings it back", async ({ page }) => {
  const { table } = await functionGraphTable(page);
  await wireBoth(page);
  const p = await clearPoint(page, 1);
  // A little off the line still finds it: the reach is 44 px across.
  await page.mouse.click(p.x, p.y + 12);
  const handle = page.getByRole("button", { name: /^Wire from .* to Table 1, column y$/ });
  await expect(handle).toBeVisible();
  await expect(page.getByTestId("key-hint")).toContainText("disconnects");
  const size = (await handle.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(43.9);
  await page.getByTestId("context-bar").getByRole("button", { name: "Disconnect" }).click();
  await expect(wires(page)).toHaveCount(1);
  await expect(shown(page, table).filter({ hasText: /^6$/ })).toHaveCount(0);
  await expect(page.locator("g[data-object-type=graph]").first()).toHaveAccessibleDescription(/3 x/);
  await page.keyboard.press("Control+z");
  await expect(wires(page)).toHaveCount(2);
  await expect(shown(page, table).filter({ hasText: /^6$/ })).toHaveCount(1);
});

test("by keyboard: W steps through an object's wires, Delete disconnects, Escape goes back", async ({
  page,
}, testInfo) => {
  const { equation } = await functionGraphTable(page);
  await wireBoth(page);
  await page.locator(`g[data-object-id="${equation}"]`).focus();
  await expect(page.getByTestId("key-hint")).toContainText("its wires");
  await page.keyboard.press("w");
  const toGraph = page.getByRole("button", { name: /^Wire from .* to Graph 1$/ });
  const toTable = page.getByRole("button", { name: /^Wire from .* to Table 1, column y$/ });
  await expect(toGraph).toBeFocused();
  await expectAccessible(page, testInfo, "wire-chosen");
  await page.keyboard.press("w");
  await expect(toTable).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toTable).toHaveCount(0);
  await page.locator(`g[data-object-id="${equation}"]`).focus();
  await page.keyboard.press("w");
  await expect(toGraph).toBeFocused();
  await page.keyboard.press("Delete");
  await expect(wires(page)).toHaveCount(1);
  // The objects are all still there.
  expect(await boardObjects(page)).toHaveLength(3);
});

test("the object's menu chooses a wire, and saying disconnect takes it away", async ({ page }) => {
  const { equation } = await functionGraphTable(page);
  await wireBoth(page);
  await page.locator(`g[data-object-id="${equation}"]`).focus();
  await page.getByTestId("context-bar").getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Select wire to Graph 1" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^Wire from .* to Graph 1$/ })).toBeVisible();
  await say(page, "disconnect it");
  await expect(wires(page)).toHaveCount(1);
});
