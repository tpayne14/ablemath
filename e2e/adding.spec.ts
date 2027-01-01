import type { Page } from "@playwright/test";
import { boardObjects, chooseAdd, openAddMenu, openShell } from "./helpers";
import { expect, test } from "./test";

/** Putting things on the board (UI batch 4): what shows where it will go, where it lands, and what is said and shown. */

const teacher = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem("ablemath-settings", JSON.stringify({ state: { mode: "teacher" }, version: 26 })),
  );
const notice = (page: Page) => page.getByTestId("board-notice");
const PICTURE = {
  name: "shapes.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140"/></svg>',
  ),
};

/** Chooses a row of the + menu that asks for a file, and gives it one. */
async function addFile(page: Page, row: string, file: typeof PICTURE) {
  const search = await openAddMenu(page);
  await search.fill(row);
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("option", { name: row }).first().click(),
  ]);
  await chooser.setFiles(file);
}

/** What the drawing of the page's background covers on screen. */
const backdropBox = (page: Page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll(".mc-board [data-object-id]")]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    return {
      left: Math.min(...boxes.map((r) => r.left)),
      top: Math.min(...boxes.map((r) => r.top)),
      right: Math.max(...boxes.map((r) => r.right)),
      bottom: Math.max(...boxes.map((r) => r.bottom)),
    };
  });

test("a file that isn't a picture says so where it can be seen, until it is closed", async ({ page }) => {
  await openShell(page);
  await addFile(page, "Picture", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  await expect(page.getByRole("alert")).toHaveText("That file isn't a picture. Choose a PNG, JPEG, GIF or SVG.");
  await page.getByRole("button", { name: "Close this message" }).click();
  await expect(notice(page)).toHaveCount(0);
  expect(await boardObjects(page)).toHaveLength(0);
});

test("a worksheet that can't be read says why, and one that can opens whole, in the middle", async ({ page }) => {
  await teacher(page);
  await openShell(page);
  await addFile(page, "Worksheet", { name: "bad.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByRole("alert")).toHaveText(
    "That PDF couldn't be read. It may be damaged or locked with a password.",
  );
  await addFile(page, "Worksheet", PICTURE);
  // The good news takes the problem's place, and goes by itself.
  await expect(notice(page)).toContainText("Brought in the worksheet as a page");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect
    .poll(async () => {
      const box = await backdropBox(page);
      const middle = page.viewportSize()!.width / 2;
      return Math.abs((box.left + box.right) / 2 - middle) < 60 && box.top > 60;
    })
    .toBe(true);
  await expect(notice(page)).toHaveCount(0, { timeout: 8000 });
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
])
  test(`every template lands whole on the board at ${size.width} wide, clear of the bars`, async ({ page }) => {
    await page.setViewportSize(size);
    await teacher(page);
    await openShell(page);
    for (const name of ["Cornell notes", "Coordinate plane", "Frayer model"]) {
      await chooseAdd(page, `Template: ${name}`);
      await expect(notice(page)).toContainText(name);
      const dock = (await page.getByRole("navigation", { name: "Tools" }).boundingBox())!;
      const head = (await page.getByRole("button", { name: "Menu", exact: true }).boundingBox())!;
      await expect
        .poll(async () => {
          const box = await backdropBox(page);
          return (
            box.left >= 0 && box.right <= size.width && box.top >= head.y + head.height && box.bottom <= dock.y + 1
          );
        })
        .toBe(true);
      await page.keyboard.press("Control+z");
      await expect.poll(async () => (await boardObjects(page)).length).toBe(0);
    }
  });

test("the Frayer model's word in the middle covers none of its headings", async ({ page }) => {
  await teacher(page);
  await openShell(page);
  await chooseAdd(page, "Template: Frayer model");
  await expect(page.locator(".mc-board text", { hasText: /^Non-examples$/ })).toBeVisible();
  const clear = await page.evaluate(() => {
    const middle = [...document.querySelectorAll(".mc-board [data-object-id]")]
      .find((el) => el.textContent === "Word")!
      .getBoundingClientRect();
    const headings = ["Definition", "Characteristics", "Examples", "Non-examples"].map((words) =>
      [...document.querySelectorAll(".mc-board text")].find((t) => t.textContent === words)!.getBoundingClientRect(),
    );
    return headings.every(
      (r) => r.right <= middle.left || r.left >= middle.right || r.bottom <= middle.top || r.top >= middle.bottom,
    );
  });
  expect(clear).toBe(true);
});

test("an unlocked background has a button in sight that locks it again", async ({ page }) => {
  await teacher(page);
  await openShell(page);
  await chooseAdd(page, "Template: Graph paper");
  const banner = page.getByTestId("background-banner");
  await expect(banner).toHaveCount(0);
  await page.getByRole("button", { name: /^Pages/ }).click();
  await page.getByRole("menuitem", { name: "Unlock the background" }).click();
  await expect(banner).toContainText("The background is unlocked");
  await banner.getByRole("button", { name: "Lock it" }).click();
  await expect(banner).toHaveCount(0);
});

test("a placing tool shows what it will put under the pointer, and the same is drawn as it is dragged", async ({
  page,
}) => {
  await openShell(page);
  const ghost = page.locator(".mc-ghost");
  for (const [key, kind] of [
    ["k", "note"],
    ["f", "formula"],
    ["g", "graph"],
    ["n", "numberLine"],
    ["y", "geometry"],
    ["b", "table"],
  ] as const) {
    await page.keyboard.press(key);
    await page.mouse.move(500, 300);
    await page.mouse.move(510, 310);
    await expect(ghost).toHaveAttribute("data-ghost", kind);
    const box = (await ghost.boundingBox())!;
    expect(Math.hypot(box.x - 510, box.y - 310)).toBeLessThan(3);
  }
  // Off the board, over the dock, there is nothing to put.
  const dock = (await page.getByRole("button", { name: "Pen", exact: true }).boundingBox())!;
  await page.mouse.move(dock.x + 10, dock.y + 10);
  await expect(ghost).toHaveCount(0);
  // Dragged: the note's own card, to the size drawn.
  await page.keyboard.press("k");
  await page.mouse.move(500, 300);
  await page.mouse.down();
  await page.mouse.move(700, 420, { steps: 4 });
  await expect(ghost).toHaveCount(1);
  const drawn = (await ghost.boundingBox())!;
  expect([Math.round(drawn.width), Math.round(drawn.height)]).toEqual([200, 120]);
  await page.mouse.up();
  await expect(ghost).toHaveCount(0);
  await expect.poll(async () => (await boardObjects(page)).map((o) => o.type)).toEqual(["note"]);
});

test("nothing covers a sticky note while it is typed on, and a click anywhere on it keeps typing", async ({ page }) => {
  await openShell(page);
  await page.keyboard.press("k");
  await page.mouse.click(500, 250);
  const field = page.locator('.mc-text-editor[data-kind="note"]');
  await expect(field).toBeFocused();
  await page.keyboard.type("Show each step");
  const card = (await page.locator('.mc-objects [data-part="card"]').boundingBox())!;
  const bar = page.getByTestId("context-bar");
  await expect(bar).toBeVisible();
  await expect
    .poll(async () => {
      const b = (await bar.boundingBox())!;
      return b.y >= card.y + card.height || b.y + b.height <= card.y;
    })
    .toBe(true);
  await page.mouse.click(card.x + card.width / 2, card.y + card.height - 30);
  await expect(field).toBeFocused();
  await page.keyboard.type(" now");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await boardObjects(page))[0]).toMatchObject({ text: "Show each step now" });
});

