// Students who sign in with their school Google account (docs/student-accounts-plan.md, step SA1), on the deployed
// bundle against the made-up provider. Every name and address here is made up.
import fc from "fast-check";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { NOTICE_VERSION } from "../../shared/join";
import { newId } from "../src/ids";
import { deleteStudentAccounts } from "../src/retention";
import { Browser, GOOGLE_BINDINGS, sessionFor, SITE } from "./client";
import { makeProvider, type FakeProvider, type Person } from "./provider";
import { addStudents, makeClass, startSchool, type School } from "./school";

const DAY = 86_400_000;
let school: School;
let provider: FakeProvider;
let addresses = 0;

beforeAll(async () => {
  provider = await makeProvider();
  school = await startSchool(GOOGLE_BINDINGS, "server/src/index.ts", provider.handle);
});
afterAll(() => school?.mf.dispose());
beforeEach(async () => {
  await school.reset();
  await school.db.batch(["sign_ins", "invitations"].map((t) => school.db.prepare(`DELETE FROM ${t}`)));
});

/** A browser at an address of its own, so tests don't share a rate limit. */
const browser = () => new Browser(school.mf, `198.51.101.${++addresses % 250}`);
const person = (who: string, name = "Maya Rivera"): Person => ({
  sub: `g-${who}`,
  email: `${who}@example.test`,
  email_verified: true,
  name,
});
const maya = person("maya");

const value = <T = number>(sql: string, ...bound: unknown[]) =>
  school.db
    .prepare(sql)
    .bind(...bound)
    .first<T>("n");
const count = (table: string, where = "true", ...bound: unknown[]) =>
  value(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bound);
const actions = async () =>
  (await school.db.prepare("SELECT action FROM access_log ORDER BY at, action").all<{ action: string }>()).results.map(
    (r) => r.action,
  );

/** A school with a teacher and a class, and the class's code open. */
async function setUp() {
  const org = await school.organization();
  const tess = await school.teacher(org, "tess");
  const made = await makeClass(tess.browser, org, "Algebra 1");
  const { code } = (await tess.browser.post(`/api/classes/${made.id}/code`)).json as { code: string };
  return { org, tess, made, code };
}

async function signIn(who: Person, query = "") {
  const b = browser();
  const landed = await b.signIn(provider, who, {}, query);
  return { b, landed };
}

interface Me {
  user: { id: string };
  organizations: unknown[];
  studentIn: { studentId: string; organization: { id: string }; classes: { id: string; name: string }[] }[];
}
const me = async (b: Browser) => (await b.get("/api/auth/me")).json as Me;
const as = (studentId: string) => ({ "X-AbleMath-Student": studentId });
const studentMe = (b: Browser, studentId?: string) => b.get("/api/student/me", studentId ? as(studentId) : {});

async function add(who: Browser, classId: string, students: unknown[]) {
  const reply = await who.post(`/api/classes/${classId}/students`, { students });
  return {
    status: reply.status,
    students: (reply.json as { students?: { id: string; name: string; email?: string; signsIn?: string }[] }).students!,
  };
}

/** Signed in with the code, asks to join, and is let in. */
async function joinAndAdmit(b: Browser, code: string, teacher: Browser, classId: string) {
  expect((await b.post("/api/join/class", { code })).status).toBe(201);
  const { waiting } = (await teacher.get(`/api/classes/${classId}/waiting`)).json as {
    waiting: { id: string; name: string; email?: string }[];
  };
  const answer = await teacher.post(`/api/classes/${classId}/waiting/${waiting[0]!.id}`, { admit: true });
  return { waiting, studentId: (answer.json as { studentId: string }).studentId, answer };
}

