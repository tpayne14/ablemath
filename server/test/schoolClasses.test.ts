// A school admin putting a teacher on a class (the owner's decision, 27 December 2026), on the deployed bundle.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseErrorBody } from "../../shared/api";
import { parseAccessLog, parseSchoolClasses } from "../../shared/replies";
import type { Browser, Reply } from "./client";
import { addStudents, makeClass, startSchool, type School } from "./school";

let school: School;
let org: string;
type Person = Awaited<ReturnType<School["teacher"]>>;
let boss: Person;
let tess: Person;
let cole: Person;
let amy: Person;
let elsewhere: Person;

beforeAll(async () => {
  school = await startSchool();
});
afterAll(() => school?.mf.dispose());

beforeEach(async () => {
  await school.reset();
  org = await school.organization();
  boss = await school.teacher(org, "boss", { admin: true });
  tess = await school.teacher(org, "tess");
  cole = await school.teacher(org, "cole");
  amy = await school.teacher(org, "amy");
  elsewhere = await school.teacher(await school.organization(), "elsewhere", { admin: true });
});

const code = (reply: Reply) => [reply.status, parseErrorBody(reply.json).error.code];
const list = async (who: Browser) =>
  parseSchoolClasses((await who.get(`/api/organizations/${org}/classes`)).json).classes;
const assign = (who: Browser, classId: string, userId: string, role = "teacher") =>
  who.post(`/api/classes/${classId}/school-staff`, { userId, role });
const unassign = (who: Browser, classId: string, userId: string) =>
  who.send("DELETE", `/api/classes/${classId}/school-staff/${userId}`);
const lines = async () =>
  (
    await school.db
      .prepare("SELECT actor_id, action, target_id FROM access_log WHERE target_kind = 'staff' ORDER BY rowid")
      .all()
  ).results;

async function aClass() {
  const made = await makeClass(tess.browser, org);
  const [sam] = await addStudents(tess.browser, made.id, "Sam K.");
  await tess.browser.post(`/api/classes/${made.id}/staff`, { email: amy.email, role: "co-teacher" });
  return { ...made, sam: sam! };
}

