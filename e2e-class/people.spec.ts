// Co-teachers, case managers, a school's members and invitations (handoff step F1).
import {
  api,
  button,
  checkScreen,
  expect,
  heading,
  link,
  LONG_NAME,
  otherBrowser,
  press,
  schoolClass,
  signedIn,
  signIn,
  test,
  type,
} from "./helpers";

test("add co-teachers to a class, and see what one gets", async ({ page, people, browser }, testInfo) => {
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1", [LONG_NAME, "Maya R."]);
  const { second: helper, admin } = people.people;
  await page.goto(`/class/${made.id}/people`);
  const list = page.getByRole("list", { name: "Teachers and helpers" });
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await press(page, button(page, "Add a co-teacher"));
  const dialog = page.getByRole("dialog", { name: "Add a co-teacher" });
  await type(page, dialog.getByLabel("Their email address"), helper.person.email!);
  await checkScreen(page, testInfo, "add-person");
  await press(page, dialog.getByRole("button", { name: "Add" }));
  await expect(list).toContainText(helper.person.name!);
  await press(page, button(page, "Add a co-teacher"));
  await type(page, dialog.getByLabel("Their email address"), admin.person.email!);
  await press(page, dialog.getByRole("button", { name: "Add" }));
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await checkScreen(page, testInfo, "people");

  const other = await otherBrowser(browser, page, people, "second");
  await other.other.goto(`/class/${made.id}`);
  await expect(other.other.getByRole("list", { name: "Students" }).getByRole("listitem")).toHaveCount(2);
  await expect(other.other.getByRole("link", { name: "Add students" })).toBeVisible();
  await other.close();

  await press(page, button(page, `Remove ${helper.person.name}`));
  const remove = page.getByRole("dialog", { name: "Remove this person from the class?" });
  await checkScreen(page, testInfo, "remove-person");
  await press(page, remove.getByRole("button", { name: "Remove" }));
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(heading(page, "Algebra 1: Teachers and helpers")).toBeFocused();
});

test("a case manager sees only the students linked to them", async ({ page, people, browser }) => {
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1", [LONG_NAME, "Maya R."]);
  await api(page, "POST", `students/${made.students[0]!.id}/case-managers`, { email: people.people.case.person.email });
  const second = await otherBrowser(browser, page, people, "case");
  await expect(second.other.getByRole("list", { name: "Classes I teach" })).toContainText("Case manager");
  await second.other.getByRole("link", { name: "Algebra 1" }).click();
  const list = second.other.getByRole("list", { name: "Students" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText(LONG_NAME);
  await second.close();
});

test("a school's admin invites and removes people", async ({ page, people, browser }, testInfo) => {
  await signedIn(page, people, "admin");
  await press(page, link(page, people.school.name));
  await expect(heading(page, people.school.name)).toBeFocused();
  const list = page.getByRole("list", { name: "People" });
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await checkScreen(page, testInfo, "school");
  // What to read, or print, before approving it.
  await press(page, link(page, /^What AbleMath stores/));
  await expect(heading(page, "AbleMath: information for school review")).toBeFocused();
  await page.goBack();
  await expect(list.getByRole("listitem")).toHaveCount(4);

  const email = people.people.stranger.person.email!;
  await type(page, page.getByLabel("Email address"), "not an address");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("doesn't look like an email address");
  await type(page, page.getByLabel("Email address"), email);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: `Invited ${email}.` })).toContainText("sends no email");
  const waiting = page.getByRole("list", { name: "Waiting invitations" });
  await expect(waiting).toContainText(email);
  await checkScreen(page, testInfo, "invited");
  await press(page, button(page, `Withdraw the invitation for ${email}`));
  await expect(page.getByText("Nobody is waiting to sign in.")).toBeVisible();

  // Invited again, they can make an account.
  await type(page, page.getByLabel("Email address"), email);
  await page.keyboard.press("Enter");
  await expect(waiting).toContainText(email);
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    extraHTTPHeaders: { "x-bench-set": String(people.set) },
  });
  const invited = await context.newPage();
  await signIn(invited, people.people.stranger);
  await context.close();
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(5);

  const helper = people.people.second.person.name!;
  await press(page, button(page, `Remove ${helper}`));
  const remove = page.getByRole("dialog", { name: "Remove this person from the school?" });
  await checkScreen(page, testInfo, "remove-member");
  await press(page, remove.getByRole("button", { name: "Remove" }));
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(heading(page, people.school.name)).toBeFocused();
});

test("the app's owner invites a teacher to a space of their own", async ({ page, people }, testInfo) => {
  await signedIn(page, people, "owner");
  await press(page, link(page, "Invitations"));
  await expect(heading(page, "Invitations")).toBeFocused();
  await type(page, page.getByLabel("Email address"), "another.teacher@example.test");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Waiting invitations" })).toContainText("another.teacher@example.test");
  await checkScreen(page, testInfo, "owner-invitations");
});
