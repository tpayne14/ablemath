import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { expectAccessible, fakeRecognition, focusBoard, openShell, say } from "./helpers";
import { choose, chooseInParts, kindOf, labelText } from "./scan";

/**
 * The ways in that lie over every screen, at the size the app is mostly used, a small laptop (1366 by 650 inside the
 * browser): the scanning panel, the rings, the big keyboard, what the mic heard and the shortcuts list, each whole, in
 * sight, and over nothing that is being worked on (the UI overhaul, batch 9).
 */

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) + 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) + 0.5;

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };
const panel = (page: Page) => page.getByTestId("scan-panel");
const ring = (page: Page) => page.locator(".mc-scan-ring");

/** Settings as the app would have saved them, before the page loads. */
const seedSettings = (page: Page, state: Record<string, unknown>) =>
  page.addInitScript(
    (values) => localStorage.setItem("ablemath-settings", JSON.stringify({ state: values, version: 26 })),
    state,
  );

interface Hook {
  actions: {
    addEquation(e: { latex: string; position: { x: number; y: number } }): { id: string };
    addGraph(g: { functions: string[]; position: { x: number; y: number } }): { id: string };
  };
  store: { getState(): { select(ids: string[]): void } };
}
/** An equation or a graph in the middle of the board, selected. */
async function add(page: Page, what: "equation" | "graph") {
  await page.evaluate((what) => {
    const { workspace } = (window as unknown as { __ablemath: { workspace: Hook } }).__ablemath;
    const position = { x: 120, y: 160 };
    const made =
      what === "equation"
        ? workspace.actions.addEquation({ latex: "2x+3=7", position })
        : workspace.actions.addGraph({ functions: ["y=2x+1"], position });
    workspace.store.getState().select([made.id]);
  }, what);
}
/** Whether what is at the middle of an element is that element: nothing is drawn over it. */
const onTop = (l: Locator) =>
  l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return Boolean(at && (el === at || el.contains(at) || at.contains(el)));
  });