describe("a school admin and the school's classes", () => {
  it("lists names and staff, never students", async () => {
    const made = await aClass();
    const reply = await boss.browser.get(`/api/organizations/${org}/classes`);
    expect(parseSchoolClasses(reply.json).classes).toEqual([
      {
        id: made.id,
        name: "Algebra 1",
        organizationId: org,
        ended: false,
        staff: [
          { userId: tess.id, name: "tess", email: tess.email, role: "teacher" },
          { userId: amy.id, name: "amy", email: amy.email, role: "co-teacher" },
        ],
      },
    ]);
    expect(reply.text).not.toContain("Sam");
    expect(reply.text).not.toContain(made.sam.id);
  });

  it("answers everyone else as if there were nothing there", async () => {
    const made = await aClass();
    await tess.browser.post(`/api/classes/${made.id}/staff`, { email: cole.email, role: "co-teacher" });
    for (const who of [tess, cole, amy, elsewhere]) {
      expect(code(await who.browser.get(`/api/organizations/${org}/classes`))).toEqual([404, "not_found"]);
      expect(code(await assign(who.browser, made.id, who.id))).toEqual([404, "not_found"]);
      expect(code(await unassign(who.browser, made.id, amy.id))).toEqual([404, "not_found"]);
    }
    const { sessionFor } = await import("./client");
    const student = await sessionFor(school.mf, school.db, { studentId: made.sam.id });
    for (const reply of [
      await student.get(`/api/organizations/${org}/classes`),
      await assign(student, made.id, tess.id),
    ]) {
      expect([401, 404]).toContain(reply.status);
    }
    expect(await lines()).toEqual([]);
  });

  it("reads a class by being admin, and changes nothing", async () => {
    const made = await aClass();
    const c = `/api/classes/${made.id}`;
    for (const path of [
      c,
      `${c}/students`,
      `${c}/staff`,
      `${c}/given`,
      `${c}/export`,
      `${c}/access-log`,
      `/api/students/${made.sam.id}/profile`,
      `/api/students/${made.sam.id}/goals`,
    ]) {
      expect((await boss.browser.get(path)).status, path).toBe(200);
    }
    expect((await boss.browser.get(c)).json).toMatchObject({ role: null, as: "admin" });
    for (const reply of [
      await boss.browser.send("PATCH", c, { name: "Mine", version: 1 }),
      await boss.browser.post(`${c}/students`, { students: [{ name: "New" }] }),
      await boss.browser.post(`/api/students/${made.sam.id}/goals`, { body: {} }),
    ])
      expect(reply.status).toBeGreaterThanOrEqual(400);
    // Not in their own list of classes, and nothing of it in the log the class's teachers read.
    expect((await boss.browser.get("/api/classes")).json).toEqual({ classes: [] });
    const taught = parseAccessLog((await tess.browser.get(`${c}/access-log`)).json).lines;
    expect(taught.filter((line) => line.actor.name === "boss")).toEqual([]);
    expect(
      await school.db
        .prepare("SELECT COUNT(*) AS n FROM admin_access_log WHERE admin_id = ?1")
        .bind(boss.id)
        .first("n"),
    ).toBeGreaterThan(0);
  });

  it("gives a class whose teacher has left a new one, whose room its work counts toward", async () => {
    const made = await aClass();
    await unassign(boss.browser, made.id, amy.id);
    // Gone from the school's sign-in, say: the class can't be left without a lead.
    expect(code(await unassign(boss.browser, made.id, tess.id))).toEqual([409, "last_teacher"]);
    expect((await assign(boss.browser, made.id, cole.id)).status).toBe(201);
    expect((await unassign(boss.browser, made.id, tess.id)).status).toBe(200);
    expect((await boss.browser.send("DELETE", `/api/organizations/${org}/members/${tess.id}`)).status).toBe(200);
    expect((await cole.browser.get(`/api/classes/${made.id}/students`)).status).toBe(200);
    expect((await list(boss.browser))[0]!.staff.map((s) => [s.name, s.role])).toEqual([["cole", "teacher"]]);
    const { taught } = await import("../src/boards");
    const counted = await school.db.prepare(`SELECT ${"?1"} IN ${taught("?2")} AS yes`);
    expect(await counted.bind(made.id, cole.id).first("yes")).toBe(1);
    expect(await counted.bind(made.id, tess.id).first("yes")).toBe(0);
  });

  it("writes each change once, for the admin and the class's teacher to read", async () => {
    const made = await aClass();
    await assign(boss.browser, made.id, cole.id, "co-teacher");
    // Nothing changes, so nothing is written.
    await assign(boss.browser, made.id, cole.id, "co-teacher");
    await unassign(boss.browser, made.id, amy.id);
    expect(code(await unassign(boss.browser, made.id, amy.id))).toEqual([404, "not_found"]);
    expect(await lines()).toEqual([
      { actor_id: boss.id, action: "staff_assign", target_id: cole.id },
      { actor_id: boss.id, action: "staff_remove", target_id: amy.id },
    ]);
    for (const [who, path] of [
      [tess, `/api/classes/${made.id}/access-log`],
      [boss, `/api/organizations/${org}/access-log`],
    ] as const) {
      const read = parseAccessLog((await who.browser.get(path)).json).lines;
      expect(
        read
          .filter((l) => l.action.startsWith("staff_"))
          .map((l) => [l.action, l.actor.name, l.target.name, l.className, l.self]),
      ).toEqual(
        expect.arrayContaining([
          ["staff_assign", "boss", "cole", "Algebra 1", undefined],
          ["staff_remove", "boss", "amy", "Algebra 1", undefined],
        ]),
      );
    }
  });

  it("lets an admin put themself on a class, and says so in the log", async () => {
    const made = await aClass();
    expect((await assign(boss.browser, made.id, boss.id, "co-teacher")).status).toBe(201);
    expect((await boss.browser.get(`/api/classes/${made.id}/students`)).status).toBe(200);
    const read = parseAccessLog((await tess.browser.get(`/api/classes/${made.id}/access-log`)).json).lines;
    expect(read[0]).toMatchObject({ action: "staff_assign", target: { name: "boss" }, self: true });
  });

  it("keeps the school's line when the class is deleted, and forgets a deleted account", async () => {
    const made = await aClass();
    await assign(boss.browser, made.id, cole.id);
    await tess.browser.send("DELETE", `/api/classes/${made.id}`);
    expect(await school.db.prepare("SELECT class_id FROM access_log WHERE action = 'staff_assign'").first()).toEqual({
      class_id: null,
    });
    expect((await cole.browser.send("DELETE", "/api/me")).status).toBe(200);
    expect(await lines()).toEqual([{ actor_id: boss.id, action: "staff_assign", target_id: "deleted" }]);
  });

  it("takes an ended class, and a class whose license has ended, which stays read-only", async () => {
    const made = await aClass();
    await tess.browser.post(`/api/classes/${made.id}/end`, { version: made.version });
    expect((await assign(boss.browser, made.id, cole.id)).status).toBe(201);
    expect((await list(boss.browser))[0]!.ended).toBe(true);
    // A class still running, when the license has ended.
    const other = await makeClass(tess.browser, org, "Geometry");
    await school.db.prepare("UPDATE licenses SET ended_at = 1").run();
    expect((await assign(boss.browser, other.id, amy.id)).status).toBe(201);
    // The new teacher can download the records, and change nothing.
    expect((await amy.browser.get(`/api/classes/${other.id}/export`)).status).toBe(200);
    expect(code(await amy.browser.post(`/api/classes/${other.id}/students`, { students: [{ name: "New" }] }))).toEqual([
      409,
      "license_ended",
    ]);
    expect((await unassign(boss.browser, other.id, amy.id)).status).toBe(200);
  });

  it("only takes a current member of the school, as teacher or co-teacher", async () => {
    const made = await aClass();
    expect(code(await assign(boss.browser, made.id, elsewhere.id))).toEqual([404, "not_found"]);
    expect(code(await assign(boss.browser, made.id, cole.id, "aide"))).toEqual([400, "bad_request"]);
    await boss.browser.send("DELETE", `/api/organizations/${org}/members/${cole.id}`);
    expect(code(await assign(boss.browser, made.id, cole.id))).toEqual([404, "not_found"]);
    expect(await lines()).toEqual([]);
  });

  it("is for schools only", async () => {
    const own = await school.organization("individual");
    const solo = await school.teacher(own, "solo", { admin: true });
    expect(code(await solo.browser.get(`/api/organizations/${own}/classes`))).toEqual([404, "not_found"]);
  });
});
