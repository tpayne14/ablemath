// The account tiers (docs/tiers-plan.md, step T2), on the deployed bundle against the made-up provider. Every name and
// address here is made up.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { APPROVAL_VERSION } from "../../shared/classes";
import { parseErrorBody } from "../../shared/api";
import { parseAllLicenses } from "../../shared/replies";
import { todayFor } from "../src/access/dates";
import { deleteStudentAccounts } from "../src/retention";
import { Browser, GOOGLE_BINDINGS, type Reply } from "./client";
import { boardUpdate } from "./keepingSchool";
import { makeProvider, type FakeProvider, type Person } from "./provider";
import { addStudents, makeClass, startSchool, type School } from "./school";
import { emailOf } from "./world";

const DAY = 86_400_000;
let school: School;
let invited: School;
let provider: FakeProvider;
let addresses = 0;

beforeAll(async () => {
  provider = await makeProvider();
  const bindings = { ...GOOGLE_BINDINGS, OWNER_EMAILS: emailOf("olive") };
  school = await startSchool({ ...bindings, SIGN_UP: "open" }, "server/src/index.ts", provider.handle);
  invited = await startSchool(bindings, "server/src/index.ts", provider.handle);
});
afterAll(async () => {
  await school?.mf.dispose();
  await invited?.mf.dispose();
});
beforeEach(async () => {
  for (const each of [school, invited]) {
    await each.reset();
    await each.db.batch(["sign_ins", "invitations"].map((t) => each.db.prepare(`DELETE FROM ${t}`)));
  }
});

const code = (reply: Reply) => {
  const { error, reason } = parseErrorBody(reply.json);
  return [reply.status, reason ?? error.code];
};
const NOT_FOUND = [404, "not_found"];
const ENDED = [409, "license_ended"];
const SCHOOL_ONLY = [403, "needs-school-license"];
const value = <T = number>(sql: string, ...bound: unknown[]) =>
  school.db
    .prepare(sql)
    .bind(...bound)
    .first<T>("n");
const count = (table: string, where = "true", ...bound: unknown[]) =>
  value(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bound);
const rows = async (sql: string, ...bound: unknown[]) =>
  (
    await school.db
      .prepare(sql)
      .bind(...bound)
      .all()
  ).results;
const ok = (reply: Reply, status = 200) => {
  expect(reply.status, reply.text).toBe(status);
  return reply.json as Record<string, never>;
};

const person = (who: string): Person => ({
  sub: `g-${who}`,
  email: `${who}@example.test`,
  email_verified: true,
  name: who,
});
const browser = (on = school) => new Browser(on.mf, `198.51.102.${++addresses % 250}`);

async function signIn(who: string, query = "&age13=1", on = school) {
  const b = browser(on);
  const landed = await b.signIn(provider, person(who), {}, query);
  return { b, landed };
}

interface Me {
  user: { id: string; age13?: boolean };
  organizations: { id: string; kind: string }[];
  trial?: { used: boolean; until?: string };
}
const me = async (b: Browser) => (await b.get("/api/auth/me")).json as Me;

describe("signing up", () => {
  it("is open only where the site says so, and to who says they are 13 or older", async () => {
    expect((await browser(invited).get("/api/auth/providers")).json).not.toHaveProperty("signUp");
    expect((await signIn("nina", "&age13=1", invited)).landed).toContain("sign-in=not-invited");
    expect(await invited.db.prepare("SELECT COUNT(*) AS n FROM users").first("n")).toBe(0);

    expect((await browser().get("/api/auth/providers")).json).toMatchObject({ signUp: "open" });
    expect((await signIn("nina", "")).landed).toContain("sign-in=not-invited");
    expect(await count("users")).toBe(0);
    const { b } = await signIn("nina");
    expect(await me(b)).toMatchObject({ user: { age13: true }, organizations: [], trial: { used: false } });
    expect(await count("users", "age13_confirmed_at IS NOT NULL")).toBe(1);
    // A free account of its own, not one made for a student: the student rule leaves it.
    expect(await count("student_accounts")).toBe(0);
    expect(await deleteStudentAccounts(school.db, Date.now() + 400 * DAY)).toBe(0);
    expect(await count("users")).toBe(1);
  });
});