describe("making a student's account", () => {
  it("is for no one without an invitation, an added address or an open class code", async () => {
    const { code, made, tess } = await setUp();
    for (const query of ["", "&code=ZZZZZZ&return=/join"]) {
      const { landed, b } = await signIn(maya, query);
      expect(landed).toContain("sign-in=not-invited");
      expect(b.signedIn).toBe(false);
    }
    await tess.browser.send("DELETE", `/api/classes/${made.id}/code`);
    expect((await signIn(maya, `&code=${code}&return=/join`)).landed).toBe("/join?sign-in=not-invited");
    expect(await count("users", "subject = 'g-maya'")).toBe(0);
  });

  it("is made by a class code that is open, in a licensed space", async () => {
    const { code } = await setUp();
    await school.db.prepare("UPDATE licenses SET ends_on = '2000-02-01'").run();
    expect((await signIn(maya, `&code=${code}&return=/join`)).landed).toBe("/join?sign-in=not-invited");
    await school.db.prepare("UPDATE licenses SET ends_on = '2999-12-31'").run();
    const { landed, b } = await signIn(maya, `&code=${code.toLowerCase()}&return=/join`);
    expect(landed).toBe("/join");
    const found = await me(b);
    expect([found.organizations, found.studentIn]).toEqual([[], []]);
    expect(await count("student_accounts")).toBe(1);
  });

  it("is not made for an address the provider doesn't vouch for", async () => {
    const { made, tess } = await setUp();
    await add(tess.browser, made.id, [{ name: "Maya R.", email: maya.email }]);
    expect((await signIn({ ...maya, email_verified: false })).landed).toBe("/?sign-in=unverified-email");
    expect(await count("users", "subject = 'g-maya'")).toBe(0);
  });

  it("is made for an added address, and linked at once", async () => {
    const { made, tess, org } = await setUp();
    const added = await add(tess.browser, made.id, [{ name: "Maya R.", email: "MAYA@example.test" }]);
    expect(added.students).toMatchObject([{ name: "Maya R.", email: maya.email, signsIn: null }]);
    const { b, landed } = await signIn(maya);
    expect(landed).toBe("/");
    expect((await me(b)).studentIn).toEqual([
      {
        studentId: added.students[0]!.id,
        organization: { id: org, name: "A school" },
        classes: [{ id: made.id, name: "Algebra 1" }],
      },
    ]);
    expect(await count("student_emails")).toBe(0);
    expect(await count("student_accounts")).toBe(1);
    expect(await actions()).toEqual(["student_email", "student_link"]);
    expect(await value("SELECT actor_kind AS n FROM access_log WHERE action = 'student_link'")).toBe("system");
  });

  it("gives an invited teacher both", async () => {
    const { made, tess } = await setUp();
    await add(tess.browser, made.id, [{ name: "Maya R.", email: maya.email }]);
    await school.db
      .prepare("INSERT INTO invitations (id, email, created_at, expires_at) VALUES (?1, ?2, 0, ?3)")
      .bind(newId(), maya.email, Date.now() + DAY)
      .run();
    const { b } = await signIn(maya);
    const found = await me(b);
    expect([found.organizations.length, found.studentIn.length]).toEqual([1, 1]);
    expect(await count("student_accounts")).toBe(0);
  });

  it("stops being a student's only account when an invitation is accepted later", async () => {
    const { code } = await setUp();
    await signIn(maya, `&code=${code}&return=/join`);
    await school.db
      .prepare("INSERT INTO invitations (id, email, created_at, expires_at) VALUES (?1, ?2, 0, ?3)")
      .bind(newId(), maya.email, Date.now() + DAY)
      .run();
    await signIn(maya);
    expect(await count("student_accounts")).toBe(0);
  });
});

