// The account tiers (docs/tiers-plan.md, step T3): the birth-year question, the free trial and its end, what a
// teacher's own space lacks, case managers, admins, folders and moving a class into a school. Made-up people only.
import type { Page, TestInfo } from "@playwright/test";
import { findLayoutProblems } from "../scripts/check-overlap.mjs";
import { APPROVAL_VERSION } from "../shared/classes";
import {
  api,
  button,
  checkScreen,
  choose,
  expect,
  heading,
  link,
  otherBrowser,
  press,
  schoolClass,
  signedIn,
  signIn,
  test,
  type,
} from "./helpers";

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

/** Sign-up open for this page's requests, as on the preview, keeping the set of made-up people and the address. */
async function openSignUp(page: Page, set: number) {
  await page.context().setExtraHTTPHeaders({
    "x-bench-set": String(set),
    "x-bench-address": `10.77.${set}.${set % 200}`,
    "x-bench-sign-up": "open",
  });
}

const yearsAgo = (n: number) => String(new Date().getFullYear() - n);

async function askAge(page: Page, age: number) {
  await press(page, button(page, "Make a free account"));
  await page.getByLabel("What year were you born?").selectOption(yearsAgo(age));
  await press(page, button(page, "Continue"));
}

test("the plans page, and a child is told to use a class code", async ({ page, people }, testInfo) => {
  test.setTimeout(150_000);
  await openSignUp(page, people.set);
  await page.goto("/plans");
  await expect(heading(page, "Plans and prices")).toBeFocused();
  await expect(page.getByText("$60 a year or $7 a month")).toBeVisible();
  await expect(link(page, "Ask about a school license")).toHaveAttribute("href", /mailto:support@ablemath\.app/);
  await checkEverywhere(page, testInfo, "plans");

  await page.goto("/class");
  await askAge(page, 10);
  await expect(page.getByRole("alert")).toContainText(
    "To use AbleMath under 13, join your class with the code your teacher gives you.",
  );
  await expect(page.getByRole("link", { name: /Make my account/ })).toHaveCount(0);
  await checkEverywhere(page, testInfo, "sign-up-under-13");

  // Without the answer, signing in makes no account.
  await page.goto("/class");
  await press(page, link(page, "Sign in with Google"));
  await press(page, link(page, `Sign in as ${people.people.stranger.person.name}`));
  await expect(page.getByRole("alert")).toContainText("There is no account for that address yet");
});

test("a new teacher signs up, starts the trial, and after it ends is asked to subscribe", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  await openSignUp(page, people.set);
  await page.goto("/class");
  await askAge(page, 30);
  await checkEverywhere(page, testInfo, "sign-up-over-13");
  await press(page, link(page, "Make my account with Google"));
  await press(page, link(page, `Sign in as ${people.people.stranger.person.name}`));
  await expect(heading(page, "Your classes")).toBeFocused();
  await expect(link(page, "Assignments")).toHaveCount(0);
  await expect(link(page, "My boards")).toHaveCount(0);
  await checkEverywhere(page, testInfo, "home-free");

  await press(page, link(page, "Start a free 30-day trial"));
  await type(page, page.getByLabel("Class name"), "Algebra 1");
  await press(page, button(page, "Make the class"));
  await expect(page.getByRole("alert")).toContainText("Tick the box first.");
  await checkEverywhere(page, testInfo, "new-class-trial");
  await page.getByRole("checkbox", { name: "I'm a teacher or tutor, 18 or older" }).check();
  await press(page, button(page, "Make the class"));
  await expect(heading(page, "Before students use a class")).toBeVisible();
  await page.getByRole("checkbox").check();
  await press(page, button(page, "Confirm and go on"));
  await expect(heading(page, /Algebra 1/)).toBeVisible();

  await press(page, link(page, "Classes").first());
  await expect(page.getByText("Your free trial has 30 days left, counting today.")).toBeVisible();
  await checkEverywhere(page, testInfo, "home-trial");

  // The owner ends the trial, standing for the 30 days passing.
  const me = await api<{ organizations: { id: string; kind: string }[] }>(page, "GET", "auth/me");
  const space = me.organizations.find((o) => o.kind === "individual")!;
  const { other, close } = await otherBrowser(browser, page, people, "owner");
  const found = await api<{ licenses: { id: string }[] }>(other, "GET", `organizations/${space.id}/licenses`);
  await api(other, "POST", `organizations/${space.id}/licenses/${found.licenses[0]!.id}/end`);
  await close();

  await page.reload();
  await expect(page.getByText("so your own classes are read-only")).toBeVisible();
  await checkEverywhere(page, testInfo, "home-ended");
  await press(page, link(page, "Algebra 1"));
  await expect(page.getByText("can be read and downloaded")).toBeVisible();
  await expect(link(page, "Subscribe")).toHaveAttribute("href", "/plans");
  await press(page, link(page, "Subscribe"));
  await expect(heading(page, "Plans and prices")).toBeVisible();
  await expect(button(page, "Subscribe")).toBeVisible();
});

