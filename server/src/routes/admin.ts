/**
 * What admins see of their school or district (docs/tiers-plan.md): who teaches, which students there are, and the
 * log of what admins have read. A class, a student's work, supports and goals they read through the routes teachers
 * use. A district's admin reaches its schools; a school's admin that school. Everything read is written to the admins'
 * log (adminLog.ts), which teachers never see. Anyone else is answered "no such thing".
 */
import type {
  AdminLogBody,
  AdminOrganizationsBody,
  AdminStudentBody,
  AdminStudentsBody,
  AdminTeacherBody,
  AdminTeachersBody,
} from "../../../shared/admin";
import { LOG_PAGE_MAX } from "../../../shared/accessLog";
import { DELETED_ACTOR } from "../account";
import { todayFor } from "../access/dates";
import { logAdminTarget, logListing } from "../adminLog";
import { ApiError, json, type Route, type RouteContext } from "../app";
import { requireAccess, requireUser } from "../http";
import { licenseStates } from "../licenses";
import { within } from "../organizations";

const LIST_MAX = 500;
const PAGE = 50;

/** The organization in the path, once the rules say the signed-in user is its (or its district's) admin. */
async function administering(context: RouteContext) {
  const adminId = await requireUser(context);
  const organizationId = context.params.organizationId!;
  await requireAccess(context, { action: "classes.organization", organizationId });
  return { adminId, organizationId };
}

/** The teachers of the organization and its schools (members, admins too), or the one with id `userId`. */
async function teachers(db: D1Database, organizationId: string, userId: string | null, now: number) {
  const [members, classes] = await db.batch<Record<string, string | number | null>>([
    db
      .prepare(
        `SELECT u.id AS userId, u.name, u.email, m.is_admin AS admin, m.organization_id AS organizationId
         FROM organization_members m JOIN users u ON u.id = m.user_id
         WHERE m.organization_id IN ${within("?1")} AND m.removed_at IS NULL AND (?2 IS NULL OR u.id = ?2)
         ORDER BY u.name, u.id, m.organization_id LIMIT ?3`,
      )
      .bind(organizationId, userId, LIST_MAX),
    db
      .prepare(
        `SELECT cs.user_id AS userId, c.id, c.name, cs.role, c.organization_id AS organizationId
         FROM class_staff cs JOIN classes c ON c.id = cs.class_id
         WHERE c.organization_id IN ${within("?1")} AND c.delete_on >= ?2 AND cs.removed_at IS NULL
           AND (?3 IS NULL OR cs.user_id = ?3) ORDER BY c.name, c.id LIMIT 5000`,
      )
      .bind(organizationId, todayFor(now), userId),
  ]);
  const of = new Map<string, AdminTeacherBody>();
  for (const row of members!.results) {
    const teacher = of.get(row.userId as string) ?? {
      userId: row.userId as string,
      name: row.name as string,
      email: row.email as string,
      memberOf: [],
      classes: [],
    };
    teacher.memberOf.push({ organizationId: row.organizationId as string, admin: row.admin === 1 });
    of.set(teacher.userId, teacher);
  }
  for (const row of classes!.results) {
    of.get(row.userId as string)?.classes.push({
      id: row.id as string,
      name: row.name as string,
      role: row.role as "teacher" | "co-teacher",
      organizationId: row.organizationId as string,
    });
  }
  return [...of.values()];
}

/** `?limit=` and `?before=`, the `next` of the page before. */
function page(context: RouteContext): { limit: number; at: number | null; id: string | null } {
  const limit = context.url.searchParams.get("limit") ?? String(PAGE);
  if (!/^\d{1,3}$/.test(limit) || Number(limit) < 1 || Number(limit) > LOG_PAGE_MAX) throw new ApiError("bad_request");
  const before = context.url.searchParams.get("before");
  if (before === null) return { limit: Number(limit), at: null, id: null };
  const found = /^(\d{1,15})\.([A-Za-z0-9_-]{1,64})$/.exec(before);
  if (!found) throw new ApiError("bad_request");
  return { limit: Number(limit), at: Number(found[1]), id: found[2]! };
}

