/**
 * Made-up schools and districts for the access property tests, and a second statement of docs/phase3-plan.md section 3
 * as the account tiers changed it (docs/tiers-plan.md, section 1), written on its own (a table and "which hats does this person wear here"), to compare src/access against.
 */
import fc from "fast-check";
import { APPROVAL_VERSION } from "../../shared/classes";
import { seeding } from "./d1";
import type { AccessRequest, Action, Actor, ClassStatus, Decision, Facts, StaffRole } from "../src/access/rules";

export const TODAY = "2027-03-15";
export const NOW = Date.parse(`${TODAY}T20:00:00Z`);

export interface World {
  orgs: string[];
  users: string[];
  members: { org: string; user: string; admin: boolean; removed: boolean }[];
  classes: { id: string; org: string; status: ClassStatus; endsOn: string | null; deleteOn: string }[];
  staff: { classId: string; org: string; user: string; role: StaffRole; removed: boolean }[];
  students: { id: string; org: string }[];
  enrollments: { classId: string; org: string; student: string; removed: boolean }[];
  /** Caseloads: a case manager and a student of the school `org`. */
  links: { org: string; user: string; student: string }[];
  /** Organizations that are districts, and which district each school is under. A district has no classes. */
  districts?: string[];
  under?: Record<string, string>;
  /** Organizations that are one teacher's own space; the others are schools. */
  personal?: string[];
  /** Who has confirmed their school's approval; `current`: the wording in force, not an older one. */
  approvals?: { org: string; user: string; current: boolean }[];
  /** Boards saved online. */
  boards?: { id: string; org: string; owner: string }[];
  /** Users who are the app's owner. */
  owners: string[];
}

export const emailOf = (user: string) => `${user.replaceAll("_", "")}@example.test`;
export const boardNameOf = (boardId: string) => `Board ${boardId.replaceAll("_", "")}`;
export const classNameOf = (classId: string) => `Class ${classId.replaceAll("_", "")}`;
export const studentNameOf = (studentId: string) => `Pupil ${studentId.replaceAll("_", "")}`;
export const ownerList = (world: World) => world.owners.map(emailOf);

/** An id of the form the database accepts, readable in a failure. */
export const id = (name: string) => name.padEnd(22, "_");

export interface Size {
  orgs: number;
  users: number;
  classes: number;
  students: number;
}

const often = <T>(value: fc.Arbitrary<T>, nulls = 1, values = 2) =>
  fc.oneof({ weight: nulls, arbitrary: fc.constant(null) }, { weight: values, arbitrary: value });
const mostly = (rare: number) => fc.integer({ min: 0, max: rare }).map((n) => n === 0);

