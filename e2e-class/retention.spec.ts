// Keeping staff data (server/src/retention.ts): what a sign-in says to an account that was about to be deleted as
// unused, and what a member removed from a school is told, with the download of their boards. The bench's clock
// (x-bench-now) sets the day `me` answers for. Made-up people only.
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { BenchSet } from "../server/test/bench/types";
import { button, checkScreen, expect, heading, link, otherBrowser, press, signedIn, test } from "./helpers";

const DAY = 86_400_000;

/** From here on the server and this device both say it is `at`. */
async function setDay(page: Page, people: BenchSet, at: number) {
  await page.clock.setFixedTime(new Date(at));
  await page.context().setExtraHTTPHeaders({
    "x-bench-set": String(people.set),
    "x-bench-address": `10.66.${people.set}.1`,
    "x-bench-now": String(at),
  });
}

test("a sign-in just before an unused account would be deleted says so, and can be hidden for the day", async ({
  page,
  people,
}, testInfo) => {
  await signedIn(page, people, "staff");
  const region = page.getByRole("region", { name: "Signing in kept your account" });
  await expect(heading(page, "Your classes")).toBeVisible();
  await expect(region).toHaveCount(0);

  // Ten days before 2 years are up.
  const at = Date.now() + 722 * DAY;
  await setDay(page, people, at);
  await page.goto("/class");
  await expect(region).toContainText("would have deleted it on");
  await expect(region).toContainText("An account is deleted after 2 years without being used.");
  await checkScreen(page, testInfo, "unused-warning");
  await press(page, button(page, "Hide for today"));
  await expect(region).toHaveCount(0);
  await setDay(page, people, at + DAY);
  await page.goto("/class");
  await expect(region).toBeVisible();
});

test("a member removed from a school is told when their boards go, and can download them", async ({
  page,
  browser,
  people,
}, testInfo) => {
  await signedIn(page, people, "staff");
  await page.goto("/class/boards");
  await button(page, "New board").click();
  const make = page.getByRole("dialog", { name: "New board" });
  await make.getByRole("textbox", { name: "Board name" }).fill("Slopes");
  await make.getByRole("button", { name: "Make it" }).click();
  await expect(button(page, "Shapes")).toBeEnabled({ timeout: 30_000 });
  await button(page, "Text").click();
  await page.mouse.click(420, 300);
  await page.keyboard.type("keep these words");
  await page.keyboard.press("Escape");
  await button(page, "Menu").click();
  await expect(page.getByTestId("save-status")).toContainText("Saved online.", { timeout: 20_000 });

  const { other: admin, close } = await otherBrowser(browser, page, people, "admin");
  await press(admin, link(admin, people.school.name));
  await press(admin, button(admin, `Remove ${people.people.staff.person.name}`));
  const confirm = admin.getByRole("dialog");
  await expect(confirm).toContainText("are deleted 30 days from now");
  await expect(confirm).toContainText("Adding them back within 30 days keeps them.");
  await checkScreen(admin, testInfo, "remove-confirm");
  await press(admin, confirm.getByRole("button", { name: "Remove" }));
  await expect(admin.getByRole("status").first()).toContainText("is no longer in");
  await close();

  await page.goto("/class");
  const region = page.getByRole("region", { name: `You were removed from ${people.school.name}` });
  await expect(region).toContainText("are deleted on");
  await checkScreen(page, testInfo, "leaving-notice");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    press(page, region.getByRole("button", { name: "Download Slopes" })),
  ]);
  expect(await readFile((await file.path())!, "utf8")).toContain("keep these words");
  await expect(page.getByRole("status").filter({ hasText: "Downloaded Slopes" })).toBeVisible();

  // After the 30 days there is nothing left to tell.
  await setDay(page, people, Date.now() + 31 * DAY);
  await page.goto("/class");
  await expect(heading(page, "Your classes")).toBeVisible();
  await expect(region).toHaveCount(0);
});
