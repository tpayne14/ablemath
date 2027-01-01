import { expect, test } from "./test";
import { boardPanel, boardPanelButton, openSettings, openShell } from "./helpers";
import { findLayoutProblems } from "../scripts/check-overlap.mjs";
import type { Page } from "@playwright/test";

/**
 * The layout check (docs/phase3-plan.md section 6) on the board itself, with the Board panel shut and open, at the
 * plan's window sizes, every text size from 100% to 200% and every button size, also with the pen in hand (its color
 * swatches showing): nothing overlaps, is cut off or is
 * out of reach. Where the floating rows run out of room they become two trays that scroll (useCramped).
 */
const WINDOWS = [
  [360, 640],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1366, 600],
] as const;

async function settings(page: Page, values: object) {
  await page.addInitScript((state) => {
    localStorage.setItem("ablemath-settings", JSON.stringify({ state, version: 16 }));
  }, values);
}

async function closePanel(page: Page) {
  await boardPanelButton(page).click();
  await expect(boardPanel(page)).toHaveCount(0);
}

async function openPanel(page: Page) {
  await boardPanelButton(page).click();
  await expect(boardPanel(page)).toBeVisible();
}

for (const [width, height] of WINDOWS)
  for (const textScale of [1, 1.5, 2])
    for (const buttonSize of ["compact", "accessible", "largest"])
      test(`the board fits at ${width}x${height}, text ${textScale * 100}%, ${buttonSize}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await settings(page, { textScale, buttonSize });
        await openShell(page);
        await expect.poll(() => findLayoutProblems(page), { message: "panel shut" }).toEqual([]);
        await page.getByRole("navigation", { name: "Tools" }).getByRole("button", { name: "Pen" }).click();
        await expect(page.getByRole("button", { name: /, chosen$/ }).first()).toBeAttached();
        await expect.poll(() => findLayoutProblems(page), { message: "pen in hand" }).toEqual([]);
        await openPanel(page);
        // As it settles: the rows are laid out again round the panel, and the pointer may now rest on another button.
        await page.waitForTimeout(600);
        await expect.poll(() => findLayoutProblems(page), { message: "panel open" }).toEqual([]);
      });

test("the Details button of a chosen object hides where the Board panel leaves no room for it", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await settings(page, { textScale: 1, buttonSize: "compact" });
  await openShell(page);
  await page.keyboard.press("r");
  await page.mouse.move(300, 400);
  await page.mouse.down();
  await page.mouse.move(460, 500, { steps: 5 });
  await page.mouse.up();
  const details = page.getByTestId("link-icon");
  await expect(details).toBeVisible();
  await openPanel(page);
  await page.locator("html").evaluate((el) => el.style.setProperty("--mc-text-scale", "2"));
  await page.waitForTimeout(600);
  await expect(details).toBeHidden();
  await closePanel(page);
  await expect(details).toBeVisible();
  await expect(details).toBeInViewport({ ratio: 0.99 });
});

test("at 1366x768, 200% text and Largest buttons, the keyboard reaches every tool in the dock", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await settings(page, { textScale: 2, buttonSize: "largest" });
  await openShell(page);
  await openPanel(page);
  const tools = page.getByRole("navigation", { name: "Tools" }).getByRole("button");
  const count = await tools.count();
  expect(count).toBeGreaterThanOrEqual(10);
  await tools.first().focus();
  for (let i = 0; i < count; i++) {
    const tool = tools.nth(i);
    await expect(tool).toBeFocused();
    await expect(tool).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("Tab");
  }
});

test("on a small window with the largest sizes, Settings still opens whole and can turn them down", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await settings(page, { textScale: 2, buttonSize: "largest" });
  await openShell(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const panel = page.getByRole("group", { name: "Settings", exact: true });
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  const compact = panel.getByRole("radio", { name: "Compact" });
  await compact.click();
  await expect(compact).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-targets", "compact");
});

/** What is wrong inside a panel's own controls (what an open panel lies over isn't its overlap). */
const inside = async (page: Page) =>
  ((await findLayoutProblems(page)) as string[]).filter((p) =>
    /^(spills out|cut off|button holds|text under|too small|field cuts|ellipsized|off the side|out of reach)/.test(p),
  );

for (const textScale of [1, 1.5, 2])
  for (const buttonSize of ["compact", "accessible", "largest"])
    test(`Settings' choices hold their words at 360x640, text ${textScale * 100}%, ${buttonSize}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await settings(page, { textScale, buttonSize });
      await openShell(page);
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(page.getByRole("radio", { name: "Accessible", exact: true })).toBeVisible();
      await expect.poll(() => inside(page), { message: "the panel from the top bar" }).toEqual([]);
      await page.keyboard.press("Escape");
      const dialog = await openSettings(page, "Look and text");
      await expect(dialog.getByRole("radio", { name: "Accessible", exact: true })).toBeVisible();
      await expect.poll(() => findLayoutProblems(page), { message: "the Settings dialog" }).toEqual([]);
    });