export function worlds(size: Size): fc.Arbitrary<World> {
  const list = <T>(item: fc.Arbitrary<T>, length: number) => fc.array(item, { minLength: length, maxLength: length });
  const org = fc.integer({ min: 0, max: size.orgs - 1 });
  return fc
    .record({
      // For each user and organization: a membership or none.
      members: list(list(often(fc.record({ admin: mostly(2), removed: mostly(5) })), size.orgs), size.users),
      classes: list(
        fc.record({
          org,
          status: fc.constantFrom<ClassStatus>("active", "active", "active", "ended"),
          endsOn: fc.constantFrom(null, null, "2027-06-10", TODAY, "2027-03-14"),
          deleteOn: fc.constantFrom("2027-08-31", "2027-08-31", TODAY, "2027-03-14"),
          staff: list(
            often(fc.record({ role: fc.constantFrom<StaffRole>("teacher", "co-teacher"), removed: mostly(5) })),
            size.users,
          ),
          enrolled: list(often(fc.record({ removed: mostly(5) })), size.students),
        }),
        size.classes,
      ),
      students: list(fc.record({ org, linked: list(mostly(3), size.users) }), size.students),
      owners: list(mostly(3), size.users),
      boards: list(list(mostly(2), size.orgs), size.users),
      personal: list(mostly(2), size.orgs),
      // The first organization may be a district, with some of the schools under it.
      district: mostly(1),
      under: list(mostly(1), size.orgs),
      approvals: list(list(often(fc.boolean()), size.orgs), size.users),
    })
    .map((raw) => {
      const orgs = Array.from({ length: size.orgs }, (_, o) => id(`org${o}`));
      const users = Array.from({ length: size.users }, (_, u) => id(`user${u}`));
      const district = raw.district ? orgs[0]! : null;
      // A district has no students or classes: what would be there goes to the next organization.
      const placed = (o: number) => orgs[district && o === 0 ? 1 : o]!;
      const students = raw.students.map((s, i) => ({ id: id(`student${i}`), org: placed(s.org) }));
      const members = raw.members.flatMap((row, u) =>
        row.flatMap((m, o) => (m ? [{ org: orgs[o]!, user: users[u]!, ...m }] : [])),
      );
      const isMember = (o: string, u: string) => members.some((m) => m.org === o && m.user === u);
      const owners = users.filter((_, u) => raw.owners[u]);
      const world: World = {
        orgs,
        users,
        members,
        students,
        classes: [],
        staff: [],
        enrollments: [],
        links: [],
        owners,
      };
      world.districts = district ? [district] : [];
      world.personal = orgs.filter((o, i) => raw.personal[i] && o !== district);
      world.under = Object.fromEntries(
        orgs.flatMap((o, i) =>
          district && o !== district && raw.under[i] && !world.personal!.includes(o) ? [[o, district]] : [],
        ),
      );
      const belongs = (o: string, u: string) => isMember(o, u) || (!!world.under![o] && isMember(world.under![o]!, u));
      world.approvals = raw.approvals.flatMap((row, u) =>
        row.flatMap((current, o) =>
          current !== null && isMember(orgs[o]!, users[u]!) ? [{ org: orgs[o]!, user: users[u]!, current }] : [],
        ),
      );
      world.boards = raw.boards.flatMap((row, u) =>
        row.flatMap((has, o) =>
          has && isMember(orgs[o]!, users[u]!) ? [{ id: id(`board${u}-${o}`), org: orgs[o]!, owner: users[u]! }] : [],
        ),
      );
      raw.classes.forEach((c, i) => {
        const classId = id(`class${i}`);
        const at = placed(c.org);
        world.classes.push({ id: classId, org: at, status: c.status, endsOn: c.endsOn, deleteOn: c.deleteOn });
        c.staff.forEach((s, u) => {
          if (s && isMember(at, users[u]!)) world.staff.push({ classId, org: at, user: users[u]!, ...s });
        });
        c.enrolled.forEach((e, s) => {
          if (e && students[s]!.org === at)
            world.enrollments.push({ classId, org: at, student: students[s]!.id, ...e });
        });
      });
      raw.students.forEach((s, i) => {
        const at = students[i]!.org;
        s.linked.forEach((linked, u) => {
          if (linked && belongs(at, users[u]!))
            world.links.push({ org: at, user: users[u]!, student: students[i]!.id });
        });
      });
      return world;
    });
}

/** Everyone, including nobody and people who don't exist. */
export function actors(world: World): (Actor | null)[] {
  return [
    null,
    ...[...world.users, id("nouser")].map((userId): Actor => ({ kind: "user", userId })),
    ...[...world.students.map((s) => s.id), id("nostudent")].map((studentId): Actor => ({
      kind: "student",
      studentId,
    })),
  ];
}