describe("the trial", () => {
  it("starts with the first class, once, and leaves the class read-only when it ends", async () => {
    const { b } = await signIn("nina");
    const make = (extra: object = {}) => b.post("/api/classes", { name: "Mine", ...extra });
    expect(code(await make())).toEqual([400, "confirm-adult"]);
    expect(await count("organizations")).toBe(0);
    expect(code(await make({ confirmAdult: true }))).toEqual([409, "approval_needed"]);
    expect(await count("trials")).toBe(0);
    const [own] = (await me(b)).organizations;
    expect(own!.kind).toBe("individual");
    ok(await b.post(`/api/organizations/${own!.id}/approval`, { version: APPROVAL_VERSION }));
    expect(code(await make())).toEqual([400, "confirm-adult"]);
    const made = ok(await make({ confirmAdult: true }), 201) as unknown as { id: string };

    const until = todayFor(Date.now() + 29 * DAY);
    expect(await rows("SELECT tier, source, ends_on FROM licenses")).toEqual([
      { tier: "trial", source: "trial", ends_on: until },
    ]);
    expect(await count("trials", "adult_confirmed_at > 0")).toBe(1);
    expect(await me(b)).toMatchObject({ trial: { used: true, until } });
    // A second class is within it.
    ok(await b.post("/api/classes", { organizationId: own!.id, name: "Second" }), 201);

    // A school's features aren't in it: said to who teaches the class, and to nobody else.
    const [sam] = await addStudents(b, made.id, "Sam K.");
    const staff = `/api/classes/${made.id}/staff`;
    const links = `/api/students/${sam!.id}/case-managers`;
    const email = emailOf("tess");
    expect(code(await b.post(staff, { email, role: "co-teacher" }))).toEqual(SCHOOL_ONLY);
    expect(code(await b.post(links, { email }))).toEqual(SCHOOL_ONLY);
    expect(code(await b.post("/api/caseload/requests", { studentId: sam!.id }))).toEqual(SCHOOL_ONLY);
    const other = (await signIn("omar")).b;
    expect(code(await other.post(staff, { email, role: "co-teacher" }))).toEqual(NOT_FOUND);
    expect(code(await other.post(links, { email }))).toEqual(NOT_FOUND);
    expect(code(await other.post("/api/caseload/requests", { studentId: sam!.id }))).toEqual(NOT_FOUND);

    await school.db.prepare("UPDATE licenses SET starts_on = '2000-01-01', ends_on = '2000-01-30'").run();
    expect(code(await b.post("/api/classes", { organizationId: own!.id, name: "Third", confirmAdult: true }))).toEqual(
      ENDED,
    );
    expect(code(await b.post("/api/boards", { organizationId: own!.id, name: "B" }))).toEqual(ENDED);
    expect(code(await b.post(`/api/classes/${made.id}/students`, { students: [{ name: "No" }] }))).toEqual(ENDED);
    ok(await b.get(`/api/classes/${made.id}/students`));
  });
});

