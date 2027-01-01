import { addWithKeyboard, openApp } from "./helpers";
import { expect, test } from "./test";

// The owner's decision, 1 January 2027: Shift + A opens the Add menu; Ctrl + A stays Select all.

const menu = (page: import("@playwright/test").Page) => page.getByRole("combobox", { name: "Search what to add" });

test("Shift + A on the board opens the Add menu, and Escape puts focus back on its button", async ({ page }) => {
  await openApp(page);
  await page.locator("#canvas-region .mc-board").focus();
  await page.keyboard.press("Shift+A");
  await expect(menu(page)).toBeFocused();
  await expect(menu(page)).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Add object" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Add object" })).toHaveAttribute("aria-keyshortcuts", "Shift+A");
  // Not the Arrow tool, which A alone still chooses.
  await expect(page.getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
});

test("Shift + A types A wherever text is typed, and Ctrl + A still selects everything", async ({ page }) => {
  await openApp(page);
  await addWithKeyboard(page, { kind: "Formula", latex: "x" });
  await page.locator("#canvas-region .mc-board").focus();
  await page.keyboard.press("ControlOrMeta+A");
  await expect(menu(page)).toBeHidden();
  await expect(page.getByRole("toolbar", { name: /formula|equation/i }).first()).toBeVisible();

  await page.getByRole("combobox", { name: "What would you like to do?" }).focus();
  await page.keyboard.press("Shift+A");
  await expect(page.getByRole("combobox", { name: "What would you like to do?" })).toHaveValue("A");
  await expect(menu(page)).toBeHidden();

  await page.locator("#canvas-region .mc-board").focus();
  await page.keyboard.press("f");
  await page.keyboard.press("Enter");
  const field = page.getByTestId("inline-math");
  await expect(field).toBeFocused();
  await page.keyboard.press("Shift+A");
  await expect.poll(() => field.evaluate((el) => (el as HTMLElement & { value: string }).value)).toContain("A");
  await expect(menu(page)).toBeHidden();
});