/** Every action on everything, including ids that don't exist and pairs from different organizations. */
export function requests(world: World): AccessRequest[] {
  const classIds = [...world.classes.map((c) => c.id), id("noclass")];
  const studentIds = [...world.students.map((s) => s.id), id("nostudent")];
  const orgIds = [...world.orgs, id("noorg")];
  return [
    ...classIds.flatMap((classId) => [
      { action: "people.see", classId } as const,
      { action: "class.change", classId } as const,
      { action: "class.see", classId } as const,
      { action: "class.delete", classId } as const,
      { action: "class.export", classId } as const,
      { action: "class.reopen", classId } as const,
      { action: "log.see", classId } as const,
      { action: "people.manage", classId } as const,
      { action: "staff.assign", classId } as const,
      { action: "join.manage", classId } as const,
      { action: "assignments.manage", classId } as const,
      { action: "answerkey.get", classId } as const,
      { action: "live.run", classId } as const,
      ...studentIds.flatMap((studentId) => [
        { action: "roster.see", classId, studentId } as const,
        { action: "work.see", classId, studentId } as const,
        { action: "work.write", classId, studentId } as const,
        { action: "work.mark", classId, studentId } as const,
        { action: "join.student", classId, studentId } as const,
        { action: "live.join", classId, studentId } as const,
        { action: "work.manage", classId, studentId } as const,
        { action: "record.export", classId, studentId } as const,
      ]),
    ]),
    ...studentIds.flatMap((studentId) => [
      { action: "student.change", studentId } as const,
      { action: "caselinks.see", studentId } as const,
      { action: "caseload.ask", studentId } as const,
      { action: "profile.change", studentId } as const,
      { action: "profile.see", studentId } as const,
      { action: "student.delete", studentId } as const,
      { action: "student.enroll", studentId } as const,
      { action: "caselinks.manage", studentId } as const,
      { action: "student.signout", studentId } as const,
      { action: "goals.see", studentId } as const,
      { action: "goals.add", studentId } as const,
      { action: "goals.change", studentId } as const,
    ]),
    ...[...(world.boards ?? []).map((b) => b.id), id("noboard")].flatMap((boardId) => [
      { action: "board.see", boardId } as const,
      { action: "board.change", boardId } as const,
    ]),
    ...[...orgIds, null].map((organizationId) => ({ action: "invitations.manage", organizationId }) as const),
    ...[...orgIds, null].map((organizationId) => ({ action: "license.grant", organizationId }) as const),
    ...orgIds.flatMap((organizationId) => [
      { action: "teachers.manage", organizationId } as const,
      { action: "class.create", organizationId } as const,
      { action: "board.create", organizationId } as const,
      { action: "approval.confirm", organizationId } as const,
      { action: "license.manage", organizationId } as const,
      { action: "log.organization", organizationId } as const,
      { action: "classes.organization", organizationId } as const,
    ]),
  ];
}

/** The facts for a request, read straight off the world (the D1 test checks the real loader against the same table). */
export function factsFromWorld(world: World, actor: Actor, request: AccessRequest): Facts | null {
  const cls = "classId" in request ? world.classes.find((c) => c.id === request.classId) : undefined;
  const student = "studentId" in request ? world.students.find((s) => s.id === request.studentId) : undefined;
  const board = "boardId" in request ? world.boards?.find((b) => b.id === request.boardId) : undefined;
  if (("classId" in request && !cls) || ("studentId" in request && !student)) return null;
  if ("boardId" in request && !board) return null;
  if (cls && student && cls.org !== student.org) return null;
  const personal = "organizationId" in request && request.organizationId === null;
  const organizationId =
    "organizationId" in request
      ? (world.orgs.find((o) => o === request.organizationId) ?? null)
      : (cls?.org ?? student?.org ?? board?.org ?? null);
  if (organizationId === null && !personal) return null;

  const userId = actor.kind === "user" ? actor.userId : null;
  const enrolled = (classId: string) =>
    !!student && world.enrollments.some((e) => e.classId === classId && e.student === student.id && !e.removed);
  const relevant = cls ? [cls] : student ? world.classes.filter((c) => enrolled(c.id)) : [];
  const member = world.members.find((m) => m.org === organizationId && m.user === userId && !m.removed);
  const self = actor.kind === "student" ? world.students.find((s) => s.id === actor.studentId) : undefined;

  const aboutOrganization = "organizationId" in request && organizationId !== null;
  return {
    today: TODAY,
    organizationId,
    organizationKind: organizationId === null ? null : kindOf(world, organizationId),
    approved:
      aboutOrganization && !!world.approvals?.some((a) => a.org === organizationId && a.user === userId && a.current),
    owner:
      (request.action === "invitations.manage" || request.action === "license.grant") &&
      userId !== null &&
      world.owners.includes(userId),
    membership: member && organizationId ? { organizationId, admin: member.admin } : null,
    district: districtMember(world, organizationId, userId),
    self: self ? { studentId: self.id, organizationId: self.org } : null,
    student: student
      ? {
          studentId: student.id,
          organizationId: student.org,
          caseLinked: world.links.some((l) => l.student === student.id && l.user === userId),
        }
      : null,
    board: board ? { boardId: board.id, organizationId: board.org, ownerId: board.owner } : null,
    classes: relevant.map((c) => ({
      classId: c.id,
      organizationId: c.org,
      status: c.status,
      endsOn: c.endsOn,
      deleteOn: c.deleteOn,
      staffRole: world.staff.find((s) => s.classId === c.id && s.user === userId && !s.removed)?.role ?? null,
      studentEnrolled: enrolled(c.id),
      caseLinked: world.links.some(
        (l) =>
          l.user === userId &&
          world.enrollments.some((e) => e.classId === c.id && e.student === l.student && !e.removed),
      ),
    })),
  };
}

