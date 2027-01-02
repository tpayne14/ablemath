import type { Locator, Page } from "@playwright/test";
import { boardPanel, chooseAdd, openApp, openDetails } from "./helpers";
import { expect, test } from "./test";

/**
 * The math editors (UI batch 5): a formula, a system, the calculator, a table and grid math are typed in with the same
 * bar under them, which is always whole and on the screen with Done in the same place, on a phone too.
 */

const PHONE = { width: 390, height: 844 };

const actions = (page: Page, run: string, arg?: unknown) =>
  page.evaluate(
    ([name, value]) => {
      const w = (
        window as unknown as {
          __ablemath: {
            workspace: {
              actions: Record<string, (v: unknown) => unknown>;
              store: { getState(): { select(ids: string[]): void } };
            };
          };
        }
      ).__ablemath.workspace;
      const made = w.actions[name as string]!(value) as { id: string } | { id: string }[];
      const id = Array.isArray(made) ? made[0]!.id : made.id;
      w.store.getState().select([id]);
      return id;
    },
    [run, arg] as const,
  );
const edit = async (page: Page) => {
  await page.locator(".mc-board").focus();
  await page.keyboard.press("Enter");
};
const TABLE = {
  id: "table-1",
  type: "table",
  rotation: 0,
  label: "",
  style: { stroke: "#1e1e1e", fill: null, strokeWidth: 1.5 },
  size: { width: 240, height: 180 },
  cells: [
    ["x", "y", "z"],
    ["1", "3", "5"],
    ["2", "5", "7"],
    ["3", "7", "9"],
  ],
  fontSize: 20,
};

/** Opens each editor near the right of the board, where there is least room, and gives its bar and what it is for. */
const EDITORS: Record<string, (page: Page) => Promise<{ bar: Locator; over: Locator }>> = {
  "a formula": async (page) => {
    await actions(page, "addEquation", { latex: "2x+3=7", position: { x: 250, y: 300 } });
    await edit(page);
    return { bar: page.getByRole("toolbar", { name: "Formula" }), over: page.getByTestId("inline-math") };
  },
  "a system": async (page) => {
    await actions(page, "addSystem", { functions: ["y=2x+1", "y=-x+4"], position: { x: 210, y: 300 } });
    await edit(page);
    return {
      bar: page.getByRole("toolbar", { name: "System of equations" }),
      over: page.getByTestId("inline-system-row").last(),
    };
  },
  "the calculator": async (page) => {
    await chooseAdd(page, "Calculator");
    await edit(page);
    return { bar: page.getByRole("toolbar", { name: "Calculator" }), over: page.getByTestId("calculator-math") };
  },
  "a table": async (page) => {
    await actions(page, "addObjects", [{ ...TABLE, position: { x: 130, y: 300 } }]);
    await page.getByTestId("context-bar").getByRole("button", { name: "Edit table" }).click();
    return {
      bar: page.getByRole("group", { name: "Table actions" }),
      over: page.locator(".mc-table-editor-cells"),
    };
  },
  "grid math": async (page) => {
    await page.keyboard.press("x");
    await page.mouse.click(90, 260);
    await page.keyboard.type("2x+3=7");
    return { bar: page.getByRole("toolbar", { name: "Grid math box tools" }), over: page.getByTestId("grid-editor") };
  },
};

/** Every button of a bar that is not whole on the screen, or is covered by something, by name. */
const outOfReach = (bar: Locator) =>
  bar.evaluate((el) =>
    [...el.querySelectorAll("button")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        if (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) return true;
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !at || !b.contains(at);
      })
      .map((b) => b.getAttribute("aria-label") || b.textContent),
  );

