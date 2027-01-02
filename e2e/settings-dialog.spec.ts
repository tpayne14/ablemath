import { expect, test } from "./test";
import { expectAccessible, lastAnnouncement, openApp, openSettings } from "./helpers";

/** Settings in Direction C (docs/dialogs-plan.md, Step 1): sections down the left, one at a time. */

test.describe("Settings", () => {
  test("the sections move with the arrow keys, Enter opens one, and the last one is remembered", async ({ page }) => {
    await openApp(page);
    const dialog = await openSettings(page);
    const nav = dialog.getByRole("navigation", { name: "Settings sections" });
    await expect(nav.getByRole("button", { name: "Look and text" })).toHaveAttribute("aria-current", "page");
    await nav.getByRole("button", { name: "Look and text" }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(nav.getByRole("button", { name: "Profiles" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(nav.getByRole("button", { name: "Reading aloud" })).toBeFocused();
    // Moving doesn't open: Enter does.
    await expect(dialog.getByRole("heading", { name: "Look and text" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("heading", { name: "Reading aloud" })).toBeVisible();
    await expect(nav.getByRole("button", { name: "Reading aloud" })).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("End");
    await expect(nav.getByRole("button", { name: "About" })).toBeFocused();
    await page.keyboard.press("Enter");
    // The AGPL's source offer (section 13): a link to the code.
    await expect(dialog.getByRole("link", { name: /Source code/ })).toHaveAttribute(
      "href",
      "https://github.com/tpayne14/ablemath",
    );
    await nav.getByRole("button", { name: "Privacy" }).click();
    await expect(dialog.getByText("saved only in this browser, on this device")).toBeVisible();
    // This build is the public site's: nothing about classes (with them: e2e-class/about-for-schools.spec.ts).
    await expect(dialog.getByRole("link")).toHaveCount(0);
    await expect(dialog.getByText("Reading aloud uses a voice on this device unless you choose another")).toBeVisible();
    await expect(dialog.getByText("to the maker of your browser while the mic is on")).toBeVisible();
    // Closing returns focus, and opening again lands on the section used last.
    await dialog.getByRole("button", { name: "Close settings" }).click();
    await expect(dialog).toBeHidden();
    const again = await openSettings(page, "Privacy");
    await expect(again.getByRole("heading", { name: "Privacy" })).toBeVisible();
    // Every change applies at once: there is no Save button.
    await expect(again.getByRole("button", { name: /^Save/ })).toHaveCount(0);
    await expect(again.getByText("Changes apply straight away and are saved on this device.")).toBeVisible();
  });

  test("Show tool names is gone; Buttons sets data-targets", async ({ page }) => {
    await openApp(page);
    const dialog = await openSettings(page, "Look and text");
    await expect(dialog.getByText("Show tool names")).toHaveCount(0);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-targets", "compact");
    await dialog.getByRole("radio", { name: "Accessible", exact: true }).click();
    await expect(html).toHaveAttribute("data-targets", "accessible");
    await dialog.getByRole("radio", { name: "Largest" }).click();
    await expect(html).toHaveAttribute("data-targets", "largest");
  });

  test("Keyboard links to the shortcuts dialog", async ({ page }) => {
    await openApp(page);
    const dialog = await openSettings(page, "Keyboard");
    await dialog.getByRole("button", { name: "See all shortcuts" }).click();
    await expect(page.getByRole("dialog", { name: /Keyboard shortcuts/ })).toBeVisible();
  });

  test("the shortcuts list opens Settings at Keyboard, where single letters are turned off", async ({ page }) => {
    await openApp(page);
    // Another section was open last: the way in from the shortcuts still goes to the right one.
    await openSettings(page, "Privacy");
    await page.keyboard.press("Escape");
    await page.keyboard.press("?");
    await page.getByRole("button", { name: "Turn single-letter keys off in Settings" }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog.getByRole("heading", { name: "Keyboard" })).toBeVisible();
    await expect(dialog.getByRole("switch", { name: "Single-letter tool shortcuts" })).toBeChecked();
  });

  test("a reset can be undone, until Settings is closed", async ({ page }) => {
    await openApp(page);
    const dialog = await openSettings(page, "Look and text");
    const size = dialog.getByRole("group", { name: "Text size" });
    await dialog.getByRole("button", { name: "Bigger text" }).click();
    await dialog.getByRole("radio", { name: "OpenDyslexic" }).click();
    await expect(size).toContainText("125%");
    await expect(dialog.getByRole("button", { name: "Undo the reset" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Reset all settings" }).click();
    await expect(size).toContainText("100%");
    await expect(dialog.getByRole("radio", { name: "Lexend" })).toBeChecked();
    await expect.poll(() => lastAnnouncement(page)).toContain("All settings are back to their defaults");
    await dialog.getByRole("button", { name: "Undo the reset" }).click();
    await expect(size).toContainText("125%");
    await expect(dialog.getByRole("radio", { name: "OpenDyslexic" })).toBeChecked();
    await expect(dialog.getByRole("button", { name: "Undo the reset" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Reset all settings" }).click();
    await dialog.getByRole("button", { name: "Close settings" }).click();
    const again = await openSettings(page, "Look and text");
    await expect(again.getByRole("button", { name: "Undo the reset" })).toHaveCount(0);
    await expect(again.getByRole("radio", { name: "Lexend" })).toBeChecked();
  });

  test("on a laptop a setting is one line, its control at the end of it, and nothing is cut off", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 650 });
    await openApp(page);
    const dialog = await openSettings(page, "Look and text");
    for (const name of ["Text size", "Buttons", "Font", "Motion"]) {
      const row = dialog.getByText(name, { exact: true });
      const control = dialog.locator(`[role=group], [role=radiogroup]`).and(page.getByLabel(name, { exact: true }));
      const a = (await row.boundingBox())!;
      const b = (await control.boundingBox())!;
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)), `${name} is level with its control`).toBeLessThan(3);
      expect(b.x).toBeGreaterThan(a.x + a.width);
    }
    const sections = ["Profiles", "Reading aloud", "Voice input", "Keyboard", "Switches and dwell"];
    sections.push("Board and drawing", "Graphs and geometry", "Step by step", "Privacy", "About");
    for (const name of sections) {
      const item = dialog.getByRole("navigation").getByRole("button", { name, exact: true });
      await item.click();
      await expect(dialog.getByRole("heading", { name, exact: true })).toBeVisible();
      const wide = await dialog.evaluate(
        (d) =>
          [...d.querySelectorAll("*")].filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 1 &&
              getComputedStyle(e).overflowX !== "visible" &&
              !e.matches("select, input, .sr-only"),
          ).length,
      );
      expect(wide, `${name} doesn't scroll sideways`).toBe(0);
      // The whole list of sections is in sight, each on one line.
      expect((await item.boundingBox())!.height).toBeLessThan(48);
    }
    await expect(dialog.getByRole("navigation").getByRole("button", { name: "About" })).toBeInViewport({ ratio: 1 });
  });

  test("what belongs to a setting is there only while it is on", async ({ page }) => {
    await openApp(page);
    const dialog = await openSettings(page, "Switches and dwell");
    const rest = dialog.getByRole("radiogroup", { name: "How long to rest" });
    const time = dialog.getByRole("radiogroup", { name: "Time on each item" });
    await expect(rest).toHaveCount(0);
    await expect(time).toHaveCount(0);
    await dialog.getByRole("switch", { name: "Dwell to click" }).click();
    await expect(rest).toBeVisible();
    await dialog.getByRole("switch", { name: "Dwell to click" }).click();
    await expect(rest).toHaveCount(0);
    await dialog.getByRole("radio", { name: "One switch" }).click();
    await expect(time).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Change Key that moves on" })).toHaveCount(0);
    await dialog.getByRole("radio", { name: "Two switches" }).click();
    await expect(time).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Change Key that moves on" })).toBeVisible();
  });

  test("on a phone the list is the first screen and a section opens over it, with Back", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "All settings", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog.getByRole("heading", { name: "Look and text" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Voice input", exact: true }).click();
    await expect(dialog.getByRole("heading", { name: "Voice input" })).toBeVisible();
    await dialog.getByRole("button", { name: "Back" }).click();
    await expect(dialog.getByRole("navigation", { name: "Settings sections" })).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(389);
  });

  for (const theme of ["light", "dark", "high-contrast"]) {
    test(`passes axe in the ${theme} theme`, async ({ page }, testInfo) => {
      await page.addInitScript((t) => {
        localStorage.setItem("ablemath-settings", JSON.stringify({ state: { theme: t }, version: 9 }));
      }, theme);
      await openApp(page);
      for (const section of ["Look and text", "Voice input", "Keyboard", "Switches and dwell", "Privacy", "About"]) {
        await openSettings(page, section);
        await expectAccessible(page, testInfo, `settings-${theme}-${section}`);
        await page.keyboard.press("Escape");
      }
    });
  }
});