describe("joining while signed in", () => {
  it("waits, is named from the account, and is linked without a student session", async () => {
    const { code, tess, made } = await setUp();
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    const session = b.cookies.get("__Host-ablemath-session");
    const { waiting, studentId } = await joinAndAdmit(b, code, tess.browser, made.id);
    expect(waiting).toMatchObject([{ name: "Maya R.", email: maya.email }]);
    const collected = await b.post("/api/join/waiting");
    expect(collected.json).toEqual({ status: "admitted", studentId });
    expect(b.cookies.get("__Host-ablemath-session")).toBe(session);
    expect((await me(b)).studentIn).toMatchObject([{ studentId, classes: [{ id: made.id }] }]);
    expect(await actions()).toContain("student_link");
    expect(await count("sessions", "student_id IS NOT NULL")).toBe(0);

    // A second class of the school: the same student record.
    const second = await makeClass(tess.browser, (await me(b)).studentIn[0]!.organization.id, "Geometry");
    const next = (await tess.browser.post(`/api/classes/${second.id}/code`)).json as { code: string };
    expect((await joinAndAdmit(b, next.code, tess.browser, second.id)).studentId).toBe(studentId);
    expect(await count("students")).toBe(1);
    expect((await me(b)).studentIn[0]!.classes.map((c) => c.name)).toEqual(["Algebra 1", "Geometry"]);
  });

  it("gives the yes only to the account that asked", async () => {
    const { code, tess, made } = await setUp();
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    await joinAndAdmit(b, code, tess.browser, made.id);
    const other = (await signIn(person("sam", "Sam T"), `&code=${code}&return=/join`)).b;
    other.cookies.set("__Host-ablemath-waiting", b.cookies.get("__Host-ablemath-waiting")!);
    expect((await other.post("/api/join/waiting")).status).toBe(404);
    const nobody = browser();
    nobody.cookies.set("__Host-ablemath-waiting", b.cookies.get("__Host-ablemath-waiting")!);
    expect((await nobody.post("/api/join/waiting")).status).toBe(404);
  });

  it("can be told it is an existing student, who isn't someone else's", async () => {
    const { code, tess, made } = await setUp();
    const [lee] = await addStudents(tess.browser, made.id, "Lee M.");
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    await b.post("/api/join/class", { code });
    const { waiting } = (await tess.browser.get(`/api/classes/${made.id}/waiting`)).json as {
      waiting: { id: string }[];
    };
    const path = `/api/classes/${made.id}/waiting/${waiting[0]!.id}`;
    expect((await tess.browser.post(path, { admit: true, studentId: lee!.id })).status).toBe(200);
    expect((await me(b)).studentIn[0]!.studentId).toBe(lee!.id);
    const other = (await signIn(person("sam", "Sam T"), `&code=${code}&return=/join`)).b;
    await other.post("/api/join/class", { code });
    const again = (await tess.browser.get(`/api/classes/${made.id}/waiting`)).json as { waiting: { id: string }[] };
    const refused = await tess.browser.post(`/api/classes/${made.id}/waiting/${again.waiting[0]!.id}`, {
      admit: true,
      studentId: lee!.id,
    });
    expect(refused.status).toBe(409);
  });

  it("is not for the class's own staff, and needs a license", async () => {
    const { code, tess, made } = await setUp();
    expect((await tess.browser.post("/api/join/class", { code })).status).toBe(404);
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    await school.db.prepare("UPDATE licenses SET ends_on = '2000-02-01'").run();
    const reply = await b.post("/api/join/class", { code });
    expect([reply.status, reply.text]).toEqual([409, expect.stringContaining("license_ended")]);
    expect((await tess.browser.get(`/api/classes/${made.id}/waiting`)).json).toEqual({ waiting: [] });
  });

  it("with a name sent, is as for anyone not signed in", async () => {
    const { code, tess, made } = await setUp();
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    expect((await b.post("/api/join/class", { code, name: "Kai B." })).status).toBe(201);
    expect((await tess.browser.get(`/api/classes/${made.id}/waiting`)).json).toMatchObject({
      waiting: [{ name: "Kai B.", studentId: null }],
    });
  });
});

