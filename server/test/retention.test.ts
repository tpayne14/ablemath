// Keeping staff data (server/src/retention.ts): unused accounts, the boards of removed members, and spaces whose license
// ended. The functions are given the clock's time; the Worker's daily run is also tried as it is deployed.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseMe } from "../../shared/replies";
import {
  deleteEndedSpaces,
  deleteLeftBoards,
  deleteUnusedAccounts,
  leavingSpaces,
  LEAVING_LASTS,
  UNUSED_AFTER,
  unusedWarning,
} from "../src/retention";
import { createSession } from "../src/sessions";
import { Browser } from "./client";
import { keepingSchool } from "./keepingSchool";
import { addStudents, makeClass, startSchool, type School } from "./school";

let school: School;

beforeAll(async () => {
  school = await startSchool();
});
afterAll(() => school?.mf.dispose());
beforeEach(async () => {
  await school.reset();
});

const DAY = 86_400_000;
const at = (when: string) => Date.parse(when);
const count = (sql: string, ...values: unknown[]) =>
  school.db
    .prepare(`SELECT COUNT(*) AS n FROM ${sql}`)
    .bind(...values)
    .first<number>("n");
const lastUsed = (id: string) =>
  school.db.prepare("SELECT last_used_at FROM users WHERE id = ?1").bind(id).first<number>("last_used_at");
const setUsed = (id: string, when: number) =>
  school.db.prepare("UPDATE users SET last_used_at = ?2 WHERE id = ?1").bind(id, when).run();
const users = () => count("users");

/** A teacher of a school, last used at `used`, with a board of their own. */
async function withBoard(org: string, name: string, used = Date.now()) {
  const who = await school.teacher(org, name);
  const board = (await who.browser.post("/api/boards", { organizationId: org, name: `${name}'s board` })).json as {
    id: string;
  };
  await setUsed(who.id, used);
  return { ...who, board: board.id };
}

describe("when an account was last used", () => {
  it("is noted by a sign-in, and by a session in use to within a day", async () => {
    const org = await school.organization();
    const who = await school.teacher(org, "tess");
    const before = Date.now() - 2 * DAY;
    await setUsed(who.id, before);
    await who.browser.get("/api/auth/me");
    const noted = (await lastUsed(who.id))!;
    expect(noted).toBeGreaterThan(before + DAY);
    // Not on every request.
    await setUsed(who.id, noted - DAY / 2);
    await who.browser.get("/api/auth/me");
    expect(await lastUsed(who.id)).toBe(noted - DAY / 2);
    await createSession(school.db, { actor: { kind: "user", userId: who.id }, sharedDevice: false }, noted + 1000);
    expect(await lastUsed(who.id)).toBe(noted + 1000);
  });
});