export const kindOf = (world: World, org: string) =>
  world.districts?.includes(org) ? "district" : world.personal?.includes(org) ? "individual" : "school";

/** Their membership of the district the organization is under. */
function districtMember(world: World, org: string | null, userId: string | null) {
  const district = org === null ? undefined : world.under?.[org];
  const found = world.members.find((m) => m.org === district && m.user === userId && !m.removed);
  return found ? { admin: found.admin } : null;
}

// The second statement of the table. A "hat" is what someone is towards the very thing asked about.

type Hat = StaffRole | "caseManager" | "themself" | "admin" | "owner" | "member" | "boardOwner" | "reader";

const LEADS = { teacher: "yes", "co-teacher": "yes" } as const;
/** An admin of a school or district reads, and changes nothing of a class or a student. */
const READ = { ...LEADS, reader: "yes" } as const;

export const TABLE: Record<Action, Partial<Record<Hat, "yes" | "recorded">>> = {
  "roster.see": { ...READ, caseManager: "yes", themself: "yes" },
  "class.change": LEADS,
  "profile.change": { ...LEADS, caseManager: "yes" },
  "student.change": LEADS,
  "profile.see": { ...READ, caseManager: "yes" },
  "assignments.manage": LEADS,
  "work.see": { ...READ, caseManager: "yes", themself: "yes" },
  "work.write": { ...LEADS, themself: "yes" },
  "work.mark": { ...LEADS, caseManager: "recorded" },
  "work.manage": { ...LEADS, caseManager: "yes" },
  "record.export": { ...READ, caseManager: "yes" },
  "answerkey.get": { ...READ, caseManager: "yes" },
  "goals.see": { ...READ, caseManager: "yes" },
  "goals.add": { ...LEADS, caseManager: "yes" },
  "goals.change": { ...LEADS, caseManager: "yes" },
  "class.see": { ...READ, caseManager: "yes" },
  "class.delete": LEADS,
  "class.export": READ,
  "people.see": READ,
  "people.manage": LEADS,
  "student.delete": LEADS,
  "student.enroll": LEADS,
  "caselinks.see": READ,
  // An admin says yes or no to case managers too.
  "caselinks.manage": READ,
  "caseload.ask": { member: "yes" },
  "board.see": { boardOwner: "yes" },
  "board.change": { boardOwner: "yes" },
  "board.create": { member: "yes" },
  "class.create": { member: "yes" },
  "join.manage": LEADS,
  "join.student": LEADS,
  "live.run": LEADS,
  "live.join": { themself: "yes" },
  "student.signout": LEADS,
  "approval.confirm": { admin: "yes" },
  "invitations.manage": { admin: "yes", owner: "yes" },
  "teachers.manage": { admin: "yes" },
  "license.manage": { admin: "yes" },
  "license.grant": { owner: "yes" },
  "class.reopen": LEADS,
  "log.see": READ,
  "log.organization": { admin: "yes" },
  // A school's or district's admin only, never in a space of one's own (below).
  "classes.organization": { admin: "yes" },
  "staff.assign": { admin: "yes" },
};

/** Actions that change something, which an ended class doesn't allow. */
const CHANGES = new Set<Action>([
  "class.change",
  "profile.change",
  "student.change",
  "assignments.manage",
  "work.write",
  "work.mark",
  "work.manage",
  "goals.add",
  "goals.change",
  "join.manage",
  "join.student",
  "live.run",
  "live.join",
]);

/** What only an admin gets: a read, marked so that it goes in the admins' log (saying yes to a case manager isn't). */
const ADMIN_ONLY = new Set<Action>(
  (Object.keys(TABLE) as Action[]).filter((a) => TABLE[a].reader && a !== "caselinks.manage"),
);

