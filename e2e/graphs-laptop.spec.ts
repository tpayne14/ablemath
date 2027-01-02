import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { addWithKeyboard, boardObjects, focusBoard, mathOnBoard, openApp, openDetails, openShell } from "./helpers";

/**
 * Graphs at the size they are mostly used, a small laptop (1366 by 650 inside the browser), and on a phone: nothing
 * covers the graph, everything is on the screen, and it is big enough to use (the UI overhaul, batch 6).
 */

const LAPTOP = { width: 1366, height: 650 };
const PHONE = { width: 390, height: 844 };

type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator): Promise<Box> => (await l.boundingBox())!;
const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) + 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y) + 0.5;
const onScreen = (a: Box, size: { width: number; height: number }) =>
  a.x >= 0 && a.y >= 0 && a.x + a.width <= size.width && a.y + a.height <= size.height;

/** Waits until a thing has stopped moving (the board glides to what is opened). */
async function still(l: Locator) {
  let was = "";
  await expect
    .poll(
      async () => {
        const now = JSON.stringify(await l.boundingBox());
        const same = now === was;
        was = now;
        return same;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

const PIECES = {
  plotPoints: [
    { id: "p1", name: "A", x: 2, y: 3 },
    { id: "p2", name: "B", x: -8, y: 9 },
  ],
  plotLines: [
    { id: "l1", kind: "line", a: { x: 0, y: 1 }, b: { x: 2, y: 5 }, dashed: false, color: "#1971c2" },
    { id: "l2", kind: "segment", a: { x: -6, y: -4 }, b: { x: 3, y: -6 }, dashed: true, color: "#e03131", bOpen: true },
  ],
};

/** A graph put on the board and selected, with whatever else it has. */
async function addGraph(page: Page, functions: string[], more: Record<string, unknown> = {}) {
  await page.evaluate(
    ({ functions, more }) => {
      const { workspace } = (window as unknown as { __ablemath: { workspace: WorkspaceHook } }).__ablemath;
      const graph = workspace.actions.addGraph({ position: { x: 380, y: 130 }, functions });
      if (Object.keys(more).length) workspace.actions.update(graph.id, more);
      workspace.store.getState().select([graph.id]);
    },
    { functions, more },
  );
  await expect(mathOnBoard(page)).toBeVisible();
}
interface WorkspaceHook {
  actions: {
    addGraph(g: { position: { x: number; y: number }; functions: string[] }): { id: string };
    update(id: string, patch: Record<string, unknown>): void;
  };
  store: { getState(): { select(ids: string[]): void } };
}

/** Interactive graphing on the selected graph, once the board has zoomed to it. */
async function openGraphing(page: Page) {
  await focusBoard(page);
  await page.keyboard.press("i");
  await expect(page.getByTestId("interactive-graphing")).toBeVisible();
  // The graph drawn over the board's shows once the board has zoomed to it.
  await expect
    .poll(() => page.getByTestId("graphing-card").evaluate((el) => getComputedStyle(el.parentElement!).opacity))
    .toBe("1");
  await still(page.getByTestId("graphing-card"));
}

/** Where a place on the graph is on screen, in Interactive graphing (the view from -10 to 10 each way). */
async function at(page: Page, x: number, y: number) {
  const plot = await box(page.getByTestId("graphing-plot"));
  return { x: plot.x + ((x + 10) / 20) * plot.width, y: plot.y + ((10 - y) / 20) * plot.height };
}

test.describe("graphs on a laptop", () => {
  test.use({ viewport: LAPTOP });

  test("a new graph is drawn in its place as its function is typed, with nothing over it", async ({ page }) => {
    await openShell(page);
    await page.getByRole("button", { name: "Graph", exact: true }).click();
    await page.mouse.click(420, 150);
    const field = page.getByTestId("inline-math");
    await expect(field).toBeFocused();
    const preview = page.getByTestId("new-graph-preview");
    await expect(preview).toBeVisible();
    const empty = await preview.innerHTML();
    await page.keyboard.type("y=2x+1");
    await expect.poll(() => preview.innerHTML()).not.toBe(empty);
    const drawn = await box(preview);
    expect(overlap(await box(field), drawn)).toBe(false);
    const bar = await box(page.getByRole("toolbar", { name: "Formula" }));
    expect(overlap(bar, drawn)).toBe(false);
    expect(onScreen(bar, LAPTOP)).toBe(true);
    // Done puts the graph itself in just that place.
    await page.keyboard.press("Enter");
    await expect(preview).toHaveCount(0);
    const graph = await box(mathOnBoard(page));
    for (const side of ["x", "y", "width", "height"] as const)
      expect(Math.abs(graph[side] - drawn[side]), side).toBeLessThan(2);
  });

  test("the editor beside a graph has wide fields, is all on screen and leaves the graph clear", async ({ page }) => {
    await openShell(page);
    await addGraph(page, ["y=mx+b", "y<2x+1", "y=x^2", "y=3", "y=-x"]);
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("graph-edit");
    await expect(panel).toBeVisible();
    await still(mathOnBoard(page));
    const p = await box(panel);
    expect(onScreen(p, LAPTOP)).toBe(true);
    expect(overlap(p, await box(mathOnBoard(page)))).toBe(false);
    expect(overlap(p, await box(page.getByRole("navigation", { name: "Tools" })))).toBe(false);
    for (const field of await panel.getByTestId("graph-function").all())
      expect((await box(field)).width).toBeGreaterThan(200);
    // More rows than fit scroll inside it: the buttons under them stay in reach.
    await expect(panel.getByRole("button", { name: "Listen" })).toBeInViewport({ ratio: 1 });
  });

  test("the sliders on the graph and in its editor are the same ones while it is edited", async ({ page }) => {
    await openShell(page);
    await addGraph(page, ["y=mx+b"]);
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("graph-edit");
    const onGraph = mathOnBoard(page).locator('input[data-parameter="m"]');
    await expect(onGraph).toBeVisible();
    await onGraph.fill("4");
    await expect(panel.getByRole("slider", { name: /^m\b/ })).toHaveValue("4");
    await panel.getByRole("slider", { name: /^m\b/ }).fill("-2");
    await expect(onGraph).toHaveValue("-2");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    const saved = (await boardObjects(page)).find((o) => o.type === "graph")!;
    expect("parameters" in saved && saved.parameters.find((q) => q.name === "m")?.value).toBe(-2);
  });

  test("its Details fit the panel's width, and a slider's range is behind one button", async ({ page }) => {
    await openApp(page);
    await addGraph(page, ["y=mx+b"], PIECES);
    await openDetails(page);
    const details = page.locator("#board-panel");
    await expect(details.getByRole("spinbutton", { name: /^Lowest/ })).toHaveCount(0);
    await details.getByRole("button", { name: "Range of m" }).click();
    await expect(details.getByRole("spinbutton", { name: /^Lowest/ })).toHaveCount(1);
    const wide = await details.evaluate((panel) => {
      const edge = panel.getBoundingClientRect().right;
      return [...panel.querySelectorAll("button, input, math-field")]
        .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > edge)
        .map((el) => el.getAttribute("aria-label") ?? el.id);
    });
    expect(wide).toEqual([]);
  });

  test("Details of a graph with its equations shown isn't a button over one of them", async ({ page }) => {
    await openShell(page);
    await addGraph(page, ["y=2x+1", "y=x^2"]);
    await page.getByTestId("context-bar").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: "Show equations" }).click();
    const button = page.getByRole("button", { name: "Details of Graph 1" });
    await expect(button).toBeVisible();
    await expect(page.locator("[data-function-label]")).toHaveCount(2);
    await still(button);
    for (const label of await page.locator("[data-function-label]").all())
      expect(overlap(await box(button), await box(label))).toBe(false);
  });

  test("Interactive graphing gives the graph most of the height, and opens with no tooltip over it", async ({
    page,
  }) => {
    await openShell(page);
    await addGraph(page, ["y=mx+b"]);
    await openGraphing(page);
    const card = await box(page.getByTestId("graphing-card"));
    expect(card.height).toBeGreaterThan(LAPTOP.height * 0.64);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    // The Sliders panel is beside it: the graph is in the middle, and doesn't move when the panel goes.
    expect(Math.abs(card.x + card.width / 2 - LAPTOP.width / 2)).toBeLessThan(2);
    expect(overlap(card, await box(page.getByTestId("graph-sliders").last()))).toBe(false);
    await page.getByRole("button", { name: "Sliders", exact: true }).click();
    await still(page.getByTestId("graphing-card"));
    expect(await box(page.getByTestId("graphing-card"))).toEqual(card);
    // What is said at the top is on one line.
    expect((await box(page.getByTestId("mode-hint-strip"))).height).toBeLessThan(36);
  });

  test("a piece's options open beside the graph, never over it, each end named", async ({ page }) => {
    await openShell(page);
    await addGraph(page, [], PIECES);
    await openGraphing(page);
    const card = await box(page.getByTestId("graphing-card"));
    const menu = page.getByTestId("piece-menu");
    for (const [x, y, name] of [
      [2, 3, "Point A"],
      [-8, 9, "Point B"],
      [-4, -7, "Line 1"],
      [-6, -4, "Segment 1"],
    ] as const) {
      const spot = await at(page, x, y);
      await page.mouse.click(spot.x, spot.y);
      await expect(page.getByRole("toolbar", { name: `${name} options` })).toBeVisible();
      await expect(menu).toHaveAttribute("data-form", "panel");
      const m = await box(menu);
      expect(overlap(m, card), name).toBe(false);
      expect(onScreen(m, LAPTOP), name).toBe(true);
      expect(overlap(m, await box(page.getByRole("navigation", { name: "Graphing tools" }))), name).toBe(false);
    }
    await expect(menu.getByText("(-6, -4)", { exact: true })).toBeVisible();
    await expect(menu.getByText("(3, -6)", { exact: true })).toBeVisible();
  });

  test("on a number line they open under it, clear of its numbers", async ({ page }) => {
    await openShell(page);
    await addWithKeyboard(page, { kind: "Number line", latex: "x>3", x: 300, y: 200 });
    await page.evaluate(() => {
      const { workspace } = (window as unknown as { __ablemath: { workspace: PieceHook } }).__ablemath;
      const graph = Object.values(workspace.store.getState().doc.objects).find((o) => o.type === "graph")!;
      const numberLinePieces = [
        { id: "s", kind: "segment", from: 1, to: 4, fromOpen: true, toOpen: false, color: "#e03131" },
      ];
      workspace.actions.update(graph.id, { numberLinePieces });
      workspace.store.getState().select([graph.id]);
    });
    interface PieceHook {
      actions: { update(id: string, patch: Record<string, unknown>): void };
      store: {
        getState(): { doc: { objects: Record<string, { id: string; type: string }> }; select(ids: string[]): void };
      };
    }
    await openGraphing(page);
    await page.locator('[data-handle][data-part="from"]').click();
    const menu = page.getByRole("toolbar", { name: "Segment 1 options" });
    await expect(menu).toBeVisible();
    const m = await box(menu);
    for (const number of await page.getByTestId("graphing-card").locator("text").all())
      expect(overlap(m, await box(number))).toBe(false);
    await expect(menu.getByText("Left end", { exact: true })).toBeVisible();
    await expect(menu.getByText("Right end", { exact: true })).toBeVisible();
  });

  test("dragging a piece, the tools say where to drop it to remove it", async ({ page }) => {
    await openShell(page);
    await addGraph(page, [], PIECES);
    await openGraphing(page);
    const from = await at(page, 2, 3);
    await expect(page.getByTestId("mode-drop")).toHaveCount(0);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    const to = await at(page, 5, -3);
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await expect(page.getByTestId("mode-drop")).toHaveText("Drop here to remove");
    const dock = await box(page.getByRole("navigation", { name: "Graphing tools" }));
    await page.mouse.move(dock.x + dock.width / 2, dock.y + dock.height / 2, { steps: 6 });
    await expect(page.getByTestId("mode-drop")).toHaveText("Let go to remove it");
    await page.mouse.up();
    await expect(page.getByTestId("mode-drop")).toHaveCount(0);
    await expect(page.locator('[data-handle][data-piece="p1"]')).toHaveCount(0);
  });
});

