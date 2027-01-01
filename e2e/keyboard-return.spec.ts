import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import type { System } from "../src/doc/types";
import { addWithKeyboard, boardObjects, mathOnBoard, openApp } from "./helpers";

/** The Return key of the math keyboard does what Enter does, and puts the keyboard away (the owner's report from an iPhone). */

test("Return on the math keyboard finishes a new graph's function and closes the keyboard", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Graph", exact: true }).click();
  await page.mouse.click(300, 260);
  const field = page.getByTestId("inline-math");
  await expect(field).toBeFocused();
  await page.keyboard.type("y=x");
  // A touch screen opens the keyboard by itself; here it's asked to.
  await page.evaluate(() =>
    (window as unknown as { mathVirtualKeyboard?: { show(): void } }).mathVirtualKeyboard?.show(),
  );
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible),
      ),
    )
    .toBe(true);
  await page.locator('.ML__keyboard [data-command*="commit"]').first().click();
  await expect(field).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean((window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible),
      ),
    )
    .toBe(false);
  await expect(
    page
      .getByRole("group", { name: /^Graph/ })
      .or(page.locator("[data-math=graph]"))
      .first(),
  ).toBeAttached();
});

test("opening Move points from a graph being edited puts the math keyboard away", async ({ page }) => {
  await openApp(page);
  await addWithKeyboard(page, { kind: "Graph", latex: "y=x", x: 100, y: 100 });
  const graph = (await mathOnBoard(page).boundingBox())!;
  await page.mouse.dblclick(graph.x + graph.width * 0.25, graph.y + graph.height * 0.25);
  const panel = page.getByRole("group", { name: "Edit Graph 1" });
  await expect(panel).toBeVisible();
  await panel.locator("math-field").first().focus();
  const visible = () =>
    page.evaluate(() =>
      Boolean((window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible),
    );
  await page.evaluate(() =>
    (window as unknown as { mathVirtualKeyboard?: { show(): void } }).mathVirtualKeyboard?.show(),
  );
  await expect.poll(visible).toBe(true);
  // A button tapped on an iPhone doesn't take the focus, so the field is still focused as the editor goes.
  await panel.getByRole("button", { name: "Move points" }).dispatchEvent("click");
  await expect(page.getByTestId("interactive-graphing")).toBeVisible();
  await expect.poll(visible, { timeout: 4000 }).toBe(false);
});

const keyboardVisible = (page: Page) =>
  page.evaluate(() =>
    Boolean((window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible),
  );

/** Opens a new system on the board with the cursor in its first function. */
async function startSystem(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "Formula", exact: true }).click();
  await page.getByTestId("function-flyout").getByRole("button", { name: "System" }).click();
  await page.mouse.click(500, 260);
  await expect(page.getByTestId("inline-system-row").first()).toBeFocused();
}

const systemRows = async (page: Page) => (await boardObjects(page)).map((o) => (o as System).rows?.map((r) => r.latex));
const focusOnBoard = (page: Page) => page.evaluate(() => Boolean(document.activeElement?.closest("#canvas-region")));

test("Return on the math keyboard goes to a system's next function, and finishes after the last", async ({ page }) => {
  await startSystem(page);
  const rows = page.getByTestId("inline-system-row");
  await page.keyboard.type("y=x");
  await page.evaluate(() =>
    (window as unknown as { mathVirtualKeyboard?: { show(): void } }).mathVirtualKeyboard?.show(),
  );
  await expect.poll(() => keyboardVisible(page)).toBe(true);
  // Notes whether the keyboard is ever put away from here on.
  await page.evaluate(() => {
    const w = window as unknown as { hidden: number; mathVirtualKeyboard: EventTarget & { visible: boolean } };
    w.hidden = 0;
    w.mathVirtualKeyboard.addEventListener("virtual-keyboard-toggle", () => {
      if (!w.mathVirtualKeyboard.visible) w.hidden++;
    });
  });
  const returnKey = page.locator('.ML__keyboard [data-command*="commit"]').locator("visible=true").first();
  await returnKey.click();
  await expect(rows.nth(1)).toBeFocused();
  // Long enough for MathLive's 300 ms re-show, or a late "focus left the editor", to have happened.
  await page.waitForTimeout(600);
  await expect(rows.nth(1)).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { hidden: number }).hidden)).toBe(0);
  await page.keyboard.type("y=2");
  await returnKey.click();
  await expect(page.getByTestId("inline-system")).toHaveCount(0);
  await expect.poll(() => keyboardVisible(page)).toBe(false);
  await expect.poll(() => systemRows(page)).toEqual([["y=x", "y=2"]]);
  // As Enter does, it hands the focus back to the board.
  await expect.poll(() => focusOnBoard(page)).toBe(true);
});

test("Enter on the big-key keyboard goes to a system's next function, and finishes after the last", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = "ablemath-settings";
    const saved = JSON.parse(localStorage.getItem(key) ?? '{"state":{},"version":6}');
    saved.state = { ...saved.state, mathKeyboard: "big" };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await startSystem(page);
  const rows = page.getByTestId("inline-system-row");
  await page.keyboard.type("y=x");
  await page.evaluate(() => document.querySelector<HTMLElement>('[aria-label="Math keyboard"]')?.click());
  const keyboard = page.getByTestId("big-keyboard");
  await expect(keyboard).toBeVisible();
  const enter = keyboard.locator('[data-big-key="Enter"]').first();
  await enter.click();
  await expect(rows.nth(1)).toBeFocused();
  await expect(keyboard).toBeVisible();
  await page.keyboard.type("y=2");
  await enter.click();
  await expect(page.getByTestId("inline-system")).toHaveCount(0);
  await expect.poll(() => systemRows(page)).toEqual([["y=x", "y=2"]]);
});