describe("adding students by school email", () => {
  it("links an account that exists, reuses the same person's record, and shows staff who signs in", async () => {
    const { org, tess, made, code } = await setUp();
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    const first = await add(tess.browser, made.id, [{ name: "Maya R.", email: maya.email }]);
    expect(first.students).toMatchObject([{ email: maya.email, signsIn: "google" }]);
    const second = await makeClass(tess.browser, org, "Geometry");
    const next = await add(tess.browser, second.id, [{ name: "Someone Else", email: maya.email }]);
    expect(next.students).toMatchObject([{ id: first.students[0]!.id, name: "Maya R." }]);
    expect((await me(b)).studentIn[0]!.classes).toHaveLength(2);
    // Added before there is an account: the same record too.
    const kai = await add(tess.browser, made.id, [{ name: "Kai B.", email: "kai@example.test" }]);
    const kaiAgain = await add(tess.browser, second.id, [{ name: "Kai", email: "kai@example.test" }]);
    expect(kaiAgain.students[0]!.id).toBe(kai.students[0]!.id);
    const roster = (await tess.browser.get(`/api/classes/${made.id}/students`)).json as {
      students: { name: string; email: string | null; signsIn: string | null }[];
    };
    expect(roster.students.map((s) => [s.name, s.email, s.signsIn])).toEqual([
      ["Kai B.", "kai@example.test", null],
      ["Maya R.", maya.email, "google"],
    ]);
    // A case manager who isn't staff of the class sees neither.
    const cole = await school.teacher(org, "cole");
    await tess.browser.post(`/api/students/${kai.students[0]!.id}/case-managers`, { email: cole.email });
    expect((await cole.browser.get(`/api/classes/${made.id}/students`)).text).not.toContain("kai@example.test");
  });

  it("refuses an address that is another record's, a teacher of the class, and a space with no license", async () => {
    const { tess, made } = await setUp();
    const [lee, kai] = await addStudents(tess.browser, made.id, "Lee M.", "Kai B.");
    const give = (studentId: string, email: string) => add(tess.browser, made.id, [{ studentId, email }]);
    expect((await give(lee!.id, "lee@example.test")).status).toBe(201);
    expect((await give(kai!.id, "lee@example.test")).status).toBe(409);
    expect((await give(lee!.id, "other@example.test")).status).toBe(409);
    expect((await give(lee!.id, "lee@example.test")).status).toBe(201);
    expect((await add(tess.browser, made.id, [{ name: "T", email: tess.email }])).status).toBe(409);
    expect((await add(tess.browser, made.id, [{ name: "T", email: "not an address" }])).status).toBe(400);
    const twice = [
      { name: "A", email: "a@example.test" },
      { name: "B", email: "A@example.test" },
    ];
    expect((await add(tess.browser, made.id, twice)).status).toBe(400);
    await school.db.prepare("UPDATE licenses SET ends_on = '2000-02-01'").run();
    expect((await add(tess.browser, made.id, [{ name: "C", email: "c@example.test" }])).status).toBe(409);
    expect(await count("student_emails")).toBe(1);
  });

  it("is not for someone who doesn't teach the class", async () => {
    const { org, made } = await setUp();
    const sol = await school.teacher(org, "sol");
    expect((await add(sol.browser, made.id, [{ name: "A", email: "a@example.test" }])).status).toBe(404);
  });
});

describe("unlinking", () => {
  it("is the class's teacher's, and keeps the record and its card", async () => {
    const { org, tess, made, code } = await setUp();
    const { b } = await signIn(maya, `&code=${code}&return=/join`);
    const { studentId } = await joinAndAdmit(b, code, tess.browser, made.id);
    const sol = await school.teacher(org, "sol");
    const path = `/api/students/${studentId}/link`;
    expect((await sol.browser.send("DELETE", path)).status).toBe(404);
    expect((await b.send("DELETE", path)).status).toBe(404);
    expect((await tess.browser.send("DELETE", path)).status).toBe(200);
    expect((await studentMe(b, studentId)).status).toBe(404);
    expect((await me(b)).studentIn).toEqual([]);
    expect(await count("students")).toBe(1);
    expect(await actions()).toContain("student_unlink");
    expect(
      (await tess.browser.post(`/api/classes/${made.id}/students/${studentId}/card`, { kind: "own" })).status,
    ).toBe(201);
    // Nothing left to unlink: nothing is written.
    const before = await count("access_log");
    expect((await tess.browser.send("DELETE", path)).status).toBe(200);
    expect(await count("access_log")).toBe(before);
  });
});

