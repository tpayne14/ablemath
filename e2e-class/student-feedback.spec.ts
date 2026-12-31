// What a student sees of the teacher's feedback on their board, and that the board's own buttons stay clear of the tool
// dock; and that an admin of a district can open a school's people page from its admin page, and get back. Found
// by role and name.
import type { Locator } from "@playwright/test";
import {
  api,
  button,
  expect,
  link,
  newCode,
  otherBrowser,
  schoolClass,
  signedIn,
  signIn,
  studentBrowser,
  test,
} from "./helpers";
import { giveWithBoxes } from "./workHelpers";

/** Whether the pointer would reach the control all over, its bottom edge included. */
const uncovered = (control: Locator) =>
  control.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [box.top + 3, box.bottom - 3].every((y) => el.contains(document.elementFromPoint(box.x + box.width / 2, y)));
  });

test("a student reads the teacher's typed marks, can put them away, and Hand in is not under the dock", async ({
  page,
  people,
  browser,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1", ["Leo S."]);
  await giveWithBoxes(page, made.id, { title: "Sums", questions: [{ prompt: "What is two and three?", answer: "5" }] });
  const { student, context } = await studentBrowser(browser, page, people);
  await student.setViewportSize({ width: 1280, height: 800 });
  await student.goto("/join");
  await student.getByLabel("Your personal code").fill(await newCode(page, made.id, made.students[0]!.id));
  await student.keyboard.press("Enter");
  await button(student, "I understand").click();
  await link(student, /^Open Sums/).click();
  await expect(button(student, "Add object")).toBeEnabled({ timeout: 30_000 });
  const hand = button(student, "Hand in");
  await expect(hand).toBeVisible();
  await expect.poll(() => uncovered(hand)).toBe(true);
  const question = student.getByRole("region", { name: "Question 1", exact: true });
  await question.getByRole("textbox", { name: "Your answer" }).focus();
  await student.keyboard.type("6");
  await hand.click();
  await student.getByRole("dialog").getByRole("button", { name: "Yes, hand in" }).click();
  await expect(student.getByRole("group", { name: "Your work" })).toContainText("Handed in.", { timeout: 20_000 });

  await page.goto(`/class/${made.id}/work`);
  await page.getByRole("button", { name: /^Leo S\., Sums:/ }).click();
  await page.getByRole("region", { name: "Question 1" }).getByRole("textbox", { name: "Comment" }).fill("Count again.");
  await page.getByRole("region", { name: "The whole work" }).getByRole("textbox", { name: "Comment" }).fill("Nearly.");
  await expect(page.getByRole("status").filter({ hasText: "All marks saved." })).toBeVisible();

  await student.reload();
  await expect(question).toContainText("Teacher's mark: Count again.", { timeout: 30_000 });
  const about = student.getByRole("group", { name: "Your work" }).getByText("Teacher's mark: Nearly.");
  await expect(about).toBeVisible();
  await button(student, "Hide your teacher's marks").click();
  await expect(question).not.toContainText("Count again.");
  await expect(about).toHaveCount(0);
  await button(student, "Show your teacher's marks").click();
  await expect(question).toContainText("Teacher's mark: Count again.");
  await context.close();
});

test("a district admin opens a school's people page from its admin page, and goes back", async ({
  page,
  people,
  browser,
}) => {
  test.setTimeout(120_000);
  await page.goto("/");
  const owner = await otherBrowser(browser, page, people, "owner");
  const district = await api<{ id: string }>(owner.other, "POST", "licenses/districts", {
    name: `North District ${people.set}`,
  });
  await api(owner.other, "PUT", `organizations/${people.school.id}/district`, { districtId: district.id });
  await api(owner.other, "POST", "invitations", {
    email: people.people.invited.person.email,
    organizationId: district.id,
    admin: true,
  });
  await owner.close();
  await signIn(page, people.people.invited);
  await page.goto("/class/admin");
  const main = page.getByRole("main");
  const teachers = page.getByRole("heading", { name: "Teachers" });
  await main.getByRole("link", { name: people.school.name }).click();
  await expect(teachers).toBeVisible();
  await main.getByRole("link", { name: "People and invitations" }).click();
  await expect(page.getByRole("heading", { name: "People", exact: true })).toBeVisible();
  await link(page, "Back to the admin page").click();
  await expect(teachers).toBeVisible();
});
