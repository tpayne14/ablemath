import { expect, test } from "./test";
import { chooseFromMenu, openApp } from "./helpers";

/**
 * A dialog on a phone shows what's in it (the owner's report, 30 December 2026: on an iPhone every dialog was
 * squashed to its title, because Safari gave the content a height of 0). Runs in Safari's engine too
 * (webkit-board, in CI).
 */
test.use({ viewport: { width: 390, height: 844 } });

test("a dialog on a phone is tall enough to show and use what's in it", async ({ page }) => {
  await openApp(page);
  await chooseFromMenu(page, "Print or save as PDF");
  const dialog = page.getByRole("dialog", { name: "Print" });
  await expect(dialog).toBeVisible();
  const body = await dialog.evaluate((el) => {
    const content = el.children[1] as HTMLElement;
    return { height: content.getBoundingClientRect().height, needed: content.scrollHeight };
  });
  // The content gets the room it needs, up to what the screen has.
  expect(body.height).toBeGreaterThan(100);
  expect(body.height).toBeGreaterThanOrEqual(Math.min(body.needed, 600) - 1);
  await expect(dialog.getByRole("button", { name: "Print", exact: true })).toBeInViewport();
});
