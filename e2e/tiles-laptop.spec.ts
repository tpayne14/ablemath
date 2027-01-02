import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { expectAccessible, focusBoard, openShell } from "./helpers";

/**
 * Tile mode at the size it is mostly used, a small laptop (1366 by 650 inside the browser), and on a phone: the tools at
 * the side so the mat has the window's height, all of them on the screen and clear of the mat (the UI overhaul, batch 8).
 */

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) + 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) + 0.5;
const onScreen = (a: Box, size: { width: number; height: number }) =>
  a.x >= 0 && a.y >= 0 && a.x + a.width <= size.width + 0.5 && a.y + a.height <= size.height + 0.5;

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };
const card = (page: Page) => page.getByTestId("tile-card");
const tools = (page: Page) => page.getByTestId("tile-tray");

interface WorkspaceHook {
  actions: { addObjects(objects: unknown[]): { id: string }[] };
  store: { getState(): { select(ids: string[]): void } };
}

/** Tile mode on a mat with x² + 2x + 1 and a zero pair on it. */
async function open(page: Page, more: Record<string, unknown> = {}) {
  await openShell(page);
  await page.evaluate((more) => {
    const { workspace } = (window as unknown as { __ablemath: { workspace: WorkspaceHook } }).__ablemath;
    const tile = (kind: string, x: number, y: number, sign = "positive") => ({ kind, sign, x, y, turned: false });
    const [made] = workspace.actions.addObjects([
      {
        id: "tiles-laptop",
        type: "tiles",
        rotation: 0,
        label: "",
        style: { stroke: "#1e1e1e", fill: null, strokeWidth: 1.5 },
        position: { x: 120, y: 80 },
        size: { width: 504, height: 336 },
        unit: 28,
        matLayout: "plain",
        pieces: {
          a: tile("xx", 1, 1),
          b: tile("x", 6, 1),
          c: tile("x", 6, 4),
          d: tile("one", 12, 1),
          e: tile("one", 12, 6),
          f: tile("one", 13, 6, "negative"),
        },
        ...more,
      },
    ]);
    workspace.store.getState().select([made!.id]);
  }, more);
  await focusBoard(page);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("tile-mode")).toBeVisible();
  await expect(card(page).locator("..")).toHaveCSS("opacity", "1");
}