describe("acting as a student", () => {
  async function linked() {
    const at = await setUp();
    const { b } = await signIn(maya, `&code=${at.code}&return=/join`);
    const { studentId } = await joinAndAdmit(b, at.code, at.tess.browser, at.made.id);
    return { ...at, b, studentId };
  }

  it("serves the student's own routes, after the notice, and nothing of staff's", async () => {
    const { b, studentId, made } = await linked();
    expect((await studentMe(b)).status).toBe(404);
    expect((await studentMe(b, studentId)).json).toMatchObject({ notice: { needed: true } });
    expect((await b.get("/api/student/work", as(studentId))).text).toContain("notice_needed");
    const confirmed = await b.send("POST", "/api/student/notice", { version: NOTICE_VERSION }, as(studentId));
    expect(confirmed.status).toBe(200);
    expect((await studentMe(b, studentId)).json).toMatchObject({ classes: [{ id: made.id }] });
    expect((await b.get("/api/student/work", as(studentId))).status).toBe(200);
    for (const path of ["/api/classes", `/api/classes/${made.id}/students`, "/api/auth/me"])
      expect((await b.get(path, as(studentId))).status, path).toBe(404);
    // The queue of changes says who it is from: the student.
    expect((await b.get(`/api/student/me?as=${studentId}`, as(studentId))).status).toBe(200);
    expect((await b.get(`/api/student/me?as=${(await me(b)).user.id}`, as(studentId))).status).toBe(401);
  });

  it("is refused for another's student, a made-up one, and once the class is over", async () => {
    const { b, studentId, tess, made } = await linked();
    const [other] = await addStudents(tess.browser, made.id, "Lee M.");
    for (const id of [other!.id, newId(), "x y", `${studentId}, ${studentId}`])
      expect((await studentMe(b, id)).status, id).toBe(404);
    // A card's session can't name someone else.
    const kid = await sessionFor(school.mf, school.db, { studentId });
    expect((await studentMe(kid, other!.id)).status).toBe(404);
    expect((await studentMe(kid, studentId)).status).toBe(200);
    await school.db.prepare("UPDATE classes SET status = 'ended'").run();
    expect((await studentMe(b, studentId)).status).toBe(404);
    expect((await me(b)).studentIn).toEqual([]);
  });

  it("opens the class's live socket with ?student=, which signing out closes", async () => {
    const { b, studentId, made } = await linked();
    await b.send("POST", "/api/student/notice", { version: NOTICE_VERSION }, as(studentId));
    const open = (query: string) =>
      school.mf.dispatchFetch(`${SITE}/api/classes/${made.id}/live${query}`, {
        headers: {
          Upgrade: "websocket",
          Origin: SITE,
          Cookie: `__Host-ablemath-session=${b.cookies.get("__Host-ablemath-session")}`,
        },
      });
    expect((await open("")).status).toBe(404);
    expect((await open(`?student=${newId()}`)).status).toBe(404);
    const reply = await open(`?student=${studentId}`);
    expect(reply.status).toBe(101);
    const socket = reply.webSocket!;
    const closed = new Promise<number>((done) => socket.addEventListener("close", (e) => done(e.code)));
    socket.accept();
    expect((await b.send("POST", "/api/auth/sign-out", {}, as(studentId))).status).toBe(200);
    expect(await closed).toBe(1008);
  });

  it("is ended by a teacher signing the student out, for a student-only account", async () => {
    const { b, studentId, tess } = await linked();
    expect((await tess.browser.post(`/api/students/${studentId}/sign-out`)).status).toBe(200);
    expect((await b.get("/api/auth/me")).status).toBe(401);
  });

  it("can sign out everywhere, which is the account's doing", async () => {
    const { b, studentId } = await linked();
    expect((await b.send("POST", "/api/auth/sign-out-everywhere", {}, as(studentId))).status).toBe(200);
    expect(await count("sessions", "user_id = (SELECT id FROM users WHERE subject = 'g-maya')")).toBe(0);
  });

  it("never makes a student staff of their own class", async () => {
    const { b, org, made, tess } = await linked();
    const userId = (await me(b)).user.id;
    await school.join(org, userId);
    const add = await tess.browser.post(`/api/classes/${made.id}/staff`, { email: maya.email, role: "co-teacher" });
    expect(add.status).toBe(409);
    const ada = await school.teacher(org, "ada", { admin: true });
    const assign = await ada.browser.post(`/api/classes/${made.id}/school-staff`, { userId, role: "teacher" });
    expect(assign.status).toBe(409);
  });

  it("is exactly the linked records with an open class, never another, never as staff", async () => {
    const { org, tess } = await setUp();
    const open = await makeClass(tess.browser, org, "Open");
    const over = await makeClass(tess.browser, org, "Over");
    await school.db.prepare("UPDATE classes SET status = 'ended' WHERE id = ?1").bind(over.id).run();
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.record({ owner: fc.constantFrom(-1, 0, 1), inOpen: fc.boolean(), removed: fc.boolean() }), {
          minLength: 1,
          maxLength: 4,
        }),
        async (records) => {
          await school.db.batch(
            ["students", "users WHERE provider = 'microsoft'"].map((t) => school.db.prepare(`DELETE FROM ${t}`)),
          );
          const users = [newId(), newId()];
          const browsers: Browser[] = [];
          for (const [i, id] of users.entries()) {
            await school.db
              .prepare(
                "INSERT INTO users (id, provider, subject, email, name, created_at, last_used_at) VALUES (?1, 'microsoft', ?1, ?2, 'U', 0, ?3)",
              )
              .bind(id, `u${i}@example.test`, Date.now())
              .run();
            browsers.push(await sessionFor(school.mf, school.db, { userId: id }));
          }
          const taken = new Set<number>();
          const students: { id: string; owner: number; open: boolean }[] = [];
          for (const record of records) {
            const id = newId();
            const classId = record.inOpen ? open.id : over.id;
            await school.db.prepare("INSERT INTO students VALUES (?1, ?2, 'S', 1)").bind(id, org).run();
            await school.db
              .prepare("INSERT INTO enrollments VALUES (?1, ?2, ?3, 0, ?4)")
              .bind(classId, org, id, record.removed ? 1 : null)
              .run();
            // One record each in an organization.
            const owner = taken.has(record.owner) ? -1 : record.owner;
            taken.add(owner);
            if (owner >= 0)
              await school.db
                .prepare("INSERT INTO student_links VALUES (?1, ?2, ?3, 0)")
                .bind(id, org, users[owner]!)
                .run();
            students.push({ id, owner, open: record.inOpen && !record.removed });
          }
          for (const [i, who] of browsers.entries()) {
            for (const s of students) {
              const reply = await studentMe(who, s.id);
              expect(reply.status).toBe(s.owner === i && s.open ? 200 : 404);
              expect((await who.get(`/api/classes/${open.id}/students`, as(s.id))).status).toBe(404);
            }
          }
        },
      ),
      { numRuns: 12 },
    );
  });
});