describe("an unused account", () => {
  const now = at("2029-05-01T12:00:00Z");

  it("goes after 2 years and not before, and its log line says AbleMath did it", async () => {
    const org = await school.organization();
    const gone = await withBoard(org, "gone", now - UNUSED_AFTER);
    const kept = await withBoard(org, "kept", now - UNUSED_AFTER + 1);
    expect(await deleteUnusedAccounts(school.db, now)).toBe(1);
    expect(await count("users WHERE id = ?1", gone.id)).toBe(0);
    expect(await count("users WHERE id = ?1", kept.id)).toBe(1);
    expect(await count("boards")).toBe(1);
    expect(await count("board_cleanups WHERE board_id = ?1", gone.board)).toBe(1);
    const line = await school.db.prepare("SELECT * FROM access_log WHERE action = 'account_delete'").first();
    expect(line).toMatchObject({ organization_id: org, actor_kind: "system", actor_id: null, target_id: null });
    expect(await deleteUnusedAccounts(school.db, now)).toBe(0);
  });

  it("waits while they teach or co-teach a class not yet deleted, and only then", async () => {
    const org = await school.organization();
    const tess = await school.teacher(org, "tess");
    const cole = await school.teacher(org, "cole");
    const andy = await school.teacher(org, "andy");
    const made = await makeClass(tess.browser, org);
    await tess.browser.post(`/api/classes/${made.id}/staff`, { email: cole.email, role: "co-teacher" });
    for (const who of [tess, cole, andy]) await setUsed(who.id, 0);
    // Past its day, but still there.
    await school.db.prepare("UPDATE classes SET delete_on = '2028-08-31'").run();
    // Andy doesn't teach it.
    expect(await deleteUnusedAccounts(school.db, now)).toBe(1);
    expect(await users()).toBe(2);
    await school.db.prepare("DELETE FROM classes").run();
    expect(await deleteUnusedAccounts(school.db, now)).toBe(2);
    expect(await users()).toBe(0);
  });

  it("waits while they are the only admin of a school, and their own space goes with them", async () => {
    const org = await school.organization();
    const boss = await school.teacher(org, "boss", { admin: true });
    const own = await school.organization("individual");
    const solo = await school.teacher(own, "solo", { admin: true });
    for (const who of [boss, solo]) await setUsed(who.id, 0);
    // The one that must wait doesn't use up the run.
    expect(await deleteUnusedAccounts(school.db, now, 1)).toBe(1);
    expect(await count("organizations WHERE id = ?1", own)).toBe(0);
    expect(await count("users WHERE id = ?1", boss.id)).toBe(1);
  });

  it("takes only so many at once, goes on past one that fails, and leaves it whole", async () => {
    const org = await school.organization();
    const one = await withBoard(org, "one", 1);
    await withBoard(org, "two", 2);
    await withBoard(org, "three", 3);
    await school.db
      .prepare(
        `CREATE TRIGGER stuck BEFORE DELETE ON users WHEN OLD.id = '${one.id}' BEGIN SELECT RAISE(ABORT, 'no'); END`,
      )
      .run();
    expect(await deleteUnusedAccounts(school.db, now, 2)).toBe(1);
    expect(await count("boards WHERE owner_id = ?1", one.id)).toBe(1);
    await school.db.prepare("DROP TRIGGER stuck").run();
    expect(await deleteUnusedAccounts(school.db, now, 2)).toBe(2);
    expect(await users()).toBe(0);
  });

  it("is told on a sign-in in its last 30 days, and the sign-in keeps it", async () => {
    const org = await school.organization();
    const who = await school.teacher(org, "tess");
    const real = Date.now();
    const signIn = async () => {
      const { token } = await createSession(
        school.db,
        { actor: { kind: "user", userId: who.id }, sharedDevice: false },
        real,
      );
      const browser = new Browser(school.mf);
      browser.cookies.set("__Host-ablemath-session", token);
      return parseMe((await browser.get("/api/auth/me")).json).unused;
    };
    // A day before the last 30: nothing to say.
    await setUsed(who.id, real - (UNUSED_AFTER - 31 * DAY));
    expect(await signIn()).toBeUndefined();
    const used = real - (UNUSED_AFTER - 30 * DAY);
    await setUsed(who.id, used);
    expect(await signIn()).toEqual({
      deleteOn: new Date(used + UNUSED_AFTER - 10 * 3_600_000).toISOString().slice(0, 10),
    });
    expect(await lastUsed(who.id)).toBe(real);
    // The next sign-in has nothing to say.
    expect(await signIn()).toBeUndefined();
    // Past the day and not yet run: still told. A class they teach would have kept it anyway.
    await setUsed(who.id, 0);
    expect(await unusedWarning(school.db, who.id, real)).not.toBeNull();
    await makeClass(who.browser, org);
    await setUsed(who.id, 0);
    expect(await unusedWarning(school.db, who.id, real)).toBeNull();
  });
});

