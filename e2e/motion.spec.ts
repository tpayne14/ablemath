import type { Page } from "@playwright/test";
import { expect, test } from "./test";

/**
 * How things appear and leave (src/ui/base/motion.ts), at the speeds people see. Every other test runs the same code in
 * no time (0 ms, src/main.tsx), so this is the one place that watches it happen.
 */
async function open(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __realMotion: boolean }).__realMotion = true;
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Shapes" })).toBeEnabled({ timeout: 30_000 });
  // The app itself has finished arriving.
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
}

const menuButton = (page: Page) => page.getByRole("button", { name: "Menu", exact: true });
const leaving = (page: Page) => page.locator("[data-leaving]");

/**
 * Presses `button` and notes, in the same frame as what it opens or closes, whether that is animated. Slowed right down
 * first, so a busy machine can't miss it.
 */
async function pressSlowed(page: Page, press: () => Promise<void>) {
  await page.evaluate(() => {
    for (const name of ["--mc-duration", "--mc-duration-slow", "--mc-duration-exit"])
      document.documentElement.style.setProperty(name, "3000ms");
  });
  await press();
}

const finishAll = (page: Page) => page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));

test.describe("motion", () => {
  test("a menu grows out of its button and leaves the same way, already gone for everyone but the eye", async ({
    page,
  }) => {
    await open(page);
    await pressSlowed(page, () => menuButton(page).click());
    const menu = page.getByTestId("main-menu");
    await expect(menu).toBeVisible();
    expect(await menu.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
    // It grows from the corner its button is at, not from its middle.
    const origin = await menu.evaluate((el) => el.style.transformOrigin.split(" ").map(parseFloat));
    expect(origin[0]).toBeLessThan(60);
    expect(origin[1]).toBe(0);
    await finishAll(page);

    await page.keyboard.press("Escape");
    // Gone from the app at once: the focus is back, and nothing finds the menu by its role, its name or its id.
    await expect(menuButton(page)).toBeFocused();
    await expect(menu).toBeHidden();
    await expect(page.getByRole("button", { name: "Open file" })).toHaveCount(0);
    // What is left is a picture of it, out of reach.
    await expect(leaving(page)).toHaveCount(1);
    expect(await leaving(page).evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    await expect(leaving(page)).toHaveAttribute("aria-hidden", "true");
    await finishAll(page);
    await expect(leaving(page)).toHaveCount(0);
  });

  test("a menu opened again while it is still leaving works at once", async ({ page }) => {
    await open(page);
    await menuButton(page).click();
    await expect(page.getByTestId("main-menu")).toBeVisible();
    await pressSlowed(page, () => page.keyboard.press("Escape"));
    await expect(leaving(page)).toHaveCount(1);
    await menuButton(page).click();
    await page.getByTestId("main-menu").getByRole("button", { name: "Glossary" }).click();
    await expect(page.getByRole("dialog", { name: /Glossary/ })).toBeVisible();
  });

  test("a dialog rises as the page dims, and both go together", async ({ page }) => {
    await open(page);
    await menuButton(page).click();
    await pressSlowed(page, () =>
      page
        .getByTestId("main-menu")
        .getByRole("button", { name: /^Print/ })
        .click(),
    );
    const dialog = page.getByRole("dialog", { name: "Print" });
    await expect(dialog).toBeVisible();
    const parts = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .map((a) => (a.effect as KeyframeEffect).pseudoElement ?? "itself")
          .sort(),
      );
    expect(await parts()).toContain("::backdrop");
    await finishAll(page);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(menuButton(page)).toBeFocused();
    await expect(leaving(page)).toHaveCount(1);
    expect(await parts()).toContain("::backdrop");
    // The board can be used while it goes: a letter picks a tool.
    await page.keyboard.press("p");
    await expect(page.getByRole("button", { name: "Pen", exact: true })).toHaveAttribute("aria-pressed", "true");
    await finishAll(page);
    await expect(leaving(page)).toHaveCount(0);
  });

  test("the marker in the dock slides from the old tool to the new one", async ({ page }) => {
    await open(page);
    await pressSlowed(page, () => page.getByRole("button", { name: "Eraser" }).click());
    const marker = page.getByRole("navigation", { name: "Tools" }).locator(".mc-thumb");
    await expect(marker).toHaveCount(1);
    const box = async (name: string) => (await page.getByRole("button", { name, exact: true }).boundingBox())!;
    const [from, to, now] = [await box("Select"), await box("Eraser"), (await marker.boundingBox())!];
    expect(now.x).toBeGreaterThan(from.x);
    expect(now.x).toBeLessThan(to.x);
    await finishAll(page);
    expect(Math.abs((await marker.boundingBox())!.x - to.x)).toBeLessThanOrEqual(1);
  });

  test("nothing moves the layout while a menu leaves: the dock stays where it is", async ({ page }) => {
    await open(page);
    const dock = page.getByRole("navigation", { name: "Tools" });
    const before = await dock.boundingBox();
    await page.getByRole("button", { name: "Add object" }).click();
    await expect(page.getByRole("combobox", { name: "Search what to add" })).toBeFocused();
    await expect(page.locator("[data-cramped]")).toHaveCount(0);
    expect(await dock.boundingBox()).toEqual(before);
    await pressSlowed(page, () => page.keyboard.press("Escape"));
    await expect(leaving(page)).toHaveCount(1);
    await page.waitForTimeout(200);
    await expect(page.locator("[data-cramped]")).toHaveCount(0);
    expect(await dock.boundingBox()).toEqual(before);
  });

  test("with Reduce motion everything is simply there, or not", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __seen: string[] }).__seen = seen;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        seen.push(this.className.toString());
        return animate.apply(this, args);
      };
    });
    await menuButton(page).click();
    await page
      .getByTestId("main-menu")
      .getByRole("button", { name: /^Print/ })
      .click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.keyboard.press("e");
    expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([]);
    await expect(leaving(page)).toHaveCount(0);
  });
});