export function expected(world: World, actor: Actor | null, request: AccessRequest): Decision {
  const no: Decision = { allowed: false };
  if (!actor) return no;
  const classId = "classId" in request ? request.classId : null;
  const studentId = "studentId" in request ? request.studentId : null;

  // An invitation to a space of one's own, and every organization's license, are in no organization: the owner's alone.
  if (
    (request.action === "invitations.manage" || request.action === "license.grant") &&
    request.organizationId === null
  ) {
    return actor.kind === "user" && world.owners.includes(actor.userId) ? { allowed: true, recorded: false } : no;
  }

  // Everything named must exist and be in one organization.
  const named = [
    ...(classId ? [world.classes.find((c) => c.id === classId)?.org] : []),
    ...(studentId ? [world.students.find((s) => s.id === studentId)?.org] : []),
    ...("organizationId" in request ? [world.orgs.find((o) => o === request.organizationId)] : []),
    ...("boardId" in request ? [world.boards?.find((b) => b.id === request.boardId)?.org] : []),
  ];
  const org = named[0];
  if (!org || named.some((other) => other !== org)) return no;

  const hats = new Set<Hat>();
  const inClass = (c: string) =>
    !studentId || world.enrollments.some((e) => e.classId === c && e.student === studentId && !e.removed);
  const usable = world.classes.filter((c) => {
    if (c.org !== org || !inClass(c.id) || (classId && c.id !== classId)) return false;
    if (c.deleteOn < TODAY) return false;
    return !CHANGES.has(request.action) || (c.status === "active" && (c.endsOn ?? TODAY) >= TODAY);
  });
  if (classId && usable.length === 0) return no;

  // The owner may invite into any organization, and license it, a member of it or not.
  const owners = request.action === "invitations.manage" || request.action === "license.grant";
  if (actor.kind === "user" && owners && world.owners.includes(actor.userId)) {
    return { allowed: true, recorded: false };
  }
  if (request.action === "license.grant") return no;

  if (actor.kind === "user") {
    const direct = world.members.find((m) => m.org === org && m.user === actor.userId && !m.removed);
    const above = districtMember(world, org, actor.userId);
    if (!direct && !above) return no;
    const kind = kindOf(world, org);
    // An admin of the school or district: a teacher's own space has none in this sense.
    const admin = kind !== "individual" && (!!direct?.admin || !!above?.admin);
    if (direct?.admin || above?.admin) hats.add("admin");
    if (direct && request.action === "board.create") hats.add("member");
    if (
      direct &&
      "boardId" in request &&
      world.boards?.some((b) => b.id === request.boardId && b.owner === actor.userId)
    ) {
      hats.add("boardOwner");
    }
    // Making a class: any member of a school; in a space of one's own only its teacher, once approval is confirmed.
    if (request.action === "approval.confirm" && !(kind === "individual" && direct?.admin)) return no;
    if (request.action === "classes.organization" && !admin) return no;
    if (request.action === "staff.assign" && !(admin && kind === "school")) return no;
    if (request.action === "class.create") {
      if (!direct || kind === "district" || (kind === "individual" && !direct.admin)) return no;
      const confirmed = world.approvals?.some((a) => a.org === org && a.user === actor.userId && a.current);
      if (kind === "individual" && !confirmed) return { allowed: false, needsApproval: true };
      hats.add("member");
    }
    if (request.action === "caseload.ask" && kind === "school") hats.add("member");
    const onCaseload = (student: string) => world.links.some((l) => l.user === actor.userId && l.student === student);
    const theirClass = (c: string) =>
      world.enrollments.some((e) => e.classId === c && !e.removed && onCaseload(e.student));
    // A case manager sees a class one of their students is in, and its key, to mark their work.
    if ((request.action === "class.see" || request.action === "answerkey.get") && classId && theirClass(classId))
      hats.add("caseManager");
    // A class role counts only for a member of the class's own school.
    const roleIn = (c: string) =>
      direct ? world.staff.find((s) => s.classId === c && s.user === actor.userId && !s.removed)?.role : undefined;
    // Deleting a student takes them out of every class, so every one must be one's own.
    const all = usable.every((c) => !!roleIn(c.id));
    for (const c of usable) {
      const role = roleIn(c.id);
      if (role && (request.action !== "student.delete" || all)) hats.add(role);
    }
    // Of a student's own things, in the classes they are in (an open one where something changes).
    // Goals need no class at all; supports an open one; work, the class they are in.
    const needsOne = request.action === "profile.change" || !!classId;
    if (studentId && onCaseload(studentId) && (!needsOne || usable.length > 0)) hats.add("caseManager");
    if (admin && !(classId && studentId && usable.length === 0)) hats.add("reader");
  } else {
    if (actor.studentId !== studentId) return no;
    if (usable.length > 0) hats.add("themself");
  }

  const answers = [...hats].map((hat) => TABLE[request.action][hat]);
  // Only because they are an admin.
  const without = [...hats].filter((hat) => hat !== "reader").map((hat) => TABLE[request.action][hat]);
  if (hats.has("reader") && ADMIN_ONLY.has(request.action) && !without.includes("yes") && !without.includes("recorded"))
    return { allowed: true, recorded: false, admin: true };
  if (answers.includes("yes")) return { allowed: true, recorded: false };
  return answers.includes("recorded") ? { allowed: true, recorded: true } : no;
}