describe("keeping and deleting a student's account", () => {
  async function linked() {
    const at = await setUp();
    const { b } = await signIn(maya, `&code=${at.code}&return=/join`);
    const { studentId } = await joinAndAdmit(b, at.code, at.tess.browser, at.made.id);
    return { ...at, b, studentId };
  }
  const run = () => deleteStudentAccounts(school.db, Date.now() + 2 * DAY);

  it("keeps it while in an open class, or while an invitation waits or a sign-in is in use", async () => {
    const { b, made } = await linked();
    expect(await run()).toBe(0);
    await school.db.prepare("UPDATE classes SET status = 'ended' WHERE id = ?1").bind(made.id).run();
    expect(await deleteStudentAccounts(school.db, Date.now())).toBe(0);
    await school.db
      .prepare("INSERT INTO invitations (id, email, created_at, expires_at) VALUES (?1, ?2, 0, ?3)")
      .bind(newId(), maya.email, Date.now() + 10 * DAY)
      .run();
    expect(await run()).toBe(0);
    await school.db.prepare("DELETE FROM invitations").run();
    expect(await run()).toBe(1);
    expect((await b.get("/api/auth/me")).status).toBe(401);
    // The class's own record stays.
    expect([await count("students"), await count("student_links"), await count("student_accounts")]).toEqual([1, 0, 0]);
  });

  it("deletes one that never joined, and never a teacher's or a member's", async () => {
    const { code, org, tess } = await setUp();
    await signIn(maya, `&code=${code}&return=/join`);
    const removed = await school.teacher(org, "gone");
    await school.db.prepare("UPDATE organization_members SET removed_at = 1 WHERE user_id = ?1").bind(removed.id).run();
    expect(await run()).toBe(1);
    expect(await count("users", "id IN (?1, ?2)", removed.id, tess.id)).toBe(2);
  });

  it("goes with the class that is deleted, and can be deleted by the student", async () => {
    const { b, tess, made, studentId } = await linked();
    await add(tess.browser, made.id, [{ name: "Kai B.", email: "kai@example.test" }]);
    expect((await b.send("DELETE", "/api/me")).status).toBe(200);
    expect([await count("students"), await count("student_links")]).toEqual([2, 0]);
    expect((await tess.browser.send("DELETE", `/api/classes/${made.id}`)).status).toBe(200);
    expect([await count("students"), await count("student_emails")]).toEqual([0, 0]);
    expect(await count("access_log", "target_id = ?1", studentId)).toBe(0);
  });
});
