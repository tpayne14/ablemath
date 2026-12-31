// What the public site (ablemath.app, built from `main`) has: the free app only, until classes are switched on for
// production (src/classesOn.ts; docs/hosting.md, "What the public site has"). Runs only under
// playwright.offline.config.ts, against the same build the site gets: `vite build` with VITE_CLASSES empty.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "@playwright/test";
import { openSettings, openShell } from "./helpers";
import { expect, test } from "./test";

const BUILD = "dist-public";

/** Words only the class area's screens have. */
const CLASS_WORDS = [
  "data-class-area",
  "Classes are part of the paid version",
  "Information for school review",
  "Classes aren't available here yet",
];

const CLASS_LINKS = 'a[href*="/class"], a[href*="/plans"], a[href*="/join"], a[href*="for-schools"]';

/** Everything the page asks of /api, over HTTP or a socket. */
function watchApi(page: Page) {
  const asked: string[] = [];
  const note = (url: string) => {
    if (/^\/api(\/|$)/.test(new URL(url).pathname)) asked.push(url);
  };
  page.context().on("request", (request) => note(request.url()));
  page.on("websocket", (socket) => note(socket.url()));
  return asked;
}

test("the class, joining and plans addresses are the free board", async ({ page }) => {
  const asked = watchApi(page);
  for (const address of [
    "/class",
    "/class/license",
    "/class/about-for-schools",
    "/class/demo",
    "/join",
    "/join/work/abc123#code",
    "/plans",
  ]) {
    await page.goto(address);
    await expect(page.getByRole("button", { name: "Shapes" }), address).toBeEnabled({ timeout: 30_000 });
    await expect(page, address).toHaveURL(/^http:\/\/localhost:\d+\/$/);
    await expect(page.locator("[data-class-area]"), address).toHaveCount(0);
  }
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});

test("the menu, Settings and the shortcuts offer no classes or plans, even to a teacher", async ({ page }) => {
  const asked = watchApi(page);
  await page.addInitScript(() => {
    if (!localStorage.getItem("ablemath-settings"))
      localStorage.setItem("ablemath-settings", JSON.stringify({ state: { mode: "teacher" }, version: 16 }));
    // As on a device where a teacher of the preview once signed in.
    localStorage.setItem("ablemath-class-me", "{}");
  });
  await openShell(page);
  await expect(page.getByRole("button", { name: "Class", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByTestId("main-menu");
  await expect(menu.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  await expect(menu.getByText(/class|plans|schools/i)).toHaveCount(0);
  await page.keyboard.press("Escape");

  const dialog = await openSettings(page, "About and source code");
  await expect(dialog.getByRole("link", { name: /Source code/ })).toBeVisible();
  await expect(dialog.getByText(/plans and prices/i)).toHaveCount(0);
  await expect(page.locator(CLASS_LINKS)).toHaveCount(0);
  const sections = dialog.getByRole("navigation", { name: "Settings sections" });
  await sections.getByRole("button", { name: "Privacy" }).click();
  await expect(dialog.getByText("saved only in this browser, on this device")).toBeVisible();
  await expect(dialog.getByText(/in a class|signing in|signed in/i)).toHaveCount(0);
  await expect(page.locator(CLASS_LINKS)).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.keyboard.press("?");
  const shortcuts = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await shortcuts.getByRole("radio", { name: "Voice commands" }).click();
  await expect(shortcuts.getByText("“add graph”")).toBeVisible();
  await expect(shortcuts.getByText(/class work/i)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("a phone's Settings has no Class button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() =>
    localStorage.setItem("ablemath-settings", JSON.stringify({ state: { mode: "teacher" }, version: 16 })),
  );
  await openShell(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const panels = page.getByRole("group", { name: "Panels" });
  await expect(panels.getByRole("button", { name: "Board panel" })).toBeVisible();
  await expect(panels.getByRole("button", { name: "Class" })).toHaveCount(0);
});

test("the built files hold no class area, and the service worker keeps none", async ({ page }) => {
  // The words are really the class area's: a reworded screen must not make this test pass by itself.
  const sources = await Promise.all(
    (await readdir("src/class", { recursive: true }))
      .filter((name) => /\.tsx?$/.test(name))
      .map((name) => readFile(path.join("src/class", name), "utf8")),
  );
  for (const words of CLASS_WORDS) expect(sources.join("\n"), words).toContain(words);

  const files = (await readdir(BUILD, { recursive: true })).filter((name) => name.endsWith(".js"));
  expect(files).toContain("sw.js");
  expect(files.filter((name) => path.basename(name).startsWith("class-"))).toEqual([]);
  for (const name of files) {
    const content = await readFile(path.join(BUILD, name), "utf8");
    for (const words of CLASS_WORDS) expect(content.includes(words), `${words} in ${name}`).toBe(false);
  }

  await openShell(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const cached = () =>
    page.evaluate(async () => {
      const found: string[] = [];
      for (const name of await caches.keys()) {
        for (const request of await (await caches.open(name)).keys()) found.push(new URL(request.url).pathname);
      }
      return found;
    });
  await expect.poll(async () => (await cached()).length).toBeGreaterThan(30);
  expect((await cached()).filter((name) => /^\/(join|class|plans)\b|\/assets\/class-/.test(name))).toEqual([]);
});
