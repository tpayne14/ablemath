// The access rules on their own (docs/phase3-plan.md, section 3). access.d1.test.ts runs them over a real database.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decide, type AccessRequest, type Actor, type Facts } from "../src/access/rules";
import { todayFor } from "../src/access/dates";
import { actors, expected, factsFromWorld, NOW, requests, TODAY, worlds, type World } from "./world";

const size = { orgs: 2, users: 4, classes: 4, students: 4 };

function everything(world: World, check: (actor: Actor | null, request: AccessRequest) => void) {
  const all = requests(world);
  for (const actor of actors(world)) for (const request of all) check(actor, request);
}

const EVERY_GRANT = [
  "student live.join",
  "student roster.see",
  "student work.see",
  "student work.write",
  "user answerkey.get",
  "user approval.confirm",
  "user assignments.manage",
  "user board.change",
  "user board.create",
  "user board.see",
  "user class.change",
  "user class.create",
  "user class.delete",
  "user class.export",
  "user class.reopen",
  "user class.see",
  "user classes.organization",
  "user goals.add",
  "user goals.change",
  "user goals.see",
  "user invitations.manage",
  "user join.manage",
  "user join.student",
  "user license.grant",
  "user license.manage",
  "user live.run",
  "user log.organization",
  "user log.see",
  "user people.manage",
  "user profile.change",
  "user profile.see",
  "user roster.see",
  "user staff.assign",
  "user student.delete",
  "user student.enroll",
  "user student.signout",
  "user teachers.manage",
  "user work.see",
  "user work.write",
  "user work.mark",
  "user work.mark recorded",
  "user work.manage",
  "user record.export",
  "user people.see",
  "user caselinks.see",
  "user caseload.ask",
  "user student.change",
  "user caselinks.manage",
].concat(
  [
    "roster.see",
    "work.see",
    "answerkey.get",
    "goals.see",
    "profile.see",
    "class.see",
    "class.export",
    "record.export",
    "log.see",
    "people.see",
    "caselinks.see",
  ].map((action) => `user ${action} admin`),
);

const decisionFor = (world: World, actor: Actor | null, request: AccessRequest) =>
  decide(actor, request, actor && factsFromWorld(world, actor, request));

/** The organizations someone belongs to now, and the schools of a district they belong to. */
function homes(world: World, actor: Actor): string[] {
  if (actor.kind !== "user") return world.students.filter((s) => s.id === actor.studentId).map((s) => s.org);
  const direct = world.members.filter((m) => m.user === actor.userId && !m.removed).map((m) => m.org);
  return [...direct, ...world.orgs.filter((o) => direct.includes(world.under?.[o] ?? ""))];
}

/** An admin of the organization or of its district. */
function adminOf(world: World, actor: Actor, org: string): boolean {
  return world.members.some(
    (m) =>
      actor.kind === "user" &&
      m.user === actor.userId &&
      m.admin &&
      !m.removed &&
      (m.org === org || m.org === world.under?.[org]),
  );
}

const describeFailure = (actor: Actor | null, request: AccessRequest) => JSON.stringify({ actor, request });