test.describe("tiles on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("the tools stand at the side, whole, and the mat has nearly all the height", async ({ page }) => {
    await open(page);
    const mat = await box(card(page));
    expect(mat.height).toBeGreaterThan(LAPTOP.height * 0.8);
    const dock = await box(tools(page));
    expect(dock.height).toBeGreaterThan(dock.width * 3);
    expect(overlap(dock, mat)).toBe(false);
    expect(onScreen(dock, LAPTOP)).toBe(true);
    // Nothing in it to scroll to.
    expect(await tools(page).evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
    for (const button of await tools(page).getByRole("button").all()) {
      const b = await box(button);
      expect(b.height).toBeGreaterThanOrEqual(40);
      expect(onScreen(b, LAPTOP)).toBe(true);
    }
    for (const name of ["Zoom in", "Undo", "Redo"])
      expect(overlap(await box(page.getByTestId("tile-mode").getByRole("button", { name }).first()), mat), name).toBe(
        false,
      );
  });

  test("the hint is one short line for what is in hand", async ({ page }) => {
    await open(page);
    const hint = page.getByTestId("tiles-hint");
    await expect(hint).toHaveText("Drag tiles together to join them · tap one to change it");
    await page.locator('[data-tile-button="b"]').click();
    await expect(hint).toHaveText("R turns it · F flips it · Delete takes it away");
    await page.locator('[data-tile-button="d"]').click();
    await expect(hint).toHaveText("F flips it · Delete takes it away");
    await page.locator('[data-tile-button="d"]').focus();
    await page.keyboard.press("Enter");
    await expect(hint).toHaveText("Arrows choose a place · Space puts it there · Esc puts it back");
    await page.keyboard.press("Escape");
    await expect(hint).not.toContainText("choose a place");
  });

  test("the three mats are beside the tiles, one in use, and the zero pairs go with one press", async ({
    page,
  }, testInfo) => {
    await open(page);
    await expect(tools(page).getByRole("button", { name: "Plain mat" })).toHaveAttribute("aria-pressed", "true");
    await tools(page).getByRole("button", { name: "Remove zero pairs" }).click();
    await expect(page.locator("[data-tile-button]")).toHaveCount(4);
    await expect(tools(page).getByRole("button", { name: "Remove zero pairs" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await tools(page).getByRole("button", { name: "Equation mat" }).click();
    await expect(tools(page).getByRole("button", { name: "Equation mat" })).toHaveAttribute("aria-pressed", "true");
    await expect(tools(page).getByRole("button", { name: "Plain mat" })).toHaveAttribute("aria-pressed", "false");
    await expectAccessible(page, testInfo, "tile mode, tools at the side");
  });
});

test.describe("tiles on a phone", () => {
  test.use({ viewport: PHONE });

  test("the tools are one row along the bottom that starts at its start and scrolls to its end", async ({ page }) => {
    await open(page);
    const dock = await box(tools(page));
    expect(onScreen(dock, PHONE)).toBe(true);
    expect(dock.height).toBeLessThan(110);
    expect(overlap(dock, await box(card(page)))).toBe(false);
    expect(overlap(dock, await box(page.getByRole("button", { name: "Zoom in" })))).toBe(false);
    expect(onScreen(await box(page.getByTestId("bank-one-positive")), PHONE)).toBe(true);
    const last = tools(page).getByRole("button", { name: "Remove zero pairs" });
    await last.scrollIntoViewIfNeeded();
    expect(onScreen(await box(last), PHONE)).toBe(true);
  });
});

test.describe("solving on a phone", () => {
  test.use({ viewport: PHONE });

  test("started from Details, the panel makes way and the whole card is on the screen", async ({ page }) => {
    await openShell(page);
    await page.evaluate(() => {
      const { workspace } = (window as unknown as { __ablemath: { workspace: SolveHook } }).__ablemath;
      const equation = workspace.actions.addEquation({ latex: "2x+3=7", position: { x: 110, y: 200 } });
      workspace.store.getState().select([equation.id]);
    });
    interface SolveHook {
      actions: { addEquation(e: { latex: string; position: { x: number; y: number } }): { id: string } };
      store: { getState(): { select(ids: string[]): void } };
    }
    await page.getByRole("button", { name: "Board panel" }).click();
    await page.getByRole("tab", { name: /^Details/ }).click();
    await page.getByRole("button", { name: "Start step by step" }).click();
    const solving = page.getByTestId("solve-steps");
    await expect(solving).toBeVisible();
    await expect(page.locator("#board-panel")).toHaveCount(0);
    for (const part of ["solve-card", "solve-bar"])
      await expect.poll(async () => onScreen(await box(page.getByTestId(part)), PHONE), { message: part }).toBe(true);
    await expect(solving.getByRole("button", { name: "Check" })).toBeVisible();
    // Two lines on, the bar is down beside the zoom buttons: neither covers the other, and every button is whole.
    for (const [l, r] of [
      ["2x", "4"],
      ["x", "2"],
    ] as const) {
      await page.keyboard.type(l);
      await page.keyboard.press("Tab");
      await page.keyboard.type(r);
      await page.keyboard.press("Enter");
      // The line is checked a frame after Enter, and the boxes are emptied for the next one.
      await expect(page.getByTestId("solve-left")).toHaveJSProperty("value", "");
    }
    await expect(solving.locator("[data-mark]")).toHaveCount(2);
    const zoom = page.getByRole("button", { name: "Zoom in" });
    const buttons = page.getByTestId("solve-bar").getByRole("button");
    await expect.poll(async () => overlap(await box(page.getByTestId("solve-bar")), await box(zoom))).toBe(false);
    expect(await buttons.count()).toBeGreaterThan(8);
    const boxes = await Promise.all((await buttons.all()).map(box));
    expect(boxes.some((a, i) => boxes.some((b, j) => j > i && overlap(a, b)))).toBe(false);
  });
});

test.describe("solving on a tablet held upright", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("the bar's buttons stand side by side, none over another, and all on the screen", async ({ page }) => {
    await openShell(page);
    interface SolveHook {
      actions: { addEquation(e: { latex: string; position: { x: number; y: number } }): { id: string } };
      store: { getState(): { select(ids: string[]): void } };
    }
    await page.evaluate(() => {
      const { workspace } = (window as unknown as { __ablemath: { workspace: SolveHook } }).__ablemath;
      workspace.store
        .getState()
        .select([workspace.actions.addEquation({ latex: "2x+3=7", position: { x: 300, y: 200 } }).id]);
    });
    await page.getByTestId("context-bar").getByRole("button", { name: "Step by step" }).click();
    const buttons = page.getByTestId("solve-bar").getByRole("button");
    await expect(buttons.last()).toBeVisible();
    const over = () =>
      buttons.evaluateAll((all) => {
        const boxes = all.map((b) => b.getBoundingClientRect());
        return boxes.filter((a, i) =>
          boxes.some(
            (b, j) =>
              j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
          ),
        ).length;
      });
    await expect.poll(over).toBe(0);
    await expect
      .poll(async () => onScreen(await box(page.getByTestId("solve-bar")), { width: 768, height: 1024 }))
      .toBe(true);
  });
});