describe("folders for My boards", () => {
  it("are one's own, take a license to make, and keep what is in them when deleted", async () => {
    const org = await school.organization();
    const tess = await school.teacher(org, "tess");
    const bea = await school.teacher(org, "bea");
    const folder = async (name: string, parentId: string | null = null) =>
      ok(await tess.browser.post("/api/folders", { organizationId: org, parentId, name }), 201) as unknown as {
        id: string;
        version: number;
      };
    const unit = await folder("Unit 1");
    const inner = await folder("Lesson", unit.id);
    const board = ok(await tess.browser.post("/api/boards", { organizationId: org, name: "B" }), 201) as unknown as {
      id: string;
    };
    ok(await tess.browser.post(`/api/boards/${board.id}/updates?id=board-update-1`, boardUpdate()));
    const put = (who: Browser, folderId: string | null) =>
      who.send("PUT", `/api/boards/${board.id}/folder`, { folderId });
    expect(ok(await put(tess.browser, inner.id))).toMatchObject({ folderId: inner.id });
    expect(code(await put(bea.browser, null))).toEqual(NOT_FOUND);
    expect(code(await bea.browser.send("PATCH", `/api/folders/${unit.id}`, { name: "x", version: 1 }))).toEqual(
      NOT_FOUND,
    );
    expect((await bea.browser.get("/api/folders")).json).toEqual({ folders: [] });
    // Never into itself.
    expect(
      code(await tess.browser.send("PATCH", `/api/folders/${unit.id}`, { parentId: inner.id, version: 1 })),
    ).toEqual([409, "conflict"]);

    ok(await tess.browser.send("DELETE", `/api/folders/${inner.id}`));
    expect(await value<string>("SELECT folder_id AS n FROM boards WHERE id = ?1", board.id)).toBe(unit.id);

    await school.db.prepare("UPDATE licenses SET ended_at = 1").run();
    expect(code(await tess.browser.post("/api/folders", { organizationId: org, parentId: null, name: "No" }))).toEqual(
      ENDED,
    );
    expect(code(await put(tess.browser, null))).toEqual(ENDED);
    ok(await tess.browser.get("/api/folders"));
    ok(await tess.browser.send("DELETE", `/api/folders/${unit.id}`));
    expect(await count("boards")).toBe(1);
  });
});

/** A school: a teacher with two classes that Sam is in, another teacher, a case manager and an admin. */
async function aSchool() {
  const org = await school.organization();
  const tess = await school.teacher(org, "tess");
  const bea = await school.teacher(org, "bea");
  const casey = await school.teacher(org, "casey");
  const ada = await school.teacher(org, "ada", { admin: true });
  const first = await makeClass(tess.browser, org, "Algebra");
  const [sam, lee] = await addStudents(tess.browser, first.id, "Sam K.", "Lee M.");
  const second = await makeClass(tess.browser, org, "Geometry");
  await addStudents(tess.browser, second.id, { studentId: sam!.id });
  return { org, tess, bea, casey, ada, first, second, sam: sam!, lee: lee! };
}