test.describe("placing a graph anywhere on a laptop's board", () => {
  test.use({ viewport: LAPTOP });

  for (const y of [90, 125, 160, 190, 220, 300, 420])
    test(`clicked ${y} px down, its buttons are on screen and not over the plot`, async ({ page }) => {
      await openShell(page);
      await page.getByRole("button", { name: "Graph", exact: true }).click();
      await page.mouse.click(420, y);
      await expect(page.getByTestId("inline-math")).toBeFocused();
      const preview = page.getByTestId("new-graph-preview");
      await still(preview);
      const bar = await box(page.getByRole("toolbar", { name: "Formula" }));
      expect(onScreen(bar, LAPTOP)).toBe(true);
      expect(overlap(bar, await box(preview))).toBe(false);
      // The field too, wherever there is a line's room over the graph.
      if (y >= 125) expect(overlap(await box(page.getByTestId("inline-math")), await box(preview))).toBe(false);
    });
});

test.describe("graphs on a phone", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test("a graph tapped near the edge is all on the screen, with what it takes to type it", async ({ page }) => {
    await openShell(page);
    await page.getByRole("button", { name: "Graph", exact: true }).click();
    await page.touchscreen.tap(300, 260);
    const preview = page.getByTestId("new-graph-preview");
    await expect(preview).toBeVisible();
    await still(preview);
    const drawn = await box(preview);
    expect(drawn.x).toBeGreaterThanOrEqual(0);
    expect(drawn.x + drawn.width).toBeLessThanOrEqual(PHONE.width);
    const bar = page.getByRole("toolbar", { name: "Formula" });
    expect(onScreen(await box(bar), PHONE)).toBe(true);
    await bar.getByRole("button", { name: "Done" }).click();
    await expect(preview).toHaveCount(0);
    const made = await box(mathOnBoard(page));
    expect(Math.abs(made.x - drawn.x)).toBeLessThan(2);
    expect(Math.abs(made.width - drawn.width)).toBeLessThan(2);
  });

  test("the graph fills what its editor leaves, and the board goes back after", async ({ page }) => {
    await openShell(page);
    await addGraph(page, ["y=mx+b", "y<2x+1", "y=x^2"]);
    const before = await box(mathOnBoard(page));
    await focusBoard(page);
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("graph-edit");
    await expect(panel).toBeVisible();
    await still(mathOnBoard(page));
    const graph = await box(mathOnBoard(page));
    const p = await box(panel);
    expect(overlap(graph, p)).toBe(false);
    expect(onScreen(p, PHONE)).toBe(true);
    expect(onScreen(graph, PHONE)).toBe(true);
    // Big enough to read: at least half as tall as it is at 100%.
    expect(graph.height).toBeGreaterThan(200);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await still(mathOnBoard(page));
    const after = await box(mathOnBoard(page));
    expect(Math.abs(after.x - before.x)).toBeLessThan(2);
    expect(Math.abs(after.width - before.width)).toBeLessThan(2);
  });
});