describe("a member removed from a school", () => {
  async function removed() {
    const org = await school.organization();
    const boss = await school.teacher(org, "boss", { admin: true });
    const tess = await withBoard(org, "tess");
    const made = await tess.browser.post("/api/assignments", {
      organizationId: org,
      title: "Homework",
      questions: [],
      keys: {},
    });
    const assignment = made.json as { id: string; boardId: string };
    expect((await boss.browser.send("DELETE", `/api/organizations/${org}/members/${tess.id}`)).status).toBe(200);
    const since = await school.db
      .prepare("SELECT removed_at FROM organization_members WHERE user_id = ?1")
      .bind(tess.id)
      .first<number>("removed_at");
    return { org, boss, tess, assignment, since: since! };
  }

  it("can read and download their boards for 30 days, and change nothing", async () => {
    const { org, tess, assignment, since } = await removed();
    const me = parseMe((await tess.browser.get("/api/auth/me")).json);
    expect(me.leaving).toEqual([
      {
        organizationId: org,
        name: "A school",
        deleteOn: new Date(since + LEAVING_LASTS - 10 * 3_600_000).toISOString().slice(0, 10),
        boards: expect.arrayContaining([
          { id: tess.board, name: "tess's board" },
          { id: assignment.boardId, name: "Homework" },
        ]),
      },
    ]);
    expect((await tess.browser.get(`/api/boards/${tess.board}/updates?after=0`)).status).toBe(200);
    expect((await tess.browser.send("PATCH", `/api/boards/${tess.board}`, { name: "x", version: 1 })).status).toBe(404);
    expect((await tess.browser.send("DELETE", `/api/boards/${tess.board}`)).status).toBe(404);
    expect(await leavingSpaces(school.db, tess.id, since + LEAVING_LASTS)).toEqual([]);
    await school.db
      .prepare("UPDATE organization_members SET removed_at = ?2 WHERE user_id = ?1")
      .bind(tess.id, Date.now() - LEAVING_LASTS)
      .run();
    expect((await tess.browser.get(`/api/boards/${tess.board}/updates?after=0`)).status).toBe(404);
  });

  it("loses them after 30 days and not before, keeping their account", async () => {
    const { tess, since } = await removed();
    expect(await deleteLeftBoards(school.db, since + LEAVING_LASTS - 1)).toBe(0);
    expect(await count("boards")).toBe(2);
    expect(await deleteLeftBoards(school.db, since + LEAVING_LASTS)).toBe(1);
    expect(await count("boards")).toBe(0);
    expect(await count("assignments")).toBe(0);
    expect(await count("board_cleanups WHERE board_id = ?1", tess.board)).toBe(1);
    expect(await count("users WHERE id = ?1", tess.id)).toBe(1);
    expect(await deleteLeftBoards(school.db, since + LEAVING_LASTS)).toBe(0);
  });

  it("keeps them if they are back within 30 days", async () => {
    const { org, tess, since } = await removed();
    await school.db
      .prepare("UPDATE organization_members SET removed_at = NULL WHERE organization_id = ?1 AND user_id = ?2")
      .bind(org, tess.id)
      .run();
    expect(await deleteLeftBoards(school.db, since + 2 * LEAVING_LASTS)).toBe(0);
    expect(await count("boards")).toBe(2);
    expect(await leavingSpaces(school.db, tess.id, since)).toEqual([]);
  });

  it("is only of a school: in a teacher's own space nothing is deleted", async () => {
    const own = await school.organization("individual");
    const aide = await withBoard(own, "aide");
    await school.db.prepare("UPDATE organization_members SET removed_at = 1 WHERE user_id = ?1").bind(aide.id).run();
    expect(await deleteLeftBoards(school.db, Date.now())).toBe(0);
    expect(await count("boards")).toBe(1);
  });
});