describe("a case manager's caseload", () => {
  it("is asked for, answered by who teaches the student, and reaches them in every class and no further", async () => {
    const s = await aSchool();
    const found = ok(await s.casey.browser.get("/api/caseload/students?q=sam"));
    expect(found).toMatchObject({ students: [{ id: s.sam.id, name: "Sam K.", organizationId: s.org }] });
    const asked = ok(await s.casey.browser.post("/api/caseload/requests", { studentId: s.sam.id }), 201);
    expect(ok(await s.casey.browser.get("/api/caseload"))).toMatchObject({
      students: [],
      requests: [{ id: asked.id, studentId: s.sam.id }],
    });
    expect(ok(await s.tess.browser.get("/api/caseload"))).toMatchObject({ toAnswer: [{ userName: "casey" }] });
    expect(ok(await s.ada.browser.get("/api/caseload"))).toMatchObject({ toAnswer: [{ userName: "casey" }] });
    const approve = `/api/caseload/requests/${asked.id}/approve`;
    expect(code(await s.bea.browser.post(approve))).toEqual(NOT_FOUND);
    expect(code(await s.casey.browser.post(approve))).toEqual(NOT_FOUND);
    ok(await s.tess.browser.post(approve));

    expect(ok(await s.casey.browser.get("/api/caseload"))).toMatchObject({
      students: [{ id: s.sam.id, classes: [{ name: "Algebra" }, { name: "Geometry" }] }],
      requests: [],
    });
    for (const made of [s.first, s.second]) {
      const list = ok(await s.casey.browser.get(`/api/classes/${made.id}/students`));
      expect(list.students).toMatchObject([{ id: s.sam.id }]);
    }
    const c = `/api/classes/${s.first.id}`;
    for (const reply of [
      await s.casey.browser.get(`/api/students/${s.lee.id}/goals`),
      await s.casey.browser.get(`${c}/staff`),
      await s.casey.browser.post(`${c}/students`, { students: [{ name: "New" }] }),
      await s.casey.browser.send("PATCH", c, { name: "Mine", version: 1 }),
      await s.casey.browser.send("PATCH", `/api/students/${s.sam.id}`, { name: "Sam", version: 1 }),
    ])
      expect(code(reply)).toEqual(NOT_FOUND);
    const profile = { extraTime: 2, hints: true, calculator: false, fewerQuestions: false, version: 0 };
    ok(await s.casey.browser.send("PUT", `/api/students/${s.sam.id}/profile`, profile));
    ok(await s.casey.browser.get(`/api/students/${s.sam.id}/goals`));

    ok(await s.casey.browser.send("DELETE", `/api/caseload/${s.sam.id}/${s.casey.id}`));
    expect(code(await s.casey.browser.get(`${c}/students`))).toEqual(NOT_FOUND);
    expect(await rows("SELECT action FROM access_log WHERE action LIKE 'case%' AND class_id = ?1", s.first.id)).toEqual(
      [{ action: "case_add" }, { action: "case_remove" }],
    );
  });

  it("can be asked for, declined, and taken back", async () => {
    const s = await aSchool();
    const ask = async () => ok(await s.casey.browser.post("/api/caseload/requests", { studentId: s.sam.id }), 201).id;
    ok(await s.ada.browser.post(`/api/caseload/requests/${await ask()}/decline`));
    const again = await ask();
    expect(code(await s.bea.browser.post(`/api/caseload/requests/${again}/decline`))).toEqual(NOT_FOUND);
    ok(await s.casey.browser.post(`/api/caseload/requests/${again}/decline`));
    expect(await count("caseload_requests")).toBe(0);
    expect(await count("caseloads")).toBe(0);
  });
});

