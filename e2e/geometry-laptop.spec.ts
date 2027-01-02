import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import {
  expectAccessible,
  focusBoard,
  openExact,
  openMoreShapes,
  openShapeMenu,
  openShell,
  zoomSettled,
} from "./helpers";

/**
 * Geometry at the size it is mostly used, a small laptop (1366 by 650 inside the browser), and on a phone: the tools at
 * the side so the figure has the window's height, and what opens is whole, on the screen and clear of the shape it is
 * for (the UI overhaul, batch 7; the owner, 2 January 2027).
 */

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) + 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) + 0.5;
const onScreen = (a: Box, size: { width: number; height: number }) =>
  a.x >= 0 && a.y >= 0 && a.x + a.width <= size.width && a.y + a.height <= size.height;

const plot = (page: Page) => page.getByTestId("geometry-plot");
const tools = (page: Page) => page.getByRole("navigation", { name: "Geometry tools" });
const bar = (page: Page) => page.getByTestId("figure-menu");
const body = (page: Page, name: string) =>
  page.locator("[data-handle]").and(page.getByRole("button", { name: new RegExp(`^${name}, the whole shape`) }));
/** Where a shape is: its outline's own box (the glow round a selected one aside). */
const shape = async (page: Page, id: string): Promise<Box> =>
  plot(page)
    .locator(`[data-figure-shape="${id}"] [data-figure]`)
    .first()
    .evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });

const style = (color: string, filled = false) => ({ color, filled, dashed: false });
/** A 3-4-5 triangle at the lower left, a circle beside it and a parallelogram above. */
const FIGURE = {
  type: "geometry",
  rotation: 0,
  label: "",
  style: { stroke: "#1e1e1e", fill: null, strokeWidth: 1.5 },
  background: "grid",
  center: { x: 6, y: 4.5 },
  geoPoints: [
    ["a", "A", 1, 1],
    ["b", "B", 5, 1],
    ["c", "C", 1, 4],
    ["o", "O", 9, 2.5],
    ["d", "D", 5.5, 5.5],
    ["e", "E", 9.5, 5.5],
    ["f", "F", 10.5, 8],
    ["g", "G", 6.5, 8],
  ].map(([id, name, x, y]) => ({ id, name, x, y })),
  figures: [
    {
      id: "tri",
      type: "polygon",
      vertexIds: ["a", "b", "c"],
      style: style("#1971c2", true),
      marks: { lengths: "all", angles: "all", equalMarks: true, letters: true },
    },
    { id: "cir", type: "circle", centerId: "o", radius: 2, style: style("#e03131") },
    {
      id: "par",
      type: "polygon",
      vertexIds: ["d", "e", "f", "g"],
      style: style("#2f9e44"),
      marks: { lengths: "none", angles: "none", equalMarks: true, letters: true },
    },
  ],
};

/** Geometry mode on that figure. */
async function open(page: Page, width = 480) {
  await openShell(page);
  await page.evaluate(
    ({ figure, width }) => {
      const { workspace } = (window as unknown as { __ablemath: { workspace: WorkspaceHook } }).__ablemath;
      const height = (width * 3) / 4;
      const size = { width, height };
      const position = { x: window.innerWidth / 2 - width / 2, y: window.innerHeight / 2 - height / 2 };
      const [made] = workspace.actions.addObjects([{ id: "geo-laptop", ...figure, size, position, unit: width / 12 }]);
      workspace.store.getState().select([made!.id]);
    },
    { figure: FIGURE, width },
  );
  await focusBoard(page);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("geometry-mode")).toBeVisible();
  await zoomSettled(page);
}
interface WorkspaceHook {
  actions: { addObjects(objects: unknown[]): { id: string }[] };
  store: { getState(): { select(ids: string[]): void } };
}

async function choose(page: Page, name: string) {
  await body(page, name).focus();
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeVisible();
}