describe("a space whose license ended", () => {
  const now = at("2030-09-01T12:00:00Z");
  const run = (when = now) => deleteEndedSpaces(school.db, when);
  async function space(startsOn: string, endsOn: string, name = "tess") {
    const org = await school.organization("school", { licensed: false });
    // Their board is made under a license of today; then only the one asked for is left.
    await school.license(org);
    const who = await withBoard(org, name);
    await school.db.prepare("DELETE FROM licenses WHERE organization_id = ?1").bind(org).run();
    await school.license(org, startsOn, endsOn);
    return { org, who };
  }

  it("goes a year after, with everything of it, and not its people's accounts", async () => {
    const { org, who } = await space("2028-07-01", "2029-08-31");
    await school.db
      .prepare(
        "INSERT INTO access_log VALUES ('l'||hex(zeroblob(10))||'x', ?1, NULL, 'system', NULL, 'export', 'class', 'c', 0, NULL)",
      )
      .bind(org)
      .run();
    // A year to the day is not yet over.
    expect(await run(at("2030-08-31T12:00:00Z"))).toBe(0);
    expect(await run()).toBe(1);
    for (const table of ["organizations", "organization_members", "boards", "licenses", "access_log"])
      expect(await count(table), table).toBe(0);
    expect(await count("board_cleanups WHERE board_id = ?1", who.board)).toBe(1);
    expect(await count("users")).toBe(1);
    expect(await run()).toBe(0);
  });

  it("stays while it has a class, and for a year after its last class was deleted", async () => {
    const { org, who } = await space("2000-01-01", "2999-12-31");
    const made = await makeClass(who.browser, org);
    await addStudents(who.browser, made.id, "Sam");
    await school.db.prepare("UPDATE licenses SET starts_on = '2028-01-01', ends_on = '2028-06-30'").run();
    expect(await run()).toBe(0);
    await school.db.prepare("DELETE FROM classes").run();
    const deleted = (when: number) =>
      school.db
        .prepare(
          "INSERT INTO access_log VALUES ('d'||hex(zeroblob(10))||?3, ?1, NULL, 'system', NULL, 'delete', 'class', NULL, ?2, NULL)",
        )
        .bind(org, when, "x")
        .run();
    await deleted(now - 365 * DAY);
    expect(await run()).toBe(0);
    await school.db
      .prepare("UPDATE access_log SET at = ?1")
      .bind(now - 366 * DAY)
      .run();
    expect(await run()).toBe(1);
  });

  it("stays with a license that is live again or still to come; one ended early counts from then", async () => {
    const { org } = await space("2027-07-01", "2028-06-30");
    await school.license(org, "2031-01-01", "2031-06-30");
    expect(await run()).toBe(0);
    await school.db.prepare("DELETE FROM licenses WHERE starts_on = '2031-01-01'").run();
    await school.license(org, "2030-07-01", "2031-06-30");
    expect(await run()).toBe(0);
    // Ended early, more than a year ago; and more recently.
    await school.db.prepare("DELETE FROM licenses").run();
    await school.license(org, "2028-07-01", "2031-06-30");
    const end = (when: string) => school.db.prepare("UPDATE licenses SET ended_at = ?1").bind(at(when)).run();
    await end("2029-10-01T12:00:00Z");
    expect(await run()).toBe(0);
    await end("2029-08-01T12:00:00Z");
    expect(await run()).toBe(1);
  });

  it("is not one that never had a license", async () => {
    const never = await school.organization("school", { licensed: false });
    const cancelled = await school.organization("school", { licensed: false });
    await school.license(cancelled, "2028-07-01", "2029-06-30");
    await school.db.prepare("UPDATE licenses SET ended_at = ?1").bind(at("2027-01-01")).run();
    expect(await run()).toBe(0);
    expect(await count("organizations WHERE id IN (?1, ?2)", never, cancelled)).toBe(2);
  });

  it("takes only so many at once", async () => {
    await space("2027-07-01", "2028-06-30", "one");
    await space("2027-07-01", "2028-06-30", "two");
    expect(await deleteEndedSpaces(school.db, now, 1)).toBe(1);
    expect(await deleteEndedSpaces(school.db, now, 1)).toBe(1);
    expect(await deleteEndedSpaces(school.db, now, 1)).toBe(0);
  });
});

describe("the daily run", () => {
  it("does all of it", async () => {
    const s = await keepingSchool(school);
    const old = await school.organization("school", { licensed: false });
    await school.license(old, "2000-01-01", "2000-12-31");
    const idle = await withBoard(s.org, "idle", 0);
    const worker = await school.mf.getWorker();
    await worker.scheduled({ cron: "23 9 * * *" });
    expect(await count("organizations WHERE id = ?1", old)).toBe(0);
    expect(await count("users WHERE id = ?1", idle.id)).toBe(0);
    expect(await count("organizations WHERE id = ?1", s.org)).toBe(1);
    expect(await count("board_cleanups")).toBe(0);
  });
});