test.describe("switch scanning on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("the panel is at the end of the top row, clear of the work, and never changes size", async ({
    page,
  }, testInfo) => {
    await seedSettings(page, { scanning: "two" });
    await openShell(page);
    await add(page, "equation");
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const row = await box(page.locator("header[data-canvas-bar=top]"));
    const first = await box(panel(page));
    expect(first.y).toBeGreaterThanOrEqual(0);
    expect(first.y + first.height).toBeLessThanOrEqual(row.y + row.height + 2);
    expect(overlap(first, row)).toBe(false);
    expect(overlap(first, await box(page.getByRole("button", { name: "Settings", exact: true })))).toBe(false);
    // The hint keeps clear of it too.
    const hint = page.getByTestId("key-hint").locator("span").filter({ visible: true }).last();
    expect(overlap(first, await box(hint))).toBe(false);
    // Round the top level and into the dock: the panel stays just where it is.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Space");
      expect(await box(panel(page))).toEqual(first);
    }
    await choose(page, "Dock");
    expect(await labelText(page)).toBe("Select, Move");
    expect(await kindOf(page)).toBe("group");
    expect(await box(panel(page))).toEqual(first);
    await expectAccessible(page, testInfo, "the scanning panel on a laptop");
  });

  test("a part with one thing in it is that thing: Add object is two choices away", async ({ page }) => {
    await seedSettings(page, { scanning: "two" });
    await openShell(page);
    await focusBoard(page);
    await page.keyboard.press("Enter");
    await choose(page, "Dock", "Add object");
    const search = page.getByRole("combobox", { name: "Search what to add" });
    await expect(search).toBeVisible();
    // The menu reaches up to the panel's place: the panel stands beside it, in sight, while it is open.
    const menu = page.locator(":popover-open:not(.mc-raised)");
    await expect.poll(async () => overlap(await box(panel(page)), await box(menu))).toBe(false);
    await expect.poll(() => onTop(panel(page))).toBe(true);
  });

  test("in a mode the panel is in the same place, and over a dialog it is under the dialog", async ({ page }) => {
    await seedSettings(page, { scanning: "two" });
    await openShell(page);
    await add(page, "graph");
    await focusBoard(page);
    await page.keyboard.press("i");
    await expect(page.getByTestId("interactive-graphing")).toBeVisible();
    await page.keyboard.press("Enter");
    const plot = page.getByTestId("graphing-plot");
    await expect.poll(async () => overlap(await box(panel(page)), await box(plot))).toBe(false);
    await expect.poll(() => onTop(panel(page))).toBe(true);
    expect((await box(panel(page))).y).toBeLessThan(60);
    await choose(page, /^(?:Interactive graphing|Graph)/);
    await chooseInParts(page, "Done");
    await expect(page.getByTestId("interactive-graphing")).toBeHidden();

    await focusBoard(page);
    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Space");
    await expect.poll(async () => overlap(await box(panel(page)), await box(dialog))).toBe(false);
    const at = await box(panel(page));
    expect(at.y + at.height).toBeLessThanOrEqual(LAPTOP.height);
    // The ring is drawn over the dialog, not behind it.
    await expect(ring(page)).toBeVisible();
    expect(await ring(page).evaluate((el) => el.matches(":popover-open"))).toBe(true);
    await choose(page, "Keyboard shortcuts");
    await chooseInParts(page, /^Close/);
    await expect(dialog).toBeHidden();
  });

  test("while math is typed, the editor's own bar is what is scanned, and nothing else is put beside it", async ({
    page,
  }) => {
    await seedSettings(page, { scanning: "two" });
    await openShell(page);
    await add(page, "equation");
    await focusBoard(page);
    await page.keyboard.press("Enter");
    await choose(page, "Equation tools");
    await chooseInParts(page, "Edit");
    const field = page.getByTestId("inline-math");
    await expect(field).toBeFocused();
    await expect.poll(() => labelText(page)).toBe("Done typing");
    await expect(page.getByTestId("typing-panel")).toHaveCount(0);
    await expect(page.getByTestId("key-hint")).toContainText("Alt Enter to choose");
    // A fraction from the bar: round to the rest of it, and in.
    const seen: string[] = [];
    for (let i = 0; i < 4 && (await labelText(page)) !== "Formula"; i++) {
      seen.push(await labelText(page));
      await page.keyboard.press("Alt+Space");
      await expect.poll(() => labelText(page)).not.toBe(seen.at(-1));
    }
    expect(seen).toEqual(["Done typing", "Keyboard"]);
    await page.keyboard.press("Alt+Enter");
    await expect.poll(() => labelText(page)).toMatch(/fraction$/i);
    await page.keyboard.press("Alt+Enter");
    await expect.poll(() => field.evaluate((f) => (f as unknown as { value: string }).value)).toContain("frac");
  });
});

test.describe("dwell on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("the ring over a dialog's button is drawn over the dialog", async ({ page }) => {
    await seedSettings(page, { dwell: true, dwellMs: 3000 });
    await openShell(page);
    await focusBoard(page);
    await page.keyboard.press("?");
    const close = page.getByRole("dialog").getByRole("button", { name: /^Close/ });
    const at = await box(close);
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    const dwell = page.getByTestId("dwell-ring");
    await expect(dwell).toBeVisible();
    expect(await dwell.evaluate((el) => el.matches(":popover-open"))).toBe(true);
    const r = await box(dwell);
    expect(Math.abs(r.x - at.x) + Math.abs(r.y - at.y)).toBeLessThan(2);
  });
});

test.describe("the big keyboard while solving, on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("every key is in sight, in under half the window, with the steps beside the tabs", async ({ page }) => {
    await seedSettings(page, { mathKeyboard: "big" });
    await openShell(page);
    await add(page, "equation");
    await page.getByTestId("context-bar").getByRole("button", { name: "Step by step" }).click();
    await page.getByTestId("solve-bar").getByRole("button", { name: "Math keyboard" }).click();
    const keyboard = page.getByTestId("big-keyboard");
    await expect(keyboard).toBeVisible();
    expect(await keyboard.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
    expect((await box(keyboard)).height).toBeLessThanOrEqual(LAPTOP.height * 0.45 + 1);
    const step = keyboard.getByRole("button", { name: "Subtract from both sides" });
    const tab = keyboard.getByRole("button", { name: /^ABC/ });
    expect(Math.abs((await box(step)).y - (await box(tab)).y)).toBeLessThan(2);
    // No key's words are cut off.
    const cut = await keyboard
      .getByRole("group", { name: "Step by step keys" })
      .getByRole("button")
      .evaluateAll(
        (all) => all.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).length,
      );
    expect(cut).toBe(0);
  });
});