test.describe("geometry on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("the tools stand at the side, and the figure has nearly all the height", async ({ page }) => {
    await open(page);
    const figure = await box(plot(page));
    expect(figure.height).toBeGreaterThan(LAPTOP.height * 0.8);
    // In the middle of the window, to the eye: the names of the tools' options may push it a few pixels, by the font.
    expect(Math.abs(figure.x + figure.width / 2 - LAPTOP.width / 2)).toBeLessThan(8);
    const dock = await box(tools(page));
    expect(dock.height).toBeGreaterThan(dock.width * 3);
    expect(dock.x + dock.width).toBeLessThan(figure.x);
    for (const name of ["Zoom in", "Undo", "Redo"]) {
      const button = await box(page.getByTestId("geometry-mode").getByRole("button", { name }).first());
      expect(overlap(button, figure), name).toBe(false);
      expect(onScreen(button, LAPTOP), name).toBe(true);
    }
    // What is said at the top is on one line.
    expect((await box(page.getByTestId("mode-hint-strip"))).height).toBeLessThan(36);
  });

  test("a tool's options open beside it with their names, and the figure stays where it is", async ({ page }) => {
    await open(page);
    const figure = await box(plot(page));
    for (const [button, menu, option] of [
      ['[data-flyout="shapes"]', "Shapes", "Hexagon"],
      ['[data-testid="construct-button"]', "Constructions", "Angle bisector"],
    ] as const) {
      await page.locator(button).click();
      const tray = page.getByRole("group", { name: menu, exact: true });
      await expect(tray.getByText(option, { exact: true })).toBeVisible();
      const t = await box(tray);
      expect(overlap(t, figure), menu).toBe(false);
      expect(overlap(t, await box(page.locator(button))), menu).toBe(false);
      expect(onScreen(t, LAPTOP), menu).toBe(true);
    }
    await zoomSettled(page);
    expect(await box(plot(page))).toEqual(figure);
  });

  test("a shape's bar and its menus are whole, and never over the shape", async ({ page }) => {
    await open(page);
    for (const [name, id, menus] of [
      ["Triangle ABC", "tri", ["Show", "Style", "Reset"]],
      ["Circle O", "cir", ["Show", "Style"]],
      ["Quadrilateral DEFG", "par", ["Show", "Style", "Reset"]],
    ] as const) {
      await choose(page, name);
      const own = await shape(page, id);
      const b = await box(bar(page));
      expect(overlap(b, own), name).toBe(false);
      expect(onScreen(b, LAPTOP), name).toBe(true);
      for (const which of menus) {
        const menu = await openShapeMenu(bar(page), which);
        const m = await box(menu);
        expect(overlap(m, own), `${name}: ${which}`).toBe(false);
        expect(overlap(m, b), `${name}: ${which}`).toBe(false);
        expect(onScreen(m, LAPTOP), `${name}: ${which}`).toBe(true);
        // All of it shows: nothing to scroll to.
        expect(await menu.evaluate((el) => el.scrollHeight - el.clientHeight), `${name}: ${which}`).toBeLessThan(2);
        await page.keyboard.press("Escape");
        await expect(menu).toHaveCount(0);
      }
      await page.keyboard.press("Escape");
      await expect(bar(page)).toHaveCount(0);
    }
  });

  test("a measurement's options are one small panel beside its shape", async ({ page }, testInfo) => {
    await open(page);
    const own = await shape(page, "tri");
    for (const label of ["Side AB of Triangle ABC", "Side BC of Triangle ABC", "Angle C of Triangle ABC"]) {
      await plot(page)
        .getByRole("button", { name: new RegExp(`^${label}`) })
        .and(page.locator("[data-label]"))
        .click();
      const editor = page.getByTestId("label-editor");
      await expect(editor).toBeVisible();
      const e = await box(editor);
      expect(overlap(e, own), label).toBe(false);
      expect(onScreen(e, LAPTOP), label).toBe(true);
      expect(e.height, label).toBeLessThan(300);
      expect(e.x - (own.x + own.width), label).toBeLessThan(40);
      if (label.startsWith("Angle")) await expectAccessible(page, testInfo, "measurement options");
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
    }
  });

  test("Snap and labels shows all its switches at once, and Exact… keeps the figure in view", async ({ page }) => {
    await open(page);
    await page.getByTestId("snap-labels-button").click();
    const panel = page.getByTestId("snap-panel");
    await expect(panel).toBeVisible();
    await zoomSettled(page);
    expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
    expect(overlap(await box(panel), await box(plot(page)))).toBe(false);
    expect((await box(plot(page))).height).toBeGreaterThan(LAPTOP.height * 0.8);
    // The board's own copy moved with the figure: what the veil leaves clear is under the card, not beside it.
    const clear = await box(page.getByTestId("focus-frame").locator("> div").first());
    expect(Math.abs(clear.x - (await box(plot(page))).x)).toBeLessThan(2);

    await choose(page, "Triangle ABC");
    const exact = await openExact(bar(page));
    await zoomSettled(page);
    await expect(panel).toHaveCount(0);
    expect(overlap(await box(exact), await box(plot(page)))).toBe(false);
    // The bar went with the shape: still beside it, over neither it nor the panel.
    await expect
      .poll(async () => overlap(await box(bar(page)), await shape(page, "tri")), { intervals: [100] })
      .toBe(false);
    expect(overlap(await box(bar(page)), await box(exact))).toBe(false);
    // Each thing to type is on a line with the button that does it.
    for (const [field, button] of [
      ["Scale by", "Scale"],
      ["Turn left by", "Turn"],
      ["Flip across", "Flip"],
      ["Slide across", "Slide"],
      ["from", "Dilate"],
    ] as const) {
      const f = await box(exact.getByLabel(field));
      const go = await box(exact.getByRole("button", { name: button, exact: true }));
      expect(Math.abs(f.y + f.height / 2 - (go.y + go.height / 2)), field).toBeLessThan(2);
      expect(go.x, field).toBeGreaterThan(f.x + f.width);
    }
  });

  test("More shapes opens beside the tools, on the screen", async ({ page }) => {
    await open(page);
    await openMoreShapes(page);
    const more = page.getByTestId("more-shapes");
    await expect(more).toBeVisible();
    const m = await box(more);
    expect(onScreen(m, LAPTOP)).toBe(true);
    expect(overlap(m, await box(tools(page)))).toBe(false);
    expect(await more.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
  });
});