export const adminRoutes: readonly Route[] = [
  {
    // The schools and districts one administers: one's own, and those under a district one administers.
    method: "GET",
    path: "/api/admin/organizations",
    async handler(context) {
      const userId = await requireUser(context);
      const { env, now } = context;
      const { results } = await env.DB.prepare(
        `SELECT DISTINCT o.id, o.name, o.kind, o.district_id AS districtId FROM organizations o
         JOIN organization_members m ON m.organization_id IN (o.id, o.district_id) AND m.user_id = ?1
           AND m.removed_at IS NULL AND m.is_admin = 1
         WHERE o.kind IN ('school', 'district') ORDER BY o.kind, o.name, o.id LIMIT ?2`,
      )
        .bind(userId, LIST_MAX)
        .all<Omit<AdminOrganizationsBody["organizations"][number], "license">>();
      if (results.length === 0) throw new ApiError("not_found");
      const licenses = await licenseStates(
        env.DB,
        results.map((o) => o.id),
        now,
      );
      return json({
        organizations: results.map((o) => ({ ...o, license: licenses.get(o.id)! })),
      } satisfies AdminOrganizationsBody);
    },
  },
  {
    // Its students, with their classes. `?q=`: of that name; `?after=`: the `next` of the page before.
    method: "GET",
    path: "/api/organizations/:organizationId/students",
    async handler(context) {
      const { adminId, organizationId } = await administering(context);
      const q = (context.url.searchParams.get("q") ?? "").trim();
      const after = Number(context.url.searchParams.get("after") ?? 0);
      if (q.length > 80 || !Number.isSafeInteger(after) || after < 0) throw new ApiError("bad_request");
      const db = context.env.DB;
      const today = todayFor(context.now);
      const listed = `SELECT s.id, s.display_name, s.organization_id FROM students s
        WHERE s.organization_id IN ${within("?1")} AND s.display_name LIKE ?2 ESCAPE '\\'
          AND EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id
            WHERE e.student_id = s.id AND e.removed_at IS NULL AND c.delete_on >= ?3)
        ORDER BY s.display_name COLLATE NOCASE, s.id LIMIT ${LIST_MAX + 1} OFFSET ?4`;
      const values = [organizationId, `%${q.replace(/[\\%_]/g, "\\$&")}%`, today, after] as const;
      const { results } = await db
        .prepare(
          `SELECT s.id, s.display_name AS name, s.organization_id AS organizationId, c.id AS classId,
             c.name AS className FROM (${listed}) s
           JOIN enrollments e ON e.student_id = s.id AND e.removed_at IS NULL
           JOIN classes c ON c.id = e.class_id AND c.delete_on >= ?3
           ORDER BY s.display_name COLLATE NOCASE, s.id, c.name, c.id`,
        )
        .bind(...values)
        .all<{ id: string; name: string; organizationId: string; classId: string; className: string }>();
      const students = new Map<string, AdminStudentBody>();
      for (const row of results) {
        const student = students.get(row.id) ?? {
          id: row.id,
          name: row.name,
          organizationId: row.organizationId,
          classes: [],
        };
        student.classes.push({ id: row.classId, name: row.className });
        students.set(row.id, student);
      }
      const all = [...students.values()];
      const shown = all.slice(0, LIST_MAX);
      await logListing(
        db,
        adminId,
        organizationId,
        shown.map((s) => s.organizationId),
        context.now,
      );
      return json({
        students: shown,
        next: all.length > LIST_MAX ? String(after + LIST_MAX) : null,
      } satisfies AdminStudentsBody);
    },
  },
  {
    method: "GET",
    path: "/api/organizations/:organizationId/teachers",
    async handler(context) {
      const { adminId, organizationId } = await administering(context);
      const db = context.env.DB;
      const found = await teachers(db, organizationId, null, context.now);
      await logListing(
        db,
        adminId,
        organizationId,
        found.flatMap((t) => t.memberOf.map((m) => m.organizationId)),
        context.now,
      );
      return json({ teachers: found } satisfies AdminTeachersBody);
    },
  },
  {
    method: "GET",
    path: "/api/organizations/:organizationId/teachers/:userId",
    async handler(context) {
      const { adminId, organizationId } = await administering(context);
      const userId = context.params.userId!;
      const db = context.env.DB;
      const [teacher] = await teachers(db, organizationId, userId, context.now);
      if (!teacher) throw new ApiError("not_found");
      for (const { organizationId: of } of teacher.memberOf)
        await logAdminTarget(
          db,
          adminId,
          { organizationId: of, classId: null, kind: "teacher", targetId: userId },
          context.now,
        );
      return json(teacher);
    },
  },
  {
    // What admins have read of `?organization=` (and, for a district, of its schools), newest first.
    method: "GET",
    path: "/api/admin/access-log",
    async handler(context) {
      await requireUser(context);
      const organizationId = context.url.searchParams.get("organization") ?? "";
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(organizationId)) throw new ApiError("bad_request");
      await requireAccess(context, { action: "log.organization", organizationId });
      const { limit, at, id } = page(context);
      const { results } = await context.env.DB.prepare(
        `SELECT l.id, l.at, l.organization_id, l.class_id, l.admin_id, l.target_kind, l.target_id,
           (SELECT name FROM users WHERE id = l.admin_id) AS admin_name,
           (SELECT name FROM classes WHERE id = l.class_id) AS class_name,
           CASE l.target_kind
             WHEN 'student' THEN (SELECT display_name FROM students WHERE id = l.target_id)
             WHEN 'class' THEN (SELECT name FROM classes WHERE id = l.target_id)
             WHEN 'teacher' THEN (SELECT name FROM users WHERE id = l.target_id)
             ELSE (SELECT name FROM organizations WHERE id = l.target_id)
           END AS target_name
         FROM admin_access_log l WHERE l.organization_id IN ${within("?1")}
           AND (?2 IS NULL OR l.at < ?2 OR (l.at = ?2 AND l.id < ?3))
         ORDER BY l.at DESC, l.id DESC LIMIT ?4`,
      )
        .bind(organizationId, at, id, limit + 1)
        .all<{
          id: string;
          at: number;
          organization_id: string;
          class_id: string | null;
          admin_id: string;
          target_kind: AdminLogBody["lines"][number]["target"]["kind"];
          target_id: string;
          admin_name: string | null;
          class_name: string | null;
          target_name: string | null;
        }>();
      const rows = results.slice(0, limit);
      const last = rows.at(-1);
      return json({
        lines: rows.map((row) => ({
          id: row.id,
          at: row.at,
          organizationId: row.organization_id,
          // Null: the account was deleted.
          admin: row.admin_id === DELETED_ACTOR ? null : row.admin_name,
          target: { kind: row.target_kind, id: row.target_id, name: row.target_name },
          classId: row.class_id,
          className: row.class_name,
        })),
        next: results.length > limit && last ? `${last.at}.${last.id}` : null,
      } satisfies AdminLogBody);
    },
  },
];