describe("admins and districts", () => {
  async function aDistrict() {
    const s = await aSchool();
    const elsewhere = await school.organization();
    const olive = await school.teacher(elsewhere, "olive");
    const make = async (name: string) =>
      ok(await olive.browser.post("/api/licenses/districts", { name }), 201).id as unknown as string;
    const district = await make("A district");
    const otherDistrict = await make("Another district");
    ok(await olive.browser.send("PUT", `/api/organizations/${s.org}/district`, { districtId: district }));
    const chief = await school.teacher(district, "chief", { admin: true });
    const stranger = await school.teacher(otherDistrict, "sol", { admin: true });
    return { ...s, olive, district, chief, stranger };
  }

  it("license a district's schools", async () => {
    const s = await aDistrict();
    await school.db.prepare("DELETE FROM licenses WHERE organization_id = ?1").bind(s.org).run();
    const make = () => s.tess.browser.post("/api/classes", { organizationId: s.org, name: "New" });
    expect(code(await make())).toEqual(ENDED);
    const days = { startsOn: todayFor(Date.now() - DAY), endsOn: todayFor(Date.now() + DAY), note: "" };
    const path = `/api/organizations/${s.district}/licenses`;
    expect(code(await s.olive.browser.post(path, { ...days, tier: "educator" }))).toEqual([400, "bad_request"]);
    ok(await s.olive.browser.post(path, { ...days, tier: "district" }), 201);
    ok(await make(), 201);
  });

  it("read everything of their schools, change nothing, and are written down where teachers don't look", async () => {
    const s = await aDistrict();
    const c = `/api/classes/${s.first.id}`;
    for (const admin of [s.chief, s.ada]) {
      for (const path of [
        c,
        `${c}/students`,
        `${c}/export`,
        `/api/students/${s.sam.id}/goals`,
        `/api/organizations/${s.org}/students`,
        `/api/organizations/${s.org}/teachers`,
        `/api/organizations/${s.org}/teachers/${s.tess.id}`,
      ])
        ok(await admin.browser.get(path));
      expect(code(await admin.browser.send("PATCH", c, { name: "Mine", version: 1 }))).toEqual(NOT_FOUND);
      expect(code(await admin.browser.post(`${c}/students`, { students: [{ name: "No" }] }))).toEqual(NOT_FOUND);
    }
    const students = ok(await s.chief.browser.get(`/api/organizations/${s.district}/students`));
    expect(students.students).toHaveLength(2);
    for (const path of [c, `/api/organizations/${s.org}/students`, `/api/organizations/${s.district}/teachers`]) {
      expect(code(await s.stranger.browser.get(path))).toEqual(NOT_FOUND);
    }
    // A school's admin doesn't reach the district.
    expect(code(await s.ada.browser.get(`/api/organizations/${s.district}/students`))).toEqual(NOT_FOUND);

    const log = ok(await s.chief.browser.get(`/api/admin/access-log?organization=${s.district}`));
    const lines = log.lines as unknown as { admin: string; target: { kind: string } }[];
    expect(new Set(lines.map((l) => l.admin))).toEqual(new Set(["ada", "chief"]));
    expect(new Set(lines.map((l) => l.target.kind))).toEqual(new Set(["class", "student", "teacher", "organization"]));
    expect(code(await s.tess.browser.get(`/api/admin/access-log?organization=${s.org}`))).toEqual(NOT_FOUND);
    expect(await count("access_log", "actor_id IN (?1, ?2)", s.ada.id, s.chief.id)).toBe(0);
  });
});

describe("a district admin and the people of its schools", () => {
  it("invites, removes and staffs as the school's admin does, and no other district's admin can", async () => {
    const olive = await school.teacher(await school.organization(), "olive");
    const make = async (name: string) =>
      ok(await olive.browser.post("/api/licenses/districts", { name }), 201).id as unknown as string;
    const district = await make("A district");
    const otherDistrict = await make("Another district");
    const org = await school.organization();
    ok(await olive.browser.send("PUT", `/api/organizations/${org}/district`, { districtId: district }));
    const chief = await school.teacher(district, "chief", { admin: true });
    const sol = await school.teacher(otherDistrict, "sol", { admin: true });
    const ada = await school.teacher(org, "ada", { admin: true });
    const tess = await school.teacher(org, "tess");
    const amy = await school.teacher(org, "amy");
    const made = await makeClass(tess.browser, org, "Algebra 1");
    const members = `/api/organizations/${org}/members`;
    const invite = { email: "new@example.test", organizationId: org, admin: true };

    for (const path of [members, `/api/invitations?organization=${org}`, `/api/organizations/${org}/access-log`]) {
      ok(await chief.browser.get(path));
      expect(code(await sol.browser.get(path))).toEqual(NOT_FOUND);
    }
    expect(code(await sol.browser.post("/api/invitations", invite))).toEqual(NOT_FOUND);
    expect(code(await sol.browser.send("DELETE", `${members}/${amy.id}`))).toEqual(NOT_FOUND);
    const staff = `/api/classes/${made.id}/school-staff`;
    expect(code(await sol.browser.post(staff, { userId: amy.id, role: "co-teacher" }))).toEqual(NOT_FOUND);

    const invitation = ok(await chief.browser.post("/api/invitations", invite), 201);
    expect(code(await sol.browser.post(`/api/invitations/${invitation.id as unknown as string}/withdraw`))).toEqual(
      NOT_FOUND,
    );
    ok(await chief.browser.post(`/api/invitations/${invitation.id as unknown as string}/withdraw`));
    ok(await chief.browser.post(staff, { userId: amy.id, role: "co-teacher" }), 201);
    // The school's log names the district's admin, who isn't one of its members.
    const log = ok(await ada.browser.get(`/api/organizations/${org}/access-log`));
    const lines = log.lines as unknown as { action: string; actor: { name: string | null } }[];
    expect(lines.find((l) => l.action === "staff_assign")?.actor.name).toBe("chief");
    ok(await chief.browser.send("DELETE", `${staff}/${amy.id}`));
    ok(await chief.browser.send("DELETE", `${members}/${amy.id}`));
    // The school keeps an admin of its own, whoever asks.
    expect((await chief.browser.send("DELETE", `${members}/${ada.id}`)).status).toBe(409);
    // A school's admin still reaches only their own school.
    expect(code(await ada.browser.get(`/api/organizations/${district}/members`))).toEqual(NOT_FOUND);
  });

  it("is invited by the app's owner, whose list shows who is waiting", async () => {
    const id = await school.organization();
    const boss = await school.teacher(id, "olive");
    const district = ok(await boss.browser.post("/api/licenses/districts", { name: "A district" }), 201)
      .id as unknown as string;
    const invited = ok(
      await boss.browser.post("/api/invitations", {
        email: "chief@example.test",
        organizationId: district,
        admin: true,
      }),
      201,
    );
    const listed = async () =>
      parseAllLicenses((await boss.browser.get("/api/licenses")).json).organizations.find((o) => o.id === district)!
        .adminInvitations;
    expect(await listed()).toEqual([invited]);
    ok(await boss.browser.post(`/api/invitations/${invited.id as unknown as string}/withdraw`));
    expect(await listed()).toEqual([]);
  });
});

