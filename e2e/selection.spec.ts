import type { Locator, Page } from "@playwright/test";
import { boardPanel, openDetails } from "./helpers";
import { expect, test } from "./test";

/** What stands around a selected object (UI batch 3): its outline, handles and bar, its link and its Details button. */

const base = (id: string, x: number, y: number) => ({
  id,
  position: { x, y },
  size: { width: 200, height: 140 },
  rotation: 0,
  label: "",
  style: { color: "#1e1e1e", fontSize: 20, strokeWidth: 2 },
});
const shape = (id: string, x: number, y: number, more = {}) => ({
  ...base(id, x, y),
  type: "shape",
  kind: "rectangle",
  points: [],
  text: "",
  ...more,
});
const graph = (id: string, x: number, y: number) => ({
  ...base(id, x, y),
  type: "graph",
  functions: [{ id: "f1", latex: "y=x", color: "#1971c2" }],
  plotPoints: [],
  parameters: [],
  viewport: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
});

interface Options {
  settings?: Record<string, unknown>;
  realMotion?: boolean;
}
async function open(page: Page, objects: readonly { id: string }[], { settings, realMotion }: Options = {}) {
  await page.addInitScript(
    ([state, real]) => {
      if (state) localStorage.setItem("ablemath-settings", JSON.stringify({ state, version: 26 }));
      (window as unknown as { __realMotion: boolean }).__realMotion = Boolean(real);
    },
    [settings ?? null, realMotion ?? false] as const,
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Select", exact: true }).first()).toBeEnabled({ timeout: 30_000 });
  const document = {
    schemaVersion: 1,
    objects: Object.fromEntries(objects.map((o) => [o.id, o])),
    order: objects.map((o) => o.id),
  };
  await page.locator('input[type="file"]').setInputFiles({
    name: "selection.ablemath.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "ablemath", schemaVersion: 1, document })),
  });
  await expect(page.locator(".mc-objects > [data-object-id]")).toHaveCount(objects.length);
}

const select = (page: Page, ...ids: string[]) =>
  page.evaluate((ids) => {
    type Hook = { workspace: { store: { getState(): { select(ids: string[]): void } } } };
    (window as unknown as { __ablemath: Hook }).__ablemath.workspace.store.getState().select(ids);
  }, ids);

const bar = (page: Page) => page.getByTestId("context-bar");

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const boxOf = async (at: Locator): Promise<Box> => (await at.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const handleDots = async (page: Page): Promise<Box[]> => {
  const dots = page.locator(".mc-handles .mc-handle-dot");
  await expect(dots.first()).toBeVisible();
  return Promise.all((await dots.all()).map(boxOf));
};

test("a locked object says so, and its bar and its details each unlock it", async ({ page }) => {
  await open(page, [shape("a", 400, 250, { locked: true })]);
  await select(page, "a");
  await expect(
    page
      .locator("[data-hint]")
      .or(page.getByText(/Locked, so it stays as it is/))
      .first(),
  ).toBeVisible();
  // Only what can be done with it: nothing that would change how it looks, and no Delete.
  for (const name of ["Delete", "Edit"]) await expect(bar(page).getByRole("button", { name })).toHaveCount(0);
  await expect(page.locator(".mc-handles .mc-handle-dot")).toHaveCount(0);
  await bar(page).getByRole("button", { name: "Unlock" }).click();
  await expect(bar(page).getByRole("button", { name: "Delete" })).toBeVisible();
  await expect(page.locator(".mc-handles .mc-handle-dot").first()).toBeVisible();

  // The same from its details. The keyboard is on the board, though the button it pressed is gone.
  await page.keyboard.press("Control+Shift+L");
  await expect(bar(page).getByRole("button", { name: "Unlock" })).toBeVisible();
  await openDetails(page);
  await boardPanel(page).getByRole("button", { name: "Unlock" }).click();
  await expect(boardPanel(page).getByRole("button", { name: "Unlock" })).toHaveCount(0);
  await expect(boardPanel(page).getByRole("tab", { name: "Details" })).toBeFocused();
  await expect(bar(page).getByRole("button", { name: "Delete" })).toBeVisible();
});

test("handles stand on the outline, outside the object, and nothing else stands on them", async ({ page }) => {
  await open(page, [graph("g", 400, 250)]);
  await select(page, "g");
  const object = await boxOf(page.locator('.mc-board-html > [data-object-id="g"]'));
  const outline = await boxOf(page.locator(".mc-selection-outline"));
  expect(outline.x).toBeLessThan(object.x - 1);
  expect(outline.x + outline.width).toBeGreaterThan(object.x + object.width + 1);
  const dots = await handleDots(page);
  // The graph's connection point is at a corner too: its dot is drawn beside that corner's handle, not on it.
  const point = page.locator('.mc-connect-point button[data-port^="g"]').first();
  await expect(point).toBeVisible();
  const port = await point.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el, "::before");
    const move = new DOMMatrix(s.transform);
    const size = parseFloat(s.width);
    return {
      x: r.x + r.width / 2 + move.e - size / 2,
      y: r.y + r.height / 2 + move.f - size / 2,
      width: size,
      height: size,
    };
  });
  for (const dot of dots) expect(overlap(port, dot)).toBe(false);
});