test.describe("voice on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("in a mode, what the mic hears is in the hint's place, never over the graph", async ({ page }) => {
    await fakeRecognition(page);
    await openShell(page);
    await add(page, "graph");
    await focusBoard(page);
    await page.keyboard.press("i");
    const plot = page.getByTestId("graphing-plot");
    await expect(plot).toBeVisible();
    await page.keyboard.down("Shift");
    await page.keyboard.down("Space");
    const strip = page.getByTestId("interactive-graphing").getByTestId("voice-strip");
    await expect(strip).toBeVisible();
    await expect.poll(async () => overlap(await box(strip), await box(plot))).toBe(false);
    expect((await box(strip)).y).toBeLessThan(60);
    await say(page, "zoom in");
    await page.keyboard.up("Space");
    await page.keyboard.up("Shift");
    // A mode's button, by its name: the graph is zoomed in.
    await expect(strip.getByTestId("voice-message")).toHaveText("Zoom in");
    await expect(
      page.getByTestId("interactive-graphing").getByRole("button", { name: /^Reset zoom, currently (?!100%)/ }),
    ).toBeVisible();
  });

  test("“plus 3” after math already written keeps its plus", async ({ page }) => {
    await fakeRecognition(page);
    await openShell(page);
    await add(page, "equation");
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const field = page.getByTestId("inline-math");
    await expect(field).toBeFocused();
    for (const words of ["plus 3", "over 2"]) {
      await page.keyboard.down("Shift");
      await page.keyboard.down("Space");
      await say(page, words);
      await page.keyboard.up("Space");
      await page.keyboard.up("Shift");
      await expect(page.getByTestId("mic").last()).toHaveAttribute("aria-pressed", "false");
    }
    await expect
      .poll(() => field.evaluate((f) => (f as unknown as { value: string }).value))
      .toMatch(/^2x\+3=7\+\\frac(?:32|\{3\}\{2\})$/);
  });

  test("a long phrase stays on one line in the command field, and what was done is whole", async ({ page }) => {
    await fakeRecognition(page);
    await openShell(page);
    await focusBoard(page);
    await page.keyboard.down("Shift");
    await page.keyboard.down("Space");
    await say(page, "remember to show every single step of the work in this problem");
    await page.keyboard.up("Space");
    await page.keyboard.up("Shift");
    const message = page.getByTestId("voice-message");
    await expect(message).toBeVisible();
    const strip = await box(page.getByTestId("voice-strip"));
    const m = await box(message);
    expect(m.height).toBeLessThan(30);
    expect(m.x + m.width).toBeLessThanOrEqual(strip.x + strip.width);
  });
});

test.describe("the shortcuts list on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("no row runs into its keys, and a search leaves no empty column", async ({ page }) => {
    await openShell(page);
    await focusBoard(page);
    await page.keyboard.press("?");
    const list = page.getByTestId("key-list");
    await expect(list).toBeVisible();
    const clash = await list.locator("dl > div").evaluateAll(
      (rows) =>
        rows.filter((row) => {
          const [what, keys] = [row.querySelector("dt")!, row.querySelector("dd")!].map((e) =>
            e.getBoundingClientRect(),
          );
          return what!.right > keys!.left + 1 || what!.height > 72;
        }).length,
    );
    expect(clash).toBe(0);
    await page.getByLabel("Find a shortcut").fill("redo");
    await expect(list.getByRole("heading")).toHaveText(["Everywhere"]);
  });
});

test.describe("switch scanning on a phone", () => {
  test.use({ viewport: PHONE });

  test("the panel is under the top row, whole, and a dialog ends above it", async ({ page }) => {
    await seedSettings(page, { scanning: "two" });
    await openShell(page);
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const at = await box(panel(page));
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(PHONE.width);
    expect(overlap(at, await box(page.locator("header[data-canvas-bar=top]")))).toBe(false);
    await focusBoard(page);
    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect.poll(async () => overlap(await box(panel(page)), await box(dialog))).toBe(false);
  });
});
