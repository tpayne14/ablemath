/**
 * The bar every page of the class area shares: one row on a laptop, two on a phone, the part of the site one is in
 * marked, and the settings and the account hanging from their own buttons.
 */
import { button, expect, heading, link, otherBrowser, press, schoolClass, signedIn, test } from "./helpers";
import type { Page } from "@playwright/test";

const bar = (page: Page) => page.getByRole("banner", { name: "AbleMath" });
const tabs = (page: Page) => page.getByRole("navigation", { name: "AbleMath" });
const height = async (page: Page) => (await bar(page).boundingBox())!.height;

test("the tab of the part of the site one is in is marked, on its own page and on the pages under it", async ({
  page,
  people,
}) => {
  await signedIn(page, people, "staff");
  const cls = await schoolClass(page, people, "Algebra 1", ["Maya R."]);
  const classes = tabs(page).getByRole("link", { name: "Classes" });
  await expect(classes).toHaveAttribute("aria-current", "page");
  await page.goto(`/class/${cls.id}`);
  await expect(heading(page, /Algebra 1/)).toBeVisible();
  await expect(classes).toHaveAttribute("aria-current", "true");
  await press(page, tabs(page).getByRole("link", { name: "Assignments" }));
  await expect(heading(page, "Assignments")).toBeFocused();
  await expect(classes).not.toHaveAttribute("aria-current");
  await expect(tabs(page).getByRole("link", { name: "Assignments" })).toHaveAttribute("aria-current", "page");
});

test("a school's long name doesn't fill the bar: one row on a laptop, two on a phone", async ({
  page,
  people,
  browser,
}) => {
  await signedIn(page, people, "staff");
  const { other: admin, close } = await otherBrowser(browser, page, people, "admin");
  await admin.setViewportSize({ width: 1366, height: 650 });
  expect(await height(admin)).toBeLessThan(64);
  await expect(tabs(admin).getByRole("link")).toHaveText([
    "Classes",
    "Assignments",
    "My boards",
    "Caseload",
    "Admin",
    "School",
  ]);
  // Its page has the name whole. It is the last tab, and on a phone it is brought into sight.
  await admin.setViewportSize({ width: 390, height: 844 });
  await tabs(admin).getByRole("link", { name: "School" }).click();
  await expect(heading(admin, people.school.name)).toBeVisible();
  expect(await height(admin)).toBeLessThan(110);
  await expect(tabs(admin).getByRole("link", { name: "School" })).toBeInViewport({ ratio: 1 });
  await close();
});

test("the settings and the account hang from their buttons, and a press on the page closes them", async ({
  page,
  people,
}) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await signedIn(page, people, "staff");
  for (const name of ["Display settings", "Your account"]) {
    const opener = button(page, name);
    await opener.click();
    const panel = page.getByRole("dialog", { name });
    await expect(panel).toBeVisible();
    const [a, b] = [(await opener.boundingBox())!, (await panel.boundingBox())!];
    expect(b.y, `${name} is just under its button`).toBeGreaterThanOrEqual(a.y + a.height);
    expect(b.y - a.y - a.height).toBeLessThan(24);
    expect(b.x + b.width).toBeGreaterThan(a.x);
    // The page beside it is not dimmed, and a press there closes the panel and does nothing else.
    await page.mouse.click(300, 400);
    await expect(panel).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
  await button(page, "Your account").click();
  await expect(page.getByRole("dialog")).toContainText(people.people.staff.person.email!);
  await link(page, "Delete my account…").click();
  await expect(heading(page, "Delete my account")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the first page someone opens has no mark under its heading; one gone to with the keyboard has", async ({
  page,
  people,
}) => {
  await signedIn(page, people, "staff");
  await page.goto("/class");
  const line = (name: string) => heading(page, name).evaluate((el) => getComputedStyle(el).textDecorationLine);
  await expect(heading(page, "Your classes")).toBeFocused();
  expect(await line("Your classes")).toBe("none");
  await press(page, tabs(page).getByRole("link", { name: "My boards" }));
  await expect(heading(page, "My boards")).toBeFocused();
  expect(await line("My boards")).toBe("underline");
});