test("a formula typed in text can be read in the dark theme", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("ablemath-settings", JSON.stringify({ state: { theme: "dark" }, version: 26 })),
  );
  await openShell(page);
  await page.keyboard.press("t");
  await page.mouse.click(500, 300);
  await page.keyboard.type("Solve ");
  await page.keyboard.press("Alt+=");
  await expect(page.locator(".mc-inline-math-editor math-field")).toBeFocused();
  // The field and its highlight are turned over together, so dark ink on a light ground comes out light on dark.
  const [ink, ground] = await page.locator(".mc-inline-math-editor").evaluate((el) => {
    const light = (color: string) => {
      const [r = 0, g = 0, b = 0] = (color.match(/[\d.]+/g) ?? []).map(Number);
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    };
    return [light(getComputedStyle(el).color), light(getComputedStyle(el).backgroundColor)];
  });
  expect(ink).toBeLessThan(0.2);
  expect(ground).toBeGreaterThan(0.8);
});

test("a file held over the board shows where it goes", async ({ page }) => {
  await openShell(page);
  const over = (kind: string) =>
    page.evaluate((kind) => {
      const dt = new DataTransfer();
      dt.items.add(new File(["x"], "notes.txt", { type: "text/plain" }));
      document
        .querySelector(".mc-board")!
        .dispatchEvent(
          new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: 600, clientY: 400 }),
        );
    }, kind);
  await over("dragenter");
  await expect(page.getByTestId("drop-zone")).toBeVisible();
  await over("dragleave");
  await expect(page.getByTestId("drop-zone")).toHaveCount(0);
  await over("dragover");
  await over("drop");
  await expect(page.getByTestId("drop-zone")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveText("Only pictures can be dropped on the board.");
});

test("a word can go from the glossary onto the board", async ({ page }) => {
  await openShell(page);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Glossary", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Glossary" });
  await dialog.getByRole("textbox", { name: "Find a word" }).fill("slope");
  await dialog.getByRole("button", { name: "Add to the board" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => await boardObjects(page)).toMatchObject([{ type: "glossaryCard", term: "slope" }]);
});