/** The SQL that puts a world into the database. */
export function statements(world: World): [string, ...unknown[]][] {
  return [
    ["DELETE FROM boards"],
    ["DELETE FROM organizations"],
    ["DELETE FROM users"],
    // Districts first: their schools refer to them.
    ...[...world.orgs]
      .sort((a, b) => Number(kindOf(world, b) === "district") - Number(kindOf(world, a) === "district"))
      .map((o): [string, ...unknown[]] => [
        "INSERT INTO organizations (id, kind, name, created_at, district_id) VALUES (?1, ?2, 'A school', 0, ?3)",
        o,
        kindOf(world, o),
        world.under?.[o] ?? null,
      ]),
    // Every organization is licensed: what a missing or ended license refuses is tested apart (licenses.test.ts).
    ...world.orgs.map((o): [string, ...unknown[]] => [
      "INSERT INTO licenses (id, organization_id, starts_on, ends_on, made_by, made_at, ended_at, note) VALUES (?1, ?1, '2000-01-01', '2999-12-31', 'owner', 0, NULL, '')",
      o,
    ]),
    ...world.users.map((u): [string, ...unknown[]] => [
      // Used just now, so a request changes nothing by noting it.
      `INSERT INTO users (id, provider, subject, email, name, created_at, last_used_at)
       VALUES (?1, 'google', ?1, ?2, 'A teacher', 0, ?3)`,
      u,
      emailOf(u),
      Date.now(),
    ]),
    ...world.members.map((m): [string, ...unknown[]] => [
      "INSERT INTO organization_members VALUES (?1, ?2, ?3, 0, ?4)",
      m.org,
      m.user,
      Number(m.admin),
      m.removed ? 1 : null,
    ]),
    ...(world.approvals ?? []).map((a): [string, ...unknown[]] => [
      "INSERT INTO approvals VALUES (?1, ?2, ?3, 0)",
      a.org,
      a.user,
      a.current ? APPROVAL_VERSION : "an-older-wording",
    ]),
    ...(world.boards ?? []).map((b): [string, ...unknown[]] => [
      `INSERT INTO boards (id, organization_id, owner_id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 0, 0)`,
      b.id,
      b.org,
      b.owner,
      boardNameOf(b.id),
    ]),
    ...world.classes.map((c): [string, ...unknown[]] => [
      `INSERT INTO classes (id, organization_id, name, ends_on, delete_on, status, created_at)
       VALUES (?1, ?2, ?6, ?3, ?4, ?5, 0)`,
      c.id,
      c.org,
      c.endsOn,
      c.deleteOn,
      c.status,
      classNameOf(c.id),
    ]),
    ...world.staff.map((s): [string, ...unknown[]] => [
      "INSERT INTO class_staff VALUES (?1, ?2, ?3, ?4, 0, ?5)",
      s.classId,
      s.org,
      s.user,
      s.role,
      s.removed ? 1 : null,
    ]),
    ...world.students.map((s): [string, ...unknown[]] => [
      "INSERT INTO students (id, organization_id, display_name) VALUES (?1, ?2, ?3)",
      s.id,
      s.org,
      studentNameOf(s.id),
    ]),
    ...world.enrollments.map((e): [string, ...unknown[]] => [
      "INSERT INTO enrollments VALUES (?1, ?2, ?3, 0, ?4)",
      e.classId,
      e.org,
      e.student,
      e.removed ? 1 : null,
    ]),
    ...world.links.map((l): [string, ...unknown[]] => [
      "INSERT INTO caseloads (organization_id, user_id, student_id, approved_at) VALUES (?1, ?2, ?3, 0)",
      l.org,
      l.user,
      l.student,
    ]),
  ];
}

export async function seed(db: D1Database, world: World): Promise<void> {
  const into = seeding(db);
  await into.batch(statements(world).map(([sql, ...values]) => into.prepare(sql).bind(...values)));
}