for (const at of [60, 180, 270])
  test(`on a phone the link and the Details button stay on the screen and off the handles (object at ${at})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [shape("a", at, 300, { link: "https://example.com/a-worksheet-with-a-long-name" })]);
    await select(page, "a");
    const details = page.getByTestId("link-icon");
    await expect(details).toBeVisible();
    const button = await boxOf(details.locator("span").first());
    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.x + button.width).toBeLessThanOrEqual(390);
    for (const dot of await handleDots(page)) expect(overlap(button, dot)).toBe(false);
    const object = await boxOf(page.locator('.mc-objects > [data-object-id="a"]'));
    const link = await boxOf(page.getByTestId("board-link"));
    // Cut short beside the object, or its icon alone; an object that fills the screen to its edge has no room for it.
    if (object.x + object.width < 330) expect(link.x + link.width).toBeLessThanOrEqual(390);
    await expect(page.getByTestId("board-link")).toHaveAccessibleName(/example\.com/);
  });

test("the bar is whole beside the Board panel, and away while a very wide one covers the board", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await open(page, [shape("a", 150, 300)]);
  await select(page, "a");
  await openDetails(page);
  await expect(bar(page)).toBeVisible();
  // At rest beside the panel, never under it or a sliver of itself.
  await expect
    .poll(async () => {
      const [box, panel] = [await boxOf(bar(page)), await boxOf(boardPanel(page))];
      return box.x >= 0 && box.width > 200 && box.x + box.width <= panel.x;
    })
    .toBe(true);
  // At twice the text size the panel takes nearly all of the window.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await expect(bar(page)).toBeHidden();
});

test("with the biggest text on a tablet the bar is one row, with Delete on it", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await open(page, [shape("a", 250, 500)], { settings: { textScale: 2 } });
  await select(page, "a");
  const buttons = bar(page).locator("[data-bar-item]");
  await expect(buttons.last()).toHaveAccessibleName("Delete");
  const tops = await buttons.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("an object that is deleted fades, out of reach at once; undone, it rises back", async ({ page }) => {
  await open(page, [shape("a", 400, 250), shape("b", 700, 250)], { realMotion: true });
  // Slowed right down, so a busy machine can't miss it.
  await page.evaluate(() => {
    for (const name of ["--mc-duration", "--mc-duration-exit"])
      document.documentElement.style.setProperty(name, "3000ms");
  });
  await select(page, "a");
  await bar(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.locator('.mc-objects > [data-object-id="a"]')).toHaveCount(0);
  const fading = page.locator(".mc-objects > [data-leaving]");
  await expect(fading).toHaveCount(1);
  await expect(fading).toHaveAttribute("aria-hidden", "true");
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  await expect(fading).toHaveCount(0);

  await page.getByRole("button", { name: /^Undo/ }).click();
  const back = page.locator('.mc-objects > [data-object-id="a"]');
  await expect(back).toHaveCount(1);
  expect(await back.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
  // Nothing is left behind, and its neighbor never moved.
  expect(await page.locator('.mc-objects > [data-object-id="b"]').evaluate((el) => el.getAnimations().length)).toBe(0);
});

test("the hint line fades while the bar is over it, and comes back", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, [shape("a", 110, 290)], { settings: { buttonSize: "largest" } });
  const hint = page.locator(".mc-key-hint[data-one-line]");
  await expect(hint).toHaveCSS("opacity", "1");
  await select(page, "a");
  const [line, over] = [await boxOf(hint), await boxOf(bar(page))];
  expect(overlap(line, over)).toBe(true);
  await expect(hint).toHaveCSS("opacity", "0");
  await select(page);
  await expect(hint).toHaveCSS("opacity", "1");
});
