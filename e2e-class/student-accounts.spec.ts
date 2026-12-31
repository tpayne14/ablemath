// A student's school account (docs/student-accounts-plan.md, step SA2): added by email or joining with a class code,
// their classes beside a teacher's own, doing work, and unlinking. Made-up people only.
import type { Page, TestInfo } from "@playwright/test";
import { findLayoutProblems } from "../scripts/check-overlap.mjs";
import type { BenchPerson } from "../server/test/bench/types";
import {
  api,
  button,
  checkScreen,
  choose,
  classCode,
  confirmNotice,
  expect,
  heading,
  link,
  otherBrowser,
  press,
  schoolClass,
  signedIn,
  signIn,
  studentBrowser,
  test,
  type,
} from "./helpers";
import { giveWithBoxes } from "./workHelpers";

/** Every theme and the usual widths at the largest text, then a phone 390 wide. */
async function checkEverywhere(page: Page, testInfo: TestInfo, label: string) {
  await checkScreen(page, testInfo, label);
  const before = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  for (const scale of ["1", "2"]) {
    await page.locator("html").evaluate((el, scale) => el.style.setProperty("--mc-text-scale", scale), scale);
    await expect.poll(() => findLayoutProblems(page), { message: `${label} on a phone` }).toEqual([]);
  }
  await page.locator("html").evaluate((el) => el.style.removeProperty("--mc-text-scale"));
  await page.setViewportSize(before);
}

const classesImIn = (page: Page) => page.getByRole("list", { name: "Classes I'm in" });

/** From a page that offers it, signs in with the made-up provider as `who`. */
async function withGoogle(page: Page, who: BenchPerson) {
  await press(page, link(page, "Sign in with Google"));
  await press(page, link(page, `Sign in as ${who.person.name}`));
}

test("a teacher adds a student by email, who signs in, does the work, and is then unlinked", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const who = people.people.stranger;
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1");
  await page.goto(`/class/${made.id}/add`);
  await type(page, page.getByLabel("Names, one on each line"), `Leo S., ${who.person.email}`);
  await expect(page.getByText("1 name. 1 with a school email.")).toBeVisible();
  await checkEverywhere(page, testInfo, "add-with-email");
  await press(page, button(page, "Add students"));
  const students = page.getByRole("list", { name: "Students" });
  await expect(students).toContainText(`School email (not signed in yet): ${who.person.email}`);
  await giveWithBoxes(page, made.id, { title: "Sums", questions: [{ prompt: "What is two and three?", answer: "5" }] });
  await page.goto(`/class/${made.id}`);

  const { student, context } = await studentBrowser(browser, page, people);
  await signIn(student, who);
  await expect(classesImIn(student)).toContainText("Algebra 1");
  await expect(classesImIn(student)).toContainText(people.school.name);
  // Nothing of a teacher's.
  await expect(student.getByText("Classes I teach")).toHaveCount(0);
  await expect(link(student, "New class")).toHaveCount(0);
  await expect(link(student, "Assignments")).toHaveCount(0);
  await expect(link(student, "My boards")).toHaveCount(0);
  await checkEverywhere(student, testInfo, "home-student-only");

  await press(student, classesImIn(student).getByRole("link", { name: "Algebra 1" }));
  await expect(student).toHaveURL(/\/class\/as\/[A-Za-z0-9_-]+$/);
  await confirmNotice(student);
  await expect(heading(student, "Hello, Leo S.")).toBeVisible();
  await checkEverywhere(student, testInfo, "as-student-home");
  // The chosen student is in the address and nowhere that outlives the tab, but for the work kept on the device.
  const studentId = new URL(student.url()).pathname.split("/").pop()!;

  await press(student, link(student, "Open Sums"));
  await expect(student).toHaveURL(new RegExp(`/class/as/${studentId}/work/`));
  await expect(button(student, "Add object")).toBeEnabled({ timeout: 30_000 });
  const card = student.getByRole("region", { name: "Question 1", exact: true });
  await card.getByRole("textbox", { name: "Your answer" }).focus();
  await student.keyboard.type("5");
  await expect(card.locator("math-field")).toHaveJSProperty("value", "5");
  await button(student, "Hand in").click();
  await student.getByRole("dialog", { name: "Hand in now?" }).getByRole("button", { name: "Yes, hand in" }).click();
  await expect(student.getByRole("group", { name: "Your work" })).toContainText("Handed in", { timeout: 20_000 });
  await button(student, "Menu").click();
  await button(student, "My work").click();
  await expect(student).toHaveURL(new RegExp(`/class/as/${studentId}$`));
  await expect(student.getByRole("listitem").filter({ hasText: "Sums" })).toContainText("Handed in");
  await press(student, link(student, "Back to my classes"));
  await expect(heading(student, "Your classes")).toBeVisible();

  // The teacher sees the account, and unlinks it.
  await page.reload();
  await expect(students).toContainText(`Signs in with Google: ${who.person.email}`);
  await checkEverywhere(page, testInfo, "students-signs-in");
  await choose(page, button(page, "Actions for Leo S."), "Unlink Google account");
  const confirm = page.getByRole("dialog", { name: "Unlink this Google account?" });
  await expect(confirm).toContainText("they can still use a card");
  await expect(confirm).toHaveCSS("opacity", "1");
  await checkEverywhere(page, testInfo, "unlink");
  await press(page, confirm.getByRole("button", { name: "Unlink", exact: true }));
  await expect(page.getByRole("status").filter({ hasText: "is unlinked" })).toBeVisible();
  await expect(students).not.toContainText(who.person.email!);

  await student.reload();
  await expect(heading(student, "Your classes")).toBeVisible();
  await expect(student.getByText("To join a class, get a class code")).toBeVisible();
  await expect(classesImIn(student)).toHaveCount(0);
  await checkEverywhere(student, testInfo, "home-no-classes");
  await student.goto(`/class/as/${studentId}`);
  await expect(heading(student, "This class can't be opened")).toBeVisible();
  await checkEverywhere(student, testInfo, "class-gone");
  await context.close();
});

