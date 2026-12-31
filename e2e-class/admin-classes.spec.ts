// A school admin puts a teacher on a class whose teacher has left, without seeing its students.
import {
  button,
  checkScreen,
  expect,
  heading,
  link,
  LONG_CLASS,
  otherBrowser,
  press,
  schoolClass,
  signedIn,
  tabTo,
  test,
} from "./helpers";

test("an admin adds a teacher to a class and removes the one who left", async ({ page, people, browser }, testInfo) => {
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, LONG_CLASS, ["Maya R."]);
  const { admin, staff, second: helper } = people.people;

  const second = await otherBrowser(browser, page, people, "admin");
  const at = second.other;
  await press(at, link(at, people.school.name));
  await expect(heading(at, people.school.name)).toBeFocused();
  const staffOf = at.getByRole("list", { name: `Staff of ${LONG_CLASS}` });
  await expect(staffOf).toContainText(staff.person.name!);
  await expect(at.getByText("Maya R.")).toHaveCount(0);
  await expect(at.getByText("Tab to a class's buttons")).toBeVisible();
  await checkScreen(at, testInfo, "school-classes");

  // The last teacher can't be taken off until there is another.
  await press(at, button(at, `Remove ${staff.person.name} from ${LONG_CLASS}`));
  const remove = at.getByRole("dialog", { name: "Remove this person from the class?" });
  await press(at, remove.getByRole("button", { name: "Remove" }));
  await expect(remove.getByRole("alert")).toContainText("A class always needs a teacher or co-teacher");
  await press(at, remove.getByRole("button", { name: "Keep them" }));

  await press(at, button(at, `Add a teacher to ${LONG_CLASS}`));
  const add = at.getByRole("dialog", { name: "Add a teacher" });
  await tabTo(at, add.getByLabel("Who"));
  await add.getByLabel("Who").selectOption({ label: `${helper.person.name} (${helper.person.email})` });
  await checkScreen(at, testInfo, "add-teacher");
  await press(at, add.getByRole("button", { name: "Add" }));
  await expect(staffOf.getByRole("listitem")).toHaveCount(2);

  await press(at, button(at, `Remove ${staff.person.name} from ${LONG_CLASS}`));
  await press(at, remove.getByRole("button", { name: "Remove" }));
  await expect(staffOf.getByRole("listitem")).toHaveCount(1);
  await expect(heading(at, people.school.name)).toBeFocused();
  const log = at.getByRole("list", { name: "Access log" });
  await expect(log).toContainText(`${admin.person.name} added ${helper.person.name} to the teachers of ${LONG_CLASS}.`);
  await expect(log).toContainText(`removed ${staff.person.name} from the staff of ${LONG_CLASS}.`);
  await second.close();

  // The new teacher has the class, its students and the log's line.
  const third = await otherBrowser(browser, page, people, "second");
  await third.other.goto(`/class/${made.id}`);
  await expect(third.other.getByRole("list", { name: "Students" })).toContainText("Maya R.");
  await third.close();
});