describe("moving a class into a school", () => {
  it("takes its students, work and log along, and leaves a copy of a student with another class behind", async () => {
    const org = await school.organization();
    const own = await school.organization("individual");
    const tess = await school.teacher(org, "tess");
    await school.join(own, tess.id, true);
    ok(await tess.browser.post(`/api/organizations/${own}/approval`, { version: APPROVAL_VERSION }));
    const moving = await makeClass(tess.browser, own, "Moving");
    const staying = await makeClass(tess.browser, own, "Staying");
    const [sam, lee] = await addStudents(tess.browser, moving.id, "Sam K.", "Lee M.");
    await addStudents(tess.browser, staying.id, { studentId: sam!.id });

    const path = `/api/classes/${moving.id}/move`;
    const other = await school.organization();
    expect(code(await tess.browser.post(path, { organizationId: other }))).toEqual(NOT_FOUND);
    expect(code(await tess.browser.post(path, { organizationId: own }))).toEqual(NOT_FOUND);
    const moved = ok(await tess.browser.post(path, { organizationId: org }));
    expect(moved).toMatchObject({ id: moving.id, organizationId: org });

    const names = async (classId: string) =>
      (ok(await tess.browser.get(`/api/classes/${classId}/students`)).students as unknown as { name: string }[])
        .map((s) => s.name)
        .sort();
    expect(await names(moving.id)).toEqual(["Lee M.", "Sam K."]);
    expect(await names(staying.id)).toEqual(["Sam K."]);
    expect(await value<string>("SELECT organization_id AS n FROM students WHERE id = ?1", lee!.id)).toBe(org);
    expect(await value<string>("SELECT organization_id AS n FROM students WHERE id = ?1", sam!.id)).toBe(own);
    expect(await count("students", "organization_id = ?1", org)).toBe(2);
    expect(await rows("SELECT organization_id FROM access_log WHERE action = 'class_move' ORDER BY class_id")).toEqual(
      expect.arrayContaining([{ organization_id: own }, { organization_id: org }]),
    );
  });
});