test("a teacher who is also a student somewhere sees both lists", async ({ page, people, browser }, testInfo) => {
  test.setTimeout(180_000);
  await page.goto("/");
  const { other, close } = await otherBrowser(browser, page, people, "admin");
  const elsewhere = await schoolClass(other, people, "Teacher training");
  await api(other, "POST", `classes/${elsewhere.id}/students`, {
    students: [{ name: "Priya T.", email: people.people.staff.person.email }],
  });
  await close();

  await signedIn(page, people, "staff");
  await schoolClass(page, people, "Geometry");
  await page.reload();
  await expect(page.getByRole("list", { name: "Classes I teach" })).toContainText("Geometry");
  await expect(classesImIn(page)).toContainText("Teacher training");
  await expect(link(page, "New class")).toBeVisible();
  await checkEverywhere(page, testInfo, "home-both");

  // On the joining page they ask as themselves, and are warned before a card or a code would sign them out.
  await page.goto("/join");
  await expect(heading(page, "Join your class")).toBeFocused();
  await expect(page.getByText(`(${people.people.staff.person.email})`)).toBeVisible();
  await expect(page.getByLabel("Your first name and last initial")).toHaveCount(0);
  await checkEverywhere(page, testInfo, "join-signed-in");
  await press(page, button(page, "Use a card or a personal code instead"));
  await expect(page.getByText("A card or a code here signs them out.")).toBeVisible();

  await page.goto("/class");
  await press(page, classesImIn(page).getByRole("link", { name: "Teacher training" }));
  await confirmNotice(page);
  await expect(heading(page, "Hello, Priya T.")).toBeVisible();
  await press(page, link(page, "Back to my classes"));
  await expect(page.getByRole("list", { name: "Classes I teach" })).toContainText("Geometry");
});

test("a new student types the class code, signs in with Google, and is let in", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const who = people.people.stranger;
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1");
  const code = await classCode(page, made.id);

  const { student, context } = await studentBrowser(browser, page, people);
  await student.goto("/join");
  await expect(heading(student, "Join your class")).toBeFocused();
  await checkEverywhere(student, testInfo, "join-with-google");
  // Without the code first, nothing is made, and the page says what to do.
  await withGoogle(student, who);
  await expect(student.getByRole("alert")).toContainText("Type your class code first");
  await expect(student).toHaveURL(/\/join$/);
  await checkEverywhere(student, testInfo, "join-refused");

  await type(student, student.getByRole("textbox", { name: "Class code" }), code);
  await withGoogle(student, who);
  await expect(heading(student, "Waiting for your teacher")).toBeVisible();
  await expect(student.getByText("You're asking as Leopold Achterberg-Sato.")).toBeVisible();
  await checkEverywhere(student, testInfo, "waiting-as-account");

  await page.goto(`/class/${made.id}/joining`);
  const waiting = page.getByRole("list", { name: "Waiting to join" });
  await expect(waiting).toContainText("Leopold A.");
  await expect(waiting).toContainText(who.person.email!);
  await checkEverywhere(page, testInfo, "waiting-list-with-email");
  await press(page, button(page, "Let in Leopold A."));

  await expect(student).toHaveURL(/\/class\/as\//, { timeout: 30_000 });
  await confirmNotice(student);
  await expect(student.getByRole("list", { name: "Your class" })).toContainText("Algebra 1");

  // Their account: what they're in, and deleting it.
  await press(student, link(student, "Back to my classes"));
  await press(student, button(student, "Your account"));
  const account = student.getByRole("dialog", { name: "Your account" });
  await expect(account).toContainText(who.person.email!);
  await expect(account).toContainText("Algebra 1");
  await expect(account).toHaveCSS("opacity", "1");
  await checkEverywhere(student, testInfo, "student-account");
  await press(student, link(student, "Delete my account…"));
  await expect(heading(student, "Delete my account")).toBeVisible();
  await expect(student.getByText("stay with your teachers' classes")).toBeVisible();
  await checkEverywhere(student, testInfo, "student-delete");
  await type(student, student.getByLabel("Type DELETE to confirm"), "DELETE");
  await student.keyboard.press("Enter");
  await expect(heading(student, "Sign in to AbleMath classes")).toBeVisible();
  await context.close();
});