describe("access rules", () => {
  it("answers every request as the table says, for everyone", () => {
    const granted = new Set<string>();
    fc.assert(
      fc.property(worlds(size), (world) => {
        everything(world, (actor, request) => {
          const got = decisionFor(world, actor, request);
          const want = expected(world, actor, request);
          if (got.allowed) {
            const how = `${got.recorded ? " recorded" : ""}${got.admin ? " admin" : ""}`;
            granted.add(`${actor!.kind} ${request.action}${how}`);
          }
          if (JSON.stringify(got) !== JSON.stringify(want))
            throw new Error(`${describeFailure(actor, request)}: ${JSON.stringify(got)}`);
        });
      }),
      { numRuns: 250 },
    );
    // Agreeing means something only if every row of the table was let through somewhere.
    expect([...granted].sort()).toEqual([...EVERY_GRANT].sort());
  });

  it("never crosses an organization or district, and never lets a student reach another", () => {
    fc.assert(
      fc.property(worlds(size), (world) => {
        everything(world, (actor, request) => {
          if (!decisionFor(world, actor, request).allowed) return;
          const fail = (what: string) => {
            throw new Error(`${what}: ${describeFailure(actor, request)}`);
          };
          if (!actor) return fail("nobody was let in");
          // Inviting and licensing are what the app's owner can do anywhere.
          if (request.action === "license.grant") {
            if (!(actor.kind === "user" && world.owners.includes(actor.userId)))
              fail("licensed without being the owner");
            return;
          }
          if (request.action === "invitations.manage") {
            const owner = actor.kind === "user" && world.owners.includes(actor.userId);
            const admin = world.members.some(
              (m) =>
                actor.kind === "user" &&
                m.user === actor.userId &&
                (m.org === request.organizationId || m.org === world.under?.[request.organizationId!]) &&
                m.admin,
            );
            if (!owner && !admin) fail("invited without being the owner or an admin");
            return;
          }
          const touched = [
            ...("classId" in request ? [world.classes.find((c) => c.id === request.classId)!.org] : []),
            ...("studentId" in request ? [world.students.find((s) => s.id === request.studentId)!.org] : []),
            ...("organizationId" in request ? [request.organizationId!] : []),
            ...("boardId" in request ? [world.boards!.find((b) => b.id === request.boardId)!.org] : []),
          ];
          if (new Set(touched).size !== 1 || !homes(world, actor).includes(touched[0]!)) fail("crossed organizations");
          if (actor.kind === "student" && !("studentId" in request && request.studentId === actor.studentId))
            fail("a student reached beyond themself");
          if ("boardId" in request) {
            const mine = world.boards!.some(
              (b) => b.id === request.boardId && actor.kind === "user" && b.owner === actor.userId,
            );
            if (!mine) fail("reached a board that isn't theirs");
            return;
          }
          // The school's admin changes who teaches a class, and nothing else of it.
          if (request.action === "staff.assign") {
            const admin = adminOf(world, actor, touched[0]!);
            if (!admin) fail("assigned staff without being the admin");
            return;
          }
          if (actor.kind === "user" && !("organizationId" in request)) {
            const teaches = world.staff.some((s) => s.user === actor.userId && !s.removed);
            const links = world.links.some((l) => l.user === actor.userId);
            // Anyone of a school may ask for a student: it gives nothing until someone says yes.
            if (request.action === "caseload.ask") return;
            if (!teaches && !links && !adminOf(world, actor, touched[0]!))
              fail("someone with no class, no caseload and no admin's reach got in");
          }
        });
      }),
      { numRuns: 100 },
    );
  });

  // The facts are the loader's job, but the rules must not trust that they belong together.
  it("refuses facts that don't match the request", () => {
    const actor: Actor = { kind: "user", userId: "u" };
    const facts: Facts = {
      today: TODAY,
      organizationId: "o",
      organizationKind: "school",
      district: null,
      approved: false,
      owner: false,
      membership: { organizationId: "o", admin: true },
      self: null,
      student: { studentId: "s", organizationId: "o", caseLinked: true },
      board: null,
      classes: [
        {
          classId: "c",
          organizationId: "o",
          status: "active",
          endsOn: null,
          deleteOn: "2027-08-31",
          staffRole: "teacher",
          studentEnrolled: true,
          caseLinked: false,
        },
      ],
    };
    const work: AccessRequest = { action: "work.see", classId: "c", studentId: "s" };
    expect(decide(actor, work, facts)).toEqual({ allowed: true, recorded: false });
    expect(decide(actor, { ...work, classId: "other" }, facts)).toEqual({ allowed: false });
    expect(decide(actor, { ...work, studentId: "other" }, facts)).toEqual({ allowed: false });
    expect(decide(actor, work, { ...facts, membership: { organizationId: "p", admin: true } })).toEqual({
      allowed: false,
    });
    expect(decide(actor, work, { ...facts, classes: [{ ...facts.classes[0]!, organizationId: "p" }] })).toEqual({
      allowed: false,
    });
    expect(decide(actor, work, { ...facts, student: { ...facts.student!, organizationId: "p" } })).toEqual({
      allowed: false,
    });
    expect(decide(actor, { action: "license.manage", organizationId: "p" }, facts)).toEqual({ allowed: false });
    expect(decide(actor, { action: "delete.everything" } as unknown as AccessRequest, facts)).toEqual({
      allowed: false,
    });
    expect(decide(null, work, facts)).toEqual({ allowed: false });
    expect(decide(actor, work, null)).toEqual({ allowed: false });
  });

  // Each role of docs/tiers-plan.md, section 1, written out.
  it("gives each role what section 1 says and no more", () => {
    const users = ["free", "educator", "cote", "manager", "idle", "schoolAdmin", "districtAdmin", "otherAdmin"];
    const [free, educator, cote, manager, idle, schoolAdmin, districtAdmin, otherAdmin] = users as [
      string,
      ...string[],
    ];
    const orgs = ["district", "school", "other", "own"];
    const member = (org: string, user: string, admin = false) => ({ org, user, admin, removed: false });
    const world: World = {
      orgs,
      users,
      districts: ["district", "other"],
      under: { school: "district" },
      personal: ["own"],
      members: [
        member("own", educator!, true),
        member("school", cote!),
        member("school", manager!),
        member("school", idle!),
        member("school", schoolAdmin!, true),
        member("district", districtAdmin!, true),
        member("other", otherAdmin!, true),
      ],
      classes: [
        { id: "class", org: "school", status: "active", endsOn: null, deleteOn: "2027-08-31" },
        { id: "second", org: "school", status: "active", endsOn: null, deleteOn: "2027-08-31" },
        { id: "mine", org: "own", status: "active", endsOn: null, deleteOn: "2027-08-31" },
      ],
      staff: [
        { classId: "class", org: "school", user: cote!, role: "co-teacher", removed: false },
        { classId: "mine", org: "own", user: educator!, role: "teacher", removed: false },
      ],
      students: [
        { id: "kid", org: "school" },
        { id: "peer", org: "school" },
        { id: "pupil", org: "own" },
      ],
      enrollments: [
        { classId: "class", org: "school", student: "kid", removed: false },
        { classId: "second", org: "school", student: "kid", removed: false },
        { classId: "class", org: "school", student: "peer", removed: false },
        { classId: "mine", org: "own", student: "pupil", removed: false },
      ],
      links: [{ org: "school", user: manager!, student: "kid" }],
      owners: [],
    };
    const does = (userId: string, request: AccessRequest) => {
      const got = decisionFor(world, { kind: "user", userId }, request);
      return got.allowed ? (got.admin ? "reads" : "yes") : "no";
    };
    const kid = (classId = "class") => ({ classId, studentId: "kid" });
    const requests: AccessRequest[] = [
      { action: "work.see", ...kid() },
      { action: "work.see", ...kid("second") },
      { action: "work.see", classId: "class", studentId: "peer" },
      { action: "goals.change", studentId: "kid" },
      { action: "profile.change", studentId: "kid" },
      { action: "class.change", classId: "class" },
      { action: "student.change", studentId: "kid" },
      { action: "caselinks.manage", studentId: "kid" },
    ];
    const all = (userId: string) => requests.map((request) => does(userId, request));
    const nothing = requests.map(() => "no");
    // In the order above: kid's work in two classes, a classmate's, goals, supports, the class, their name, case managers.
    expect(all(free!)).toEqual(nothing);
    expect(all(educator!)).toEqual(nothing);
    expect(all(idle!)).toEqual(nothing);
    expect(all(otherAdmin!)).toEqual(nothing);
    expect(all(cote!)).toEqual(["yes", "no", "yes", "yes", "yes", "yes", "yes", "yes"]);
    expect(all(manager!)).toEqual(["yes", "yes", "no", "yes", "yes", "no", "no", "no"]);
    const reader = ["reads", "reads", "reads", "no", "no", "no", "no", "yes"];
    expect(all(schoolAdmin!)).toEqual(reader);
    expect(all(districtAdmin!)).toEqual(reader);
    // The educator, in their own space, is its whole staff; no admin of a school or district reaches in.
    const pupil: AccessRequest = { action: "work.see", classId: "mine", studentId: "pupil" };
    expect(does(educator!, pupil)).toBe("yes");
    for (const other of [free!, schoolAdmin!, districtAdmin!, otherAdmin!]) expect(does(other, pupil)).toBe("no");
    // A case manager marks, and it is recorded as theirs; they don't do the work.
    expect(does(manager!, { action: "work.write", ...kid() })).toBe("no");
    expect(decisionFor(world, { kind: "user", userId: manager! }, { action: "work.mark", ...kid() })).toEqual({
      allowed: true,
      recorded: true,
    });
    expect(does(manager!, { action: "record.export", ...kid() })).toBe("yes");
    expect(does(manager!, { action: "answerkey.get", classId: "second" })).toBe("yes");
    expect(does(manager!, { action: "live.run", classId: "class" })).toBe("no");
    expect(does(manager!, { action: "log.see", classId: "class" })).toBe("no");
    expect(does(districtAdmin!, { action: "teachers.manage", organizationId: "school" })).toBe("yes");
    expect(does(schoolAdmin!, { action: "teachers.manage", organizationId: "district" })).toBe("no");
    // A district admin manages a school's people as its own admin does; another district's admin doesn't.
    for (const manage of [
      { action: "teachers.manage", organizationId: "school" },
      { action: "invitations.manage", organizationId: "school" },
      { action: "staff.assign", classId: "class" },
    ] as const) {
      expect(does(districtAdmin!, manage)).toBe("yes");
      expect(does(schoolAdmin!, manage)).toBe("yes");
      expect(does(otherAdmin!, manage)).toBe("no");
      expect(does(idle!, manage)).toBe("no");
    }
  });

  it("counts the day in the westernmost US states", () => {
    expect(todayFor(NOW)).toBe(TODAY);
    expect(todayFor(Date.parse("2027-03-16T09:59:00Z"))).toBe(TODAY);
    expect(todayFor(Date.parse("2027-03-16T10:00:00Z"))).toBe("2027-03-16");
  });
});
