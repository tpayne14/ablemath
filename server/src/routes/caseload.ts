/**
 * Case managers (docs/tiers-plan.md): each has a caseload of students, seen in every class. A case manager asks for a
 * student and an admin, or a teacher or co-teacher of the student, says yes or no; either may also add one directly. A
 * school's or district's students only.
 */
import { parseCaseloadRequest, type CaseloadBody, type CaseloadSearchBody } from "../../../shared/caseload";
import { parseEmail, type StaffBody } from "../../../shared/classes";
import { authorize } from "../access";
import { todayFor } from "../access/dates";
import { ApiError, json, type Route, type RouteContext } from "../app";
import { requireAccess, requireUser } from "../http";
import { newId } from "../ids";
import { requireLicense, requireSchoolFeature } from "../licenses";
import { classesOf, disconnect } from "../liveRooms";
import { logStudent, staffOfStudent } from "../studentLinks";
import { member, organizationOf } from "./people";

export const CASE_MANAGERS_MAX = 20;
/** Requests one person may have waiting. */
const WAITING_MAX = 100;
const FOUND_MAX = 20;
const LIST_MAX = 500;

/** SQL: the school `organization` is one `user` (?1) belongs to, or is under a district they belong to. */
const MY_SCHOOLS = `SELECT o.id FROM organizations o JOIN organization_members m
  ON m.organization_id IN (o.id, o.district_id) AND m.user_id = ?1 AND m.removed_at IS NULL WHERE o.kind = 'school'`;

/** Adds the student to the caseload, forgets their request, and writes it in the log of each class they are in. */
async function add(context: RouteContext, studentId: string, userId: string, by: string): Promise<void> {
  const db = context.env.DB;
  const others = await db
    .prepare("SELECT COUNT(*) AS n FROM caseloads WHERE student_id = ?1 AND user_id <> ?2")
    .bind(studentId, userId)
    .first<number>("n");
  if (others! >= CASE_MANAGERS_MAX) throw new ApiError("limit");
  const organizationId = await organizationOf(db, "students", studentId);
  await db.batch([
    logStudent(
      db,
      "case_add",
      studentId,
      by,
      context.now,
      "NOT EXISTS (SELECT 1 FROM caseloads WHERE student_id = ?1 AND user_id = ?4)",
      userId,
    ),
    db
      .prepare(
        `INSERT OR IGNORE INTO caseloads (organization_id, student_id, user_id, approved_by, approved_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`,
      )
      .bind(organizationId, studentId, userId, by, context.now),
    db.prepare("DELETE FROM caseload_requests WHERE student_id = ?1 AND user_id = ?2").bind(studentId, userId),
  ]);
}

/** Takes the student off their caseload, and closes what they have open of that student's classes. */
async function drop(context: RouteContext, studentId: string, userId: string, by: string): Promise<void> {
  const db = context.env.DB;
  const who = { role: "staff", id: userId } as const;
  await db.batch([
    logStudent(
      db,
      "case_remove",
      studentId,
      by,
      context.now,
      "EXISTS (SELECT 1 FROM caseloads WHERE student_id = ?1 AND user_id = ?4)",
      userId,
    ),
    db.prepare("DELETE FROM caseloads WHERE student_id = ?1 AND user_id = ?2").bind(studentId, userId),
  ]);
  const classes = await classesOf(db, { role: "student", id: studentId });
  await disconnect(context.env, who, classes);
}

interface RequestRow {
  id: string;
  student_id: string;
  user_id: string;
}

async function findRequest(db: D1Database, id: string): Promise<RequestRow> {
  const row = await db
    .prepare("SELECT id, student_id, user_id FROM caseload_requests WHERE id = ?1")
    .bind(id)
    .first<RequestRow>();
  if (!row) throw new ApiError("not_found");
  return row;
}

