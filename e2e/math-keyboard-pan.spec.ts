import type { Page } from "@playwright/test";
import { chooseAdd, openApp } from "./helpers";
import { expect, test } from "./test";

// The owner's report, 1 January 2027: opening the math keyboard over a formula low on the board made the board
// creep down for seconds, a key pressed meanwhile showed only at the end, and the field ended off its object.

const equation = '.mc-objects > [data-object-type="equation"]';

/** The field's top left corner against the object's, and how far apart they are. */
const gap = (page: Page, field: string, object: string) =>
  page.evaluate(
    ([f, o]) => {
      const a = document.querySelector(f!)!.getBoundingClientRect();
      const b = document.querySelector(o!)!.getBoundingClientRect();
      return { off: Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), top: a.top, bottom: a.bottom };
    },
    [field, object],
  );

const keyboardTop = (page: Page) =>
  page.evaluate(
    () =>
      window.innerHeight -
      ((window as unknown as { mathVirtualKeyboard?: { boundingRect: DOMRect } }).mathVirtualKeyboard?.boundingRect
        .height ?? 0),
  );

/** The field's top in each of the next frames: it should be where it ends up at once, and stay. */
const tops = (page: Page, field: string) =>
  page.evaluate(
    (f) =>
      new Promise<number[]>((done) => {
        const seen: number[] = [];
        const look = () => {
          seen.push(document.querySelector(f)!.getBoundingClientRect().top);
          if (seen.length < 40) requestAnimationFrame(look);
          else done(seen);
        };
        look();
      }),
    field,
  );

async function placeFormula(page: Page, y: number) {
  await page.keyboard.press("f");
  await page.getByTestId("placement-layer").click({ position: { x: 500, y } });
  const field = page.getByTestId("inline-math");
  await expect(field).toBeFocused();
  return field;
}

test("a formula under the math keyboard moves up at once, stays on its object and takes keys right away", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await placeFormula(page, 460);
  await page.keyboard.type("x+1");
  await page.keyboard.press("Enter");
  const object = page.locator(equation);
  const before = (await object.boundingBox())!;
  await page.mouse.dblclick(before.x + before.width / 2, before.y + before.height / 2);
  const field = page.getByTestId("inline-math");
  await expect(field).toBeFocused();
  await page.getByRole("button", { name: "Math keyboard" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible,
      ),
    )
    .toBe(true);
  await expect
    .poll(async () => (await gap(page, "[data-testid=inline-math]", equation)).bottom)
    .toBeLessThan(await keyboardTop(page));
  // A template pressed now goes in at once.
  await page.locator('.ML__keyboard [aria-label^="\\\\frac"]:visible').first().click();
  await expect
    .poll(() => field.evaluate((el) => (el as HTMLElement & { value: string }).value), { timeout: 1000 })
    .toContain("\\frac");
  const seen = await tops(page, "[data-testid=inline-math]");
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThanOrEqual(1);
  expect(seen[0]).toBeGreaterThan(0);
  expect((await gap(page, "[data-testid=inline-math]", equation)).off).toBeLessThanOrEqual(1);
});

/** Brings up the keyboard and checks the field ends above it at once and stays put. */
async function checkAboveKeyboard(page: Page, selector: string) {
  await page.evaluate(() =>
    (window as unknown as { mathVirtualKeyboard: { show(): void } }).mathVirtualKeyboard.show(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mathVirtualKeyboard?: { visible: boolean } }).mathVirtualKeyboard?.visible,
      ),
    )
    .toBe(true);
  await expect
    .poll(() => page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().bottom, selector))
    .toBeLessThan(await keyboardTop(page));
  const seen = await tops(page, selector);
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThanOrEqual(1);
  expect(seen[0]).toBeGreaterThan(0);
}

test("a system of equations under the math keyboard moves up with its object and stays on it", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ablemath.functionKind", "system"));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await page.keyboard.press("f");
  await page.getByTestId("placement-layer").click({ position: { x: 500, y: 430 } });
  const rows = page.getByTestId("inline-system-row");
  await expect(rows.first()).toBeFocused();
  await page.keyboard.type("y=x");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(rows.first()).toBeHidden();
  const object = '.mc-objects > [data-object-type="system"]';
  const box = (await page.locator(object).boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await expect(rows.first()).toBeFocused();
  await checkAboveKeyboard(page, "[data-testid=inline-system-row]");
  // The group (the brace is left of the first field) starts where the object does.
  expect((await gap(page, "[data-testid=inline-system]", object)).off).toBeLessThanOrEqual(1);
});

test("a calculator low on the board moves its input line above the math keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await chooseAdd(page, "Calculator");
  const object = page.locator('.mc-objects > [data-object-type="calculator"]');
  await expect(object).toBeVisible();
  // The board scrolls up, so the calculator sits lower.
  await page.mouse.move(100, 300);
  await page.mouse.wheel(0, -150);
  const box = (await object.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + 30);
  await expect(page.getByTestId("calculator-math")).toBeFocused();
  const offset = async () =>
    (await page.getByTestId("calculator-math").boundingBox())!.y - (await object.boundingBox())!.y;
  const before = await offset();
  await checkAboveKeyboard(page, "[data-testid=calculator-math]");
  expect(Math.abs((await offset()) - before)).toBeLessThanOrEqual(1);
});