test.describe("geometry on a phone", () => {
  test.use({ viewport: PHONE });

  test("the top row is one row, and a panel is under the figure, which moves up for it", async ({ page }) => {
    await open(page, 350);
    const done = await box(page.getByRole("button", { name: "Done" }));
    const snap = await box(page.getByTestId("snap-labels-button"));
    expect(Math.abs(done.y + done.height / 2 - (snap.y + snap.height / 2))).toBeLessThan(4);
    await page.getByTestId("snap-labels-button").click();
    const panel = page.getByTestId("snap-panel");
    await expect(panel).toBeVisible();
    await zoomSettled(page);
    const figure = await box(plot(page));
    expect(overlap(await box(panel), figure)).toBe(false);
    expect(overlap(await box(panel), await box(tools(page)))).toBe(false);
    expect(figure.height).toBeGreaterThan(200);
  });

  test("a shape's bar is on the screen and scrolls to its last button", async ({ page }) => {
    await open(page, 350);
    await choose(page, "Triangle ABC");
    expect(onScreen(await box(bar(page)), PHONE)).toBe(true);
    const remove = bar(page).getByRole("button", { name: "Delete Triangle ABC" });
    await remove.scrollIntoViewIfNeeded();
    expect(onScreen(await box(remove), PHONE)).toBe(true);
    await remove.click();
    await expect(body(page, "Triangle ABC")).toHaveCount(0);
  });
});
