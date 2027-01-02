import { expect, type Page } from "@playwright/test";

/**
 * Going round the switch scanning ring with two switches: Space moves it on, Enter chooses, and nothing else is pressed.
 * What it is on is read from the scanning panel, as a person reads it. A part of a region (`data-kind="group"`) is named
 * by what is in it, so a test asks for a thing and not for the number of the part it is in.
 */

type Name = RegExp | string;
const is = (name: Name, text: string) => (typeof name === "string" ? text === name : name.test(text));

const label = (page: Page) => page.getByTestId("scan-label");
export const labelText = async (page: Page) => (await label(page).textContent())?.trim() ?? "";
/** Whether the ring is on a whole region of the screen, a part of one, or one thing to press. */
export const kindOf = (page: Page) => label(page).getAttribute("data-kind");

/** Moves the ring on by one, and waits for it to get there. */
async function moveOn(page: Page) {
  const was = await labelText(page);
  await page.keyboard.press("Space");
  await expect.poll(() => labelText(page)).not.toBe(was);
}

/** Moves the ring to something at this level, round it at most once; false when it isn't there. */
export async function scanWithin(page: Page, name: Name): Promise<boolean> {
  const first = await labelText(page);
  for (let i = 0; i < 90; i++) {
    const text = await labelText(page);
    if (is(name, text)) return true;
    if (i > 0 && text === first) return false;
    await moveOn(page);
  }
  return false;
}

/** Chooses things one after another, each at the level the one before it opened. */
export async function choose(page: Page, ...names: Name[]) {
  for (const name of names) {
    if (!(await scanWithin(page, name)))
      throw new Error(`The ring never reached ${String(name)}; it is on ${await labelText(page)}`);
    await page.keyboard.press("Enter");
  }
}

/** Chooses something at this level, or in one of its parts: each is gone into in turn, and Back out of, until it is found. */
export async function chooseInParts(page: Page, name: Name) {
  const tried = new Set<string>();
  const first = await labelText(page);
  for (let i = 0; i < 90; i++) {
    const text = await labelText(page);
    const group = (await kindOf(page)) === "group";
    // (A part that starts with the thing looked for is named for it too: it is gone into.)
    if (!group && is(name, text)) return page.keyboard.press("Enter");
    if (i > 0 && text === first && tried.size === 0) break;
    if (group) {
      if (tried.has(text)) break;
      tried.add(text);
      await page.keyboard.press("Enter");
      if (await scanWithin(page, name)) return page.keyboard.press("Enter");
      await choose(page, "Back");
    }
    await moveOn(page);
  }
  throw new Error(`No part held ${String(name)}; it went into ${[...tried].join(" | ")}`);
}