export const caseloadRoutes: readonly Route[] = [
  {
    method: "GET",
    path: "/api/students/:studentId/case-managers",
    async handler(context) {
      await requireUser(context);
      const studentId = context.params.studentId!;
      await requireAccess(context, { action: "caselinks.see", studentId });
      const { results } = await context.env.DB.prepare(
        `SELECT u.id AS userId, u.name, u.email FROM caseloads l JOIN users u ON u.id = l.user_id
         WHERE l.student_id = ?1 ORDER BY u.name, u.id LIMIT ?2`,
      )
        .bind(studentId, CASE_MANAGERS_MAX)
        .all<Omit<StaffBody, "role">>();
      return json({ caseManagers: results });
    },
  },
  {
    // Added without being asked for, by an admin or a teacher of the student.
    method: "POST",
    path: "/api/students/:studentId/case-managers",
    async handler(context) {
      const by = await requireUser(context);
      const email = parseEmail(context.body);
      const studentId = context.params.studentId!;
      // `reading`: that the student is in a teacher's own space is said before anything about a license.
      await requireAccess(context, { action: "caselinks.manage", studentId }, { reading: true });
      const db = context.env.DB;
      const organizationId = await organizationOf(db, "students", studentId);
      await requireSchoolFeature(db, organizationId);
      await requireLicense(db, { organizationId }, context.now);
      const userId = await member(db, organizationId, email, { orDistrict: true });
      await add(context, studentId, userId, by);
      return json({ userId }, 201);
    },
  },
  {
    method: "DELETE",
    path: "/api/students/:studentId/case-managers/:userId",
    async handler(context) {
      const by = await requireUser(context);
      const { studentId, userId } = context.params as { studentId: string; userId: string };
      await requireAccess(context, { action: "caselinks.manage", studentId });
      await drop(context, studentId, userId, by);
      return json({ status: "ok" });
    },
  },
  {
    // As above, and also by the case manager themself.
    method: "DELETE",
    path: "/api/caseload/:studentId/:userId",
    async handler(context) {
      const by = await requireUser(context);
      const { studentId, userId } = context.params as { studentId: string; userId: string };
      const own =
        userId === by &&
        (await context.env.DB.prepare("SELECT 1 AS found FROM caseloads WHERE student_id = ?1 AND user_id = ?2")
          .bind(studentId, by)
          .first()) !== null;
      if (!own) await requireAccess(context, { action: "caselinks.manage", studentId });
      await drop(context, studentId, userId, by);
      return json({ status: "ok" });
    },
  },
  {
    // One's own caseload, what one has asked for, and what is waiting for one's yes or no.
    method: "GET",
    path: "/api/caseload",
    async handler(context) {
      const userId = await requireUser(context);
      const db = context.env.DB;
      const today = todayFor(context.now);
      const { results: mine } = await db
        .prepare(
          `SELECT s.id, s.display_name AS name, s.organization_id AS organizationId, c.id AS classId,
             c.name AS className
           FROM caseloads l JOIN students s ON s.id = l.student_id
           LEFT JOIN enrollments e ON e.student_id = s.id AND e.removed_at IS NULL
           LEFT JOIN classes c ON c.id = e.class_id AND c.delete_on >= ?2
           WHERE l.user_id = ?1 AND EXISTS (SELECT 1 FROM organizations o JOIN organization_members m
             ON m.organization_id IN (o.id, o.district_id) AND m.user_id = ?1 AND m.removed_at IS NULL
             WHERE o.id = s.organization_id)
           ORDER BY s.display_name COLLATE NOCASE, s.id, c.name, c.id LIMIT 2000`,
        )
        .bind(userId, today)
        .all<{
          id: string;
          name: string;
          organizationId: string;
          classId: string | null;
          className: string | null;
        }>();
      const students = new Map<string, CaseloadBody["students"][number]>();
      for (const row of mine) {
        const student = students.get(row.id) ?? {
          id: row.id,
          name: row.name,
          organizationId: row.organizationId,
          classes: [],
        };
        if (row.classId !== null) student.classes.push({ id: row.classId, name: row.className! });
        students.set(row.id, student);
      }
      const { results: requests } = await db
        .prepare(
          `SELECT r.id, r.student_id AS studentId, s.display_name AS name, r.requested_at AS askedAt
           FROM caseload_requests r JOIN students s ON s.id = r.student_id
           WHERE r.user_id = ?1 ORDER BY r.requested_at, r.id LIMIT ?2`,
        )
        .bind(userId, WAITING_MAX)
        .all<CaseloadBody["requests"][number]>();
      // Those they might answer (teaching the student, or an admin), each then put to the rules.
      const { results: candidates } = await db
        .prepare(
          `SELECT r.id, r.student_id AS studentId, s.display_name AS studentName, u.id AS userId, u.name AS userName,
             u.email AS userEmail, r.requested_at AS askedAt
           FROM caseload_requests r JOIN students s ON s.id = r.student_id JOIN users u ON u.id = r.user_id
           WHERE ${staffOfStudent("?1", "r.student_id")} OR EXISTS (SELECT 1 FROM organizations o
             JOIN organization_members m ON m.organization_id IN (o.id, o.district_id) AND m.user_id = ?1
               AND m.removed_at IS NULL AND m.is_admin = 1 WHERE o.id = r.organization_id)
           ORDER BY r.requested_at, r.id LIMIT ?2`,
        )
        .bind(userId, LIST_MAX)
        .all<CaseloadBody["toAnswer"][number]>();
      const toAnswer: CaseloadBody["toAnswer"] = [];
      for (const request of candidates) {
        const may = await authorize(
          db,
          { kind: "user", userId },
          { action: "caselinks.manage", studentId: request.studentId },
          context.now,
        );
        if (may.allowed) toAnswer.push(request);
      }
      return json({ students: [...students.values()], requests, toAnswer } satisfies CaseloadBody);
    },
  },
  {
    // To ask for a student by name: names and schools only, of one's own school or district.
    method: "GET",
    path: "/api/caseload/students",
    async handler(context) {
      const userId = await requireUser(context);
      const q = (context.url.searchParams.get("q") ?? "").trim();
      if (q.length < 2 || q.length > 80) throw new ApiError("bad_request");
      const { results } = await context.env.DB.prepare(
        `SELECT s.id, s.display_name AS name, o.id AS organizationId, o.name AS school FROM students s
         JOIN organizations o ON o.id = s.organization_id
         WHERE o.id IN (${MY_SCHOOLS}) AND s.display_name LIKE ?2 ESCAPE '\\'
           AND EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id
             WHERE e.student_id = s.id AND e.removed_at IS NULL AND c.delete_on >= ?3)
         ORDER BY s.display_name COLLATE NOCASE, s.id LIMIT ?4`,
      )
        .bind(userId, `%${q.replace(/[\\%_]/g, "\\$&")}%`, todayFor(context.now), FOUND_MAX)
        .all<CaseloadSearchBody["students"][number]>();
      return json({ students: results } satisfies CaseloadSearchBody);
    },
  },
  {
    method: "POST",
    path: "/api/caseload/requests",
    async handler(context) {
      const userId = await requireUser(context);
      const { studentId } = parseCaseloadRequest(context.body);
      const db = context.env.DB;
      // A teacher's own space has no case managers: told only to who teaches the student.
      const teaches = await authorize(
        db,
        { kind: "user", userId },
        { action: "caselinks.see", studentId },
        context.now,
      );
      if (teaches.allowed) await requireSchoolFeature(db, await organizationOf(db, "students", studentId));
      await requireAccess(context, { action: "caseload.ask", studentId });
      const there = await db
        .prepare("SELECT 1 AS found FROM caseloads WHERE student_id = ?1 AND user_id = ?2")
        .bind(studentId, userId)
        .first();
      if (there) throw new ApiError("conflict");
      const organizationId = await organizationOf(db, "students", studentId);
      await db
        .prepare(
          `INSERT OR IGNORE INTO caseload_requests (id, organization_id, student_id, user_id, requested_at)
           SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM caseload_requests WHERE user_id = ?4) < ?6`,
        )
        .bind(newId(), organizationId, studentId, userId, context.now, WAITING_MAX)
        .run();
      const id = await db
        .prepare("SELECT id FROM caseload_requests WHERE student_id = ?1 AND user_id = ?2")
        .bind(studentId, userId)
        .first<string>("id");
      if (!id) throw new ApiError("limit");
      return json({ id }, 201);
    },
  },
  {
    method: "POST",
    path: "/api/caseload/requests/:requestId/approve",
    async handler(context) {
      const by = await requireUser(context);
      const db = context.env.DB;
      const request = await findRequest(db, context.params.requestId!);
      await requireAccess(context, { action: "caselinks.manage", studentId: request.student_id });
      const stillThere = await db
        .prepare(
          `SELECT 1 AS found FROM students s JOIN organizations o ON o.id = s.organization_id
           JOIN organization_members m ON m.organization_id IN (o.id, o.district_id) AND m.removed_at IS NULL
           WHERE s.id = ?1 AND m.user_id = ?2`,
        )
        .bind(request.student_id, request.user_id)
        .first();
      if (!stillThere) throw new ApiError("not_found");
      await add(context, request.student_id, request.user_id, by);
      return json({ status: "ok" });
    },
  },
  {
    // No, by those who could say yes; or taken back by who asked.
    method: "POST",
    path: "/api/caseload/requests/:requestId/decline",
    worksUnlicensed: true,
    async handler(context) {
      const by = await requireUser(context);
      const db = context.env.DB;
      const request = await findRequest(db, context.params.requestId!);
      if (request.user_id !== by)
        await requireAccess(context, { action: "caselinks.manage", studentId: request.student_id });
      await db.prepare("DELETE FROM caseload_requests WHERE id = ?1").bind(request.id).run();
      return json({ status: "ok" });
    },
  },
];
