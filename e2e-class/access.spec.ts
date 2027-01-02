// Switch scanning and dwell on the student's pages (handoff step F2), with the board's own code: a student who can't
// use their hands for a mouse or keyboard can still type their code and sign out.
import type { Page } from "@playwright/test";
import {
  button,
  confirmNotice,
  expect,
  heading,
  newCode,
  schoolClass,
  signedIn,
  studentBrowser,
  test,
} from "./helpers";
import type { BenchSet } from "../server/test/bench/types";
import { choose, labelText } from "../e2e/scan";

async function student(page: Page, people: BenchSet, browser: import("@playwright/test").Browser, settings: object) {
  await signedIn(page, people, "staff");
  const made = await schoolClass(page, people, "Algebra 1", ["Maya R."]);
  const code = await newCode(page, made.id, made.students[0]!.id);
  const device = await studentBrowser(browser, page, people);
  await device.context.addInitScript((values) => {
    if (!localStorage.getItem("ablemath-settings")) {
      localStorage.setItem("ablemath-settings", JSON.stringify({ state: values, version: 25 }));
    }
  }, settings);
  await device.student.goto("/join");
  await expect(heading(device.student, "Join your class")).toBeFocused();
  return { ...device, code };
}

test("two switches reach every control, type into a box and sign in", async ({ page, people, browser }) => {
  const {
    student: s,
    context,
    code,
  } = await student(page, people, browser, {
    scanning: "two",
    scanKeyNext: " ",
    scanKeySelect: "Enter",
    typingKeys: "scan",
  });
  await s.keyboard.press("Enter");
  await choose(s, "Page");
  await choose(s, /Your personal code and/);
  await choose(s, "Your personal code");
  const box = s.getByLabel("Your personal code");
  await expect(box).toBeFocused();
  await choose(s, "Keyboard");
  await expect(s.getByTestId("big-keyboard")).toBeVisible();
  // The ring goes to its keys by itself, a moment after it comes in.
  await expect.poll(() => labelText(s)).toBe("On-screen keyboard");
  await choose(s, "On-screen keyboard");
  await choose(s, "Letters, first row");
  await choose(s, "q");
  await expect(box).toHaveValue("q");

  // The rest typed by the device, then the button chosen by switch.
  await box.fill(code);
  await s.evaluate(() => (document.activeElement as HTMLElement).blur());
  await choose(s, "Page");
  await choose(s, /Your personal code and/);
  await choose(s, "Join with my code");
  await expect(heading(s, "Before you start")).toBeVisible();
  await context.close();
});

test("dwell presses the controls, puts the cursor in a box and types", async ({ page, people, browser }) => {
  const { student: s, context, code } = await student(page, people, browser, { dwell: true, dwellMs: 500 });
  const rest = async (target: import("@playwright/test").Locator) => {
    await s.mouse.move(1, 1);
    await target.scrollIntoViewIfNeeded();
    await target.hover();
  };
  await rest(s.getByRole("radio", { name: "My own device" }));
  await expect(s.getByRole("radio", { name: "My own device" })).toBeChecked();
  const box = s.getByLabel("Your personal code");
  await rest(box);
  await expect(box).toBeFocused();
  await rest(s.getByTestId("dwell-typing-panel").getByRole("button", { name: "Keyboard" }));
  const keyboard = s.getByTestId("big-keyboard");
  await expect(keyboard).toBeVisible();
  await rest(keyboard.getByRole("button", { name: "q", exact: true }));
  await expect(box).toHaveValue("q");
  await box.fill(code);
  await s.keyboard.press("Enter");
  await confirmNotice(s);
  // The notice has a Sign out of its own: wait for the student's page.
  await expect(heading(s, "Hello, Maya R.")).toBeVisible();
  await rest(button(s, "Sign out"));
  await expect(heading(s, "Join your class")).toBeFocused();
  await context.close();
});