test("a teacher's own class has no co-teachers or case managers, and can move into their school", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  // Someone with a space of their own who also joins the school.
  await signedIn(page, people, "teacher");
  const me = await api<{ organizations: { id: string; kind: string }[] }>(page, "GET", "auth/me");
  const own = me.organizations.find((o) => o.kind === "individual")!;
  await api(page, "POST", `organizations/${own.id}/approval`, { version: APPROVAL_VERSION });
  const made = await api<{ id: string }>(page, "POST", "classes", { organizationId: own.id, name: "Tutoring" });
  await api(page, "POST", `classes/${made.id}/students`, { students: [{ name: "Bo K." }] });

  await page.goto(`/class/${made.id}/people`);
  await expect(page.getByText("come with a school or district license")).toBeVisible();
  await expect(button(page, "Add a co-teacher")).toHaveCount(0);
  await checkEverywhere(page, testInfo, "people-own");
  await page.goto(`/class/${made.id}`);
  await press(page, button(page, "Actions for Bo K."));
  await expect(page.getByRole("menuitem", { name: "Supports" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Case managers" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByText("come with a school or district license")).toBeVisible();
  // The server refuses it too.
  const refused = await page.evaluate(
    async ([classId, email]) => {
      const reply = await fetch(`/api/classes/${classId}/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: "co-teacher" }),
      });
      return { status: reply.status, body: (await reply.json()) as { reason?: string } };
    },
    [made.id, people.people.second.person.email!] as const,
  );
  expect(refused).toMatchObject({ status: 403, body: { reason: "needs-school-license" } });

  // Not a member of a school yet: no way to move.
  await page.goto(`/class/${made.id}/settings`);
  await expect(page.getByRole("heading", { name: "Keep a copy, end or delete" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Move to a school" })).toHaveCount(0);

  const { other, close } = await otherBrowser(browser, page, people, "admin");
  await api(other, "POST", "invitations", {
    email: people.people.teacher.person.email,
    organizationId: people.school.id,
    admin: false,
  });
  await close();
  await page.context().clearCookies();
  await signIn(page, people.people.teacher);
  await page.goto(`/class/${made.id}/settings`);
  await expect(page.getByRole("heading", { name: "Move to a school" })).toBeVisible();
  await checkEverywhere(page, testInfo, "move-class");
  await press(page, button(page, `Move into ${people.school.name}`));
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Move the class" }));
  await expect(page.getByRole("note").filter({ hasText: "is now in" })).toBeVisible();
  const moved = await api<{ organizationId: string }>(page, "GET", `classes/${made.id}`);
  expect(moved.organizationId).toBe(people.school.id);
  await page.goto(`/class/${made.id}/people`);
  await expect(button(page, "Add a co-teacher")).toBeVisible();
});

test("a case manager asks for a student, a teacher approves, and sees them in every class", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  await signedIn(page, people, "staff");
  const first = await schoolClass(page, people, "Algebra 1", ["Leo S.", "Priya R."]);
  const second = await schoolClass(page, people, "Geometry");
  await api(page, "POST", `classes/${second.id}/students`, { students: [{ studentId: first.students[0]!.id }] });

  const { other, close } = await otherBrowser(browser, page, people, "case");
  await press(other, link(other, "Caseload"));
  await expect(heading(other, "Your caseload")).toBeVisible();
  await type(other, other.getByLabel("Student's name"), "Leo");
  await press(other, button(other, "Search"));
  await expect(other.getByRole("list", { name: "Students found" })).toContainText("Leo S.");
  await press(other, button(other, "Ask for Leo S."));
  await expect(other.getByRole("list", { name: "Waiting for an answer" })).toContainText("Leo S.");
  await checkEverywhere(other, testInfo, "caseload-waiting");

  await page.goto(`/class/${first.id}/people`);
  await expect(page.getByRole("heading", { name: "Case manager requests" })).toBeVisible();
  await checkEverywhere(page, testInfo, "people-requests");
  await press(page, page.getByRole("button", { name: /^Approve/ }));
  await expect(page.getByRole("status").filter({ hasText: "is now a case manager" })).toBeVisible();

  await other.reload();
  const mine = other.getByRole("list", { name: "Students on your caseload" });
  await expect(mine).toContainText("Algebra 1, Geometry");
  await press(other, link(other, "Leo S."));
  await expect(heading(other, "Leo S.")).toBeVisible();
  await expect(other.getByRole("region", { name: "Algebra 1" })).toBeVisible();
  await expect(other.getByRole("region", { name: "Geometry" })).toBeVisible();
  await checkEverywhere(other, testInfo, "caseload-student");
  await press(other, button(other, "Supports"));
  await press(other, other.getByRole("dialog").getByRole("button", { name: "Save" }));
  await press(other, link(other, "Goals in Geometry"));
  await expect(other.getByRole("list", { name: "Students and their goals" })).toContainText("Leo S.");
  await expect(button(other, "Add a goal")).toBeVisible();
  // Only their student, and no class settings.
  await press(other, link(other, "Students"));
  await expect(other.getByRole("list", { name: "Students" })).not.toContainText("Priya R.");
  await expect(link(other, "Class settings")).toHaveCount(0);
  await close();
});

test("an admin opens a student, read-only, and it is written in the admin log", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  await page.goto("/");
  const { other, close } = await otherBrowser(browser, page, people, "staff");
  await schoolClass(other, people, "Algebra 1", ["Leo S."]);
  await close();

  await signedIn(page, people, "admin");
  await press(page, link(page, "Admin"));
  await expect(heading(page, "Admin")).toBeVisible();
  await checkEverywhere(page, testInfo, "admin");
  await press(page, page.getByRole("main").getByRole("link", { name: people.school.name }));
  await expect(page.getByRole("list", { name: "Teachers" })).toContainText("Maximiliano-Alexander V.");
  await expect(page.getByRole("list", { name: "Students" })).toContainText("Leo S.");
  await checkEverywhere(page, testInfo, "admin-school");

  await press(page, link(page, "Goals in Algebra 1, Leo S."));
  await expect(page.getByText("You are looking as an admin")).toBeVisible();
  await expect(page.getByRole("list", { name: "Students and their goals" })).toContainText("Leo S.");
  await expect(button(page, "Add a goal")).toHaveCount(0);
  await checkEverywhere(page, testInfo, "admin-goals");
  await press(page, link(page, "Students"));
  await press(page, button(page, "Actions for Leo S."));
  await expect(page.getByRole("menuitem", { name: "Delete the student" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await choose(page, button(page, "Actions for Leo S."), "Supports");
  await expect(page.getByRole("dialog").getByText("You can look at these, not change them.")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Save" })).toHaveCount(0);
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Close" }).last());
  await press(page, link(page, "Back to the admin page"));
  await expect(page.getByRole("list", { name: "Admin log" })).toContainText("opened Leo S.");
});

test("folders in My boards: make, move a board in by menu, rename and delete", async ({ page, people }, testInfo) => {
  test.setTimeout(240_000);
  await signedIn(page, people, "staff");
  await api(page, "POST", "boards", { organizationId: people.school.id, name: "Fractions" });
  await press(page, link(page, "My boards"));
  await expect(heading(page, "My boards")).toBeVisible();
  await press(page, button(page, "New folder"));
  await type(page, page.getByRole("dialog").getByLabel("Folder name"), "Unit 1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Folders" })).toContainText("Unit 1");

  await press(page, button(page, "Options for Fractions"));
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Move to folder" }));
  await page.getByRole("dialog").getByLabel("Move to").selectOption({ label: "Unit 1" });
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Move", exact: true }));
  await expect(page.getByRole("list", { name: "Boards" })).not.toContainText("Fractions");
  await press(page, button(page, "Folder: Unit 1"));
  await expect(page.getByRole("list", { name: "Boards" })).toContainText("Fractions");
  await expect(page.getByRole("navigation", { name: "Folder path" })).toContainText("Unit 1");
  await checkEverywhere(page, testInfo, "folder-open");
  await press(page, button(page, "All boards"));

  await press(page, button(page, "Options for folder Unit 1"));
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Rename" }));
  await type(page, page.getByRole("dialog").getByLabel("Folder name"), "Unit one");
  await page.keyboard.press("Enter");
  await expect(button(page, "Folder: Unit one")).toBeVisible();
  await checkEverywhere(page, testInfo, "folders");

  await press(page, button(page, "Options for folder Unit one"));
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Delete" }));
  await press(page, page.getByRole("dialog").getByRole("button", { name: "Delete folder" }));
  await expect(page.getByRole("list", { name: "Boards" })).toContainText("Fractions");
  await expect(page.getByRole("list", { name: "Folders" })).toHaveCount(0);
});

test("the owner makes a district and puts a school in it", async ({ page, people }, testInfo) => {
  test.setTimeout(150_000);
  await signedIn(page, people, "owner");
  await page.goto("/class/licenses");
  const name = `North District ${people.set}`;
  // The list above grows with every test on this bench: too long to Tab through.
  await page.getByLabel("District name").fill(name);
  await press(page, button(page, "Make the district"));
  await expect(page.getByRole("status").filter({ hasText: "Made the district" })).toBeVisible();
  await page.getByLabel("Find a school").fill(people.school.name);
  await page.getByLabel(`District of ${people.school.name}`).selectOption({ label: name });
  await press(page, button(page, `Save district of ${people.school.name}`));
  await expect(page.getByRole("status").filter({ hasText: "Saved the district" })).toBeVisible();
  await checkEverywhere(page, testInfo, "licenses-districts");
});

test("paying by card: a choice of plans, the adult box, the way back and managing it", async ({
  page,
  people,
}, testInfo) => {
  test.setTimeout(180_000);
  // Card payment switched on, standing for a site with Stripe's keys.
  await page.route("**/api/auth/providers", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), billing: true } });
  });
  await signedIn(page, people, "staff");
  await page.goto("/plans");
  await expect(button(page, "Subscribe: $60 a year")).toBeVisible();
  await press(page, button(page, "Subscribe: $7 a month"));
  await expect(page.getByRole("alert")).toContainText("Tick the box first.");
  await expect(page.getByRole("checkbox", { name: "I'm a teacher or tutor, 18 or older" })).toBeVisible();
  await checkEverywhere(page, testInfo, "plans-paying");
  await page.goto("/class?billing=done");
  await expect(page.getByRole("status").filter({ hasText: "your plan starts in a moment" })).toBeVisible();
  await checkEverywhere(page, testInfo, "home-paid");
  await press(page, button(page, "Your account"));
  await expect(page.getByRole("dialog")).toContainText("Sign out everywhere");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Manage payment" })).toHaveCount(0);
});

test("the demo class shows the plans and an example caseload", async ({ page }, testInfo) => {
  await page.goto("/class/demo");
  await expect(link(page, "Plans and prices")).toHaveAttribute("href", "/plans");
  await press(page, link(page, "Caseload"));
  await expect(heading(page, "Your caseload")).toBeVisible();
  await expect(page.getByRole("list", { name: "Students on your caseload" }).getByRole("listitem")).toHaveCount(1);
  await checkEverywhere(page, testInfo, "demo-caseload");
});

test("the owner invites a district's admin, who then invites a teacher into one of its schools", async ({
  page,
  people,
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  await signedIn(page, people, "owner");
  const district = await api<{ id: string }>(page, "POST", "licenses/districts", {
    name: `South District ${people.set}`,
  });
  await api(page, "PUT", `organizations/${people.school.id}/district`, { districtId: district.id });
  await page.goto("/class/licenses");
  // The list grows with every test on this bench: too long to Tab through.
  await page.getByLabel("Find a school").fill(`South District ${people.set}`);
  await page.getByRole("button", { name: `Invite an admin for South District ${people.set}` }).click();
  const dialog = page.getByRole("dialog");
  await type(page, dialog.getByLabel("Email address"), "nobody");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("doesn't look like an email address");
  await type(page, dialog.getByLabel("Email address"), people.people.stranger.person.email!);
  await checkEverywhere(page, testInfo, "licenses-invite-admin");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Invited" })).toBeVisible();
  await expect(page.getByText(`Admin invited: ${people.people.stranger.person.email}`)).toBeVisible();
  await checkEverywhere(page, testInfo, "licenses-invited");

  // The new admin signs in, and opens a school of the district they don't belong to.
  const { other, close } = await otherBrowser(browser, page, people, "stranger");
  await press(other, link(other, "Admin"));
  await press(other, other.getByRole("main").getByRole("link", { name: `South District ${people.set}` }));
  await expect(other.getByRole("list", { name: "Schools" })).toContainText(people.school.name);
  await checkEverywhere(other, testInfo, "admin-district-schools");
  await press(other, link(other, `People and invitations, ${people.school.name}`));
  await expect(heading(other, people.school.name)).toBeVisible();
  await expect(other.getByRole("list", { name: "People" })).toContainText(people.people.staff.person.name!);
  await type(other, other.getByLabel("Email address"), "new.teacher@example.test");
  await press(other, button(other, "Invite"));
  await expect(other.getByRole("list", { name: "Waiting invitations" })).toContainText("new.teacher@example.test");
  await checkEverywhere(other, testInfo, "district-admin-school-people");
  await close();

  // Signed in now, so no longer waiting.
  await page.reload();
  await page.getByLabel("Find a school").fill(`South District ${people.set}`);
  await expect(page.getByRole("list", { name: "Organizations" })).toContainText(`South District ${people.set}`);
  await expect(page.getByText(`Admin invited: ${people.people.stranger.person.email}`)).toHaveCount(0);
});