test.describe("the bar under a math editor", () => {
  for (const [size, viewport, settings] of [
    ["on a phone", PHONE, {}],
    ["on a phone at the largest buttons and text", PHONE, { buttonSize: "largest", textScale: 1.25 }],
    ["on a desktop", { width: 1280, height: 800 }, {}],
  ] as const)
    for (const [name, open] of Object.entries(EDITORS))
      test(`${name}: every button is on the screen, clear of what is typed, with Done at the end of its first row, ${size}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await page.addInitScript(
          (state) => localStorage.setItem("ablemath-settings", JSON.stringify({ state, version: 26 })),
          settings,
        );
        await openApp(page);
        const { bar, over } = await open(page);
        await expect(bar).toBeVisible();
        await expect.poll(() => outOfReach(bar)).toEqual([]);
        const at = await bar.evaluate((el) => {
          const buttons = [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
          const done = [...el.querySelectorAll("button")]
            .find((b) => b.textContent === "Done")!
            .getBoundingClientRect();
          const own = el.getBoundingClientRect();
          return {
            top: own.top,
            // Nothing stands to the right of Done, and no row of buttons above it.
            last: buttons.every((r) => r.top > done.bottom || r.right <= done.right + 0.5),
            // Two rows: it is on the first. (With the largest buttons on a phone they wrap, and it ends its own row.)
            first: el.dataset.fit === "wrap" || Math.min(...buttons.map((r) => r.top)) >= done.top - 2,
            fit: el.dataset.fit,
          };
        });
        expect(at.last).toBe(true);
        expect(at.first).toBe(true);
        // Whole rows at every size but the very largest.
        if (size !== "on a phone at the largest buttons and text") expect(at.fit).not.toBe("wrap");
        const field = (await over.boundingBox())!;
        expect(at.top).toBeGreaterThanOrEqual(field.y + field.height - 1);
      });

  test("a long formula near the right edge stays on the screen as it grows, and so does its bar", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openApp(page);
    await page.keyboard.press("f");
    await page.getByTestId("placement-layer").click({ position: { x: 330, y: 300 } });
    const field = page.getByTestId("inline-math");
    await expect(field).toBeFocused();
    for (const typed of ["2x+3", "=7+12x", "+4y-9z+120=300-48x"]) {
      await page.keyboard.type(typed);
      await expect
        .poll(async () => {
          const r = (await field.boundingBox())!;
          return r.x >= 0 && r.x + r.width <= PHONE.width;
        })
        .toBe(true);
    }
    await expect.poll(() => outOfReach(page.getByRole("toolbar", { name: "Formula" }))).toEqual([]);
  });

  test("a table's grip menu is over its bar, whole, and leaves the cell in place when it closes", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openApp(page);
    await EDITORS["a table"]!(page);
    await page.getByRole("button", { name: "Row 1 options" }).click();
    const menu = page.getByRole("menu", { name: "Row 1" });
    await expect(menu).toBeVisible();
    const covered = await menu.evaluate((el) =>
      [...el.querySelectorAll('[role="menuitem"]')]
        .filter((item) => {
          const r = item.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.right > window.innerWidth || r.left < 0 || !item.contains(at);
        })
        .map((item) => item.textContent),
    );
    expect(covered).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(page.locator('.mc-table-editor input[data-row="1"][data-column="0"]')).toBeFocused();
  });

  test("Tab goes along a table's cells, then its grips, then its bar, and past Done finishes", async ({ page }) => {
    await openApp(page);
    await actions(page, "addObjects", [
      {
        ...TABLE,
        cells: [
          ["x", "y"],
          ["1", "3"],
        ],
        position: { x: 400, y: 250 },
      },
    ]);
    await page.getByTestId("context-bar").getByRole("button", { name: "Edit table" }).click();
    const cell = page.locator('.mc-table-editor input[data-row="1"][data-column="1"]');
    await cell.focus();
    const reached: string[] = [];
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press("Tab");
      reached.push(
        await page.evaluate(
          () => document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent || "",
        ),
      );
    }
    expect(reached).toEqual(["Column 2 options", "Row 1 options", "Row", "Column", "Read aloud", "More", "Done"]);
  });
});

test.describe("the calculator", () => {
  test("Type a sum opens its line; a mouse alone can work a sum out, and the answer shows on the line", async ({
    page,
  }) => {
    await openApp(page);
    await chooseAdd(page, "Calculator");
    await expect(page.locator('[data-part="calculator-start"]')).toHaveText("Type a sum");
    await page.getByTestId("context-bar").getByRole("button", { name: "Type a sum" }).click();
    const field = page.getByTestId("calculator-math");
    await expect(field).toBeFocused();
    // Typed in, it has no outline, handles or bar of a selection round it.
    await expect(page.locator(".mc-handles .mc-handle-target")).toHaveCount(0);
    await expect(page.getByTestId("context-bar")).toBeHidden();
    await page.keyboard.type("2+3*4");
    const answer = page.getByTestId("calculator-preview");
    await expect(answer).toHaveText("= 14");
    const [a, f] = [(await answer.boundingBox())!, (await field.boundingBox())!];
    expect(a.x).toBeGreaterThanOrEqual(f.x + f.width - 1);
    expect(Math.abs(a.y + a.height / 2 - (f.y + f.height / 2))).toBeLessThan(6);
    await page.getByRole("button", { name: "Work it out" }).click();
    await expect(page.locator('[data-part="calculator-line"]').first()).toContainText("= 14");
    await expect(field).toBeFocused();
    await page.keyboard.type("1/0");
    await page.getByRole("button", { name: "Work it out" }).click();
    await expect(answer).toHaveText("Can't divide by zero");
    await page.getByRole("toolbar", { name: "Calculator" }).getByRole("button", { name: "Done" }).click();
    await expect(field).toHaveCount(0);
  });

  test("its sums stand on the line being typed, the newest nearest it", async ({ page }) => {
    await openApp(page);
    await chooseAdd(page, "Calculator");
    await edit(page);
    const input = page.locator('[data-part="calculator-input"]');
    const gapToLine = async (row: number) => {
      const r = (await page.getByTestId("calculator-history-row").nth(row).boundingBox())!;
      return (await input.boundingBox())!.y - (r.y + r.height);
    };
    await page.keyboard.type("1+1");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("calculator-history-row")).toHaveCount(1);
    const one = await gapToLine(0);
    await page.keyboard.type("2+2");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("calculator-history-row")).toHaveCount(2);
    expect(Math.abs((await gapToLine(1)) - one)).toBeLessThan(2);
    expect(await gapToLine(0)).toBeGreaterThan(one + 10);
  });
});

test.describe("the math keyboards", () => {
  test("on a phone every key of the big keyboard is whole, at least 44 px across, in every tab", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript(() =>
      localStorage.setItem("ablemath-settings", JSON.stringify({ state: { mathKeyboard: "big" }, version: 26 })),
    );
    await openApp(page);
    await actions(page, "addEquation", { latex: "2x", position: { x: 60, y: 200 } });
    await edit(page);
    await page.getByRole("button", { name: "Math keyboard", exact: true }).click();
    const keyboard = page.getByTestId("big-keyboard");
    await expect(keyboard).toBeVisible();
    for (const tab of ["Letters tab", "Numbers tab", "Math tab"]) {
      await keyboard.locator(`[data-big-key="${tab}"]`).click();
      const faults = await keyboard.evaluate((el) => {
        const own = el.getBoundingClientRect();
        return [...el.querySelectorAll<HTMLElement>("[data-big-key]")]
          .filter((k) => {
            const r = k.getBoundingClientRect();
            return r.left < own.left || r.right > own.right || r.width < 44 || r.height < 43.5;
          })
          .map((k) => k.dataset.bigKey);
      });
      expect(faults, tab).toEqual([]);
      expect(await keyboard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), tab).toBe(true);
    }
    // The letters go on in a keyboard's order, and type.
    await keyboard.locator('[data-big-key="Letters tab"]').click();
    for (const key of ["q", "p"]) await keyboard.locator(`[data-big-key="${key}"]`).click();
    await expect
      .poll(() => page.getByTestId("inline-math").evaluate((f) => (f as HTMLElement & { value: string }).value))
      .toBe("2xqp");
  });

  test("the standard keyboard has a fraction on its first page, and what it covers fades out and comes back", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openApp(page);
    await actions(page, "addEquation", { latex: "2x", position: { x: 60, y: 200 } });
    await edit(page);
    const dock = page.getByRole("navigation", { name: "Tools" });
    await expect(dock).toBeVisible();
    await page.getByRole("button", { name: "Math keyboard", exact: true }).click();
    const keys = page.locator(".ML__keyboard .MLK__layer.is-visible");
    await expect(keys.locator('[aria-label^="\\\\frac"]')).toBeVisible();
    await expect(keys.locator('[aria-label^="\\\\int"]')).toHaveCount(0);
    for (const name of ["Zoom in", "Undo"])
      await expect(page.getByRole("button", { name, includeHidden: true }).first()).toBeHidden();
    await expect(dock).toBeHidden();
    await page.evaluate(() =>
      (window as unknown as { mathVirtualKeyboard: { hide(): void } }).mathVirtualKeyboard.hide(),
    );
    await expect(dock).toBeVisible();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
  });

  test("a math box has one keyboard button, ours: MathLive's own buttons are left out", async ({ page }) => {
    await openApp(page);
    await actions(page, "addEquation", { latex: "2x+3=7", position: { x: 300, y: 250 } });
    await openDetails(page);
    const field = boardPanel(page).locator("math-field").first();
    await expect(field).toBeVisible();
    for (const part of ["virtual-keyboard-toggle", "menu-toggle"])
      await expect(field.locator(`[part=${part}]`)).toBeHidden();
    await expect(boardPanel(page).getByRole("button", { name: /^Math keyboard/ })).toHaveCount(1);
  });
});

test("opening a section near the foot of Details brings what is in it into view", async ({ page }) => {
  await openApp(page);
  await actions(page, "addEquation", { latex: "2x+3=7", position: { x: 300, y: 250 } });
  await openDetails(page);
  const head = boardPanel(page).getByRole("button", { name: "Listen and read", exact: true });
  if ((await head.getAttribute("aria-expanded")) === "true") await head.click();
  await head.click();
  const inView = boardPanel(page).getByTestId("mathjson-source");
  await expect(inView).toBeInViewport({ ratio: 0.9 });
});
