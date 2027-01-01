import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import {
  addSystem,
  addWithFile,
  addWithKeyboard,
  boardElement,
  boardObjects,
  focusBoard,
  openApp,
  selectedIds,
} from "./helpers";

/**
 * Every context bar keeps one order with a line between its groups (docs/design-system.md, "The contextual bar's
 * order"), color settings side by side, and every kind of object has the box-and-arrow that opens its details.
 */

const KINDS = [
  "Text",
  "Sticky note",
  "Equation",
  "System of equations",
  "Graph",
  "Number line",
  "Table",
  "Algebra tiles",
  "Grid math",
  "Calculator",
  "Geometry",
  "Rectangle",
  "Oval",
  "Diamond",
  "Line",
  "Arrow",
  "Frame",
  "Glossary card",
  "Picture",
  "Drawing",
];

const PICTURE = {
  name: "dot.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAL0lEQVR4nO3OMQEAAAjDMMC/56EB3qmBnqRVsrsBAAAAAAAAAAAAAAAAAAAA4G0BwPMBPwqp3FUAAAAASUVORK5CYII=",
    "base64",
  ),
};

async function make(page: Page, kind: string) {
  if (kind === "Picture") await addWithFile(page, "Picture", PICTURE);
  else if (kind === "Drawing") {
    await focusBoard(page);
    await page.keyboard.press("p");
    await page.mouse.move(100, 400);
    await page.mouse.down();
    await page.mouse.move(200, 460, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.press("v");
  } else if (kind === "Text" || kind === "Sticky note") await addWithKeyboard(page, { kind, text: "Hello" });
  else if (kind === "Equation" || kind === "Graph" || kind === "Number line")
    await addWithKeyboard(page, { kind, latex: kind === "Number line" ? "x>2" : "y=x" });
  else if (kind === "System of equations") await addSystem(page, "y=x", "y=2");
  else if (kind === "Geometry") {
    await focusBoard(page);
    await page.keyboard.press("y");
    await page.keyboard.press("Enter");
    await page.locator('[data-geometry-tool="triangle"]').focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Done", exact: true }).click();
  } else if (kind === "Algebra tiles") {
    await addWithKeyboard(page, { kind });
    // They may open their own mode: leave it, the object stays selected.
    const done = page.getByRole("button", { name: "Done", exact: true });
    if (await done.isVisible()) await done.click();
  } else if (kind === "Glossary card") {
    await addWithKeyboard(page, { kind });
    const first = page.getByRole("dialog").getByRole("option").first();
    if (await first.isVisible()) await first.click();
  } else await addWithKeyboard(page, { kind });
  await expect.poll(() => boardObjects(page).then((all) => all.length), "made").toBe(1);
  // A new grid opens for writing: out of it, as the details button hides while writing.
  if (kind === "Grid math") {
    await page.keyboard.type("x");
    await page.keyboard.press("Escape");
  }
  // Chosen (Select all, if making it didn't leave it chosen).
  if ((await selectedIds(page)).length !== 1) {
    await boardElement(page).focus();
    await page.keyboard.press("ControlOrMeta+a");
  }
  await expect.poll(() => selectedIds(page).then((ids) => ids.length)).toBe(1);
  await expect(page.getByTestId("context-bar"), "bar").toBeVisible();
}

/** What the bar shows, in the order it is drawn: each button's name, and "|" for each group line. */
const barOrder = (page: Page) =>
  page
    .getByTestId("context-bar")
    .evaluate((bar) =>
      [...bar.querySelectorAll<HTMLElement>("button, [role=separator]")]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) =>
          el.getAttribute("role") === "separator" ? "|" : (el.getAttribute("aria-label") ?? el.textContent!.trim()),
        ),
    );

const COLOR = /^(Color: |Text color: |Note color: |Fill$)/;

function checkOrder(order: string[]) {
  const text = order.join(" ");
  expect(text.startsWith("|"), text).toBe(false);
  expect(text.endsWith("|"), text).toBe(false);
  expect(text, text).not.toContain("| |");
  expect(order.at(-1), text).toBe("Delete");
  expect(order.at(-2), text).toBe("|");
  const colors = order.flatMap((name, i) => (COLOR.test(name) ? [i] : []));
  if (colors.length) expect(colors.at(-1)! - colors[0]!, text).toBe(colors.length - 1);
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test.describe(`context bar groups at ${size.width}×${size.height}`, () => {
    test.use({ viewport: size });
    for (const kind of KINDS) {
      test(`${kind}: groups in order, colors together, and the details button`, async ({ page }) => {
        await openApp(page);
        await make(page, kind);
        checkOrder(await barOrder(page));
        const opener = page.getByTestId("link-icon");
        await expect(opener).toBeVisible();
        const box = (await opener.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await opener.click();
        await expect(page.locator("#board-panel").getByRole("tab", { name: "Details" })).toHaveAttribute(
          "aria-selected",
          "true",
        );
        await expect(opener).toHaveCount(0);
      });
    }
  });
}

test("a sticky note's color buttons are side by side, and at 200% text no line ends a wrapped row", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const key = "ablemath-settings";
    const saved = JSON.parse(localStorage.getItem(key) ?? '{"state":{},"version":6}');
    saved.state = { ...saved.state, textScale: 2 };
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await make(page, "Sticky note");
  const order = await barOrder(page);
  checkOrder(order);
  const at = order.findIndex((n) => n.startsWith("Text color: "));
  expect(order[at + 1]).toMatch(/^Note color: /);
  // A line that is seen always has a button beside it on each side, on its own row.
  const stranded = await page.getByTestId("context-bar").evaluate((bar) => {
    const shown = [...bar.querySelectorAll<HTMLElement>("button")].map((b) => b.getBoundingClientRect());
    return [...bar.querySelectorAll<HTMLElement>("[role=separator]")]
      .filter((line) => getComputedStyle(line).opacity !== "0")
      .filter((line) => {
        const r = line.getBoundingClientRect();
        const row = shown.filter((b) => b.top < r.bottom && b.bottom > r.top);
        return !row.some((b) => b.right <= r.left + 1) || !row.some((b) => b.left >= r.right - 1);
      }).length;
  });
  expect(stranded).toBe(0);
});

test("two notes keep their color buttons side by side", async ({ page }) => {
  await openApp(page);
  await addWithKeyboard(page, { kind: "Sticky note", x: 100, y: 200 });
  await addWithKeyboard(page, { kind: "Sticky note", x: 500, y: 200 });
  await boardElement(page).focus();
  await page.keyboard.press("ControlOrMeta+a");
  await expect.poll(() => selectedIds(page).then((ids) => ids.length)).toBe(2);
  expect(await boardObjects(page)).toHaveLength(2);
  const order = await barOrder(page);
  checkOrder(order);
  expect(order[order.findIndex((n) => n.startsWith("Text color: ")) + 1]).toMatch(/^Note color: /);
  // No details button for several objects at once (More > Details is there).
  await expect(page.getByTestId("link-icon")).toHaveCount(0);
});
