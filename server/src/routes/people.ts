/**
 * Co-teachers (docs/phase3-plan.md, step B3): each must already be in the organization. A school's or district's
 * classes only (docs/tiers-plan.md). Case managers are in caseload.ts.
 */
import { parseStaff, type StaffBody } from "../../../shared/classes";
import { ApiError, json, type Route } from "../app";
import { requireAccess, requireUser } from "../http";
import { disconnect } from "../liveRooms";
import { requireLicense, requireSchoolFeature } from "../licenses";
import { studentOfClass } from "../studentLinks";

export const STAFF_MAX = 30;

/** A current member of the organization with this address; `orDistrict`: of it or of its district. */
export async function member(
  db: D1Database,
  organizationId: string,
  email: string,
  { orDistrict = false } = {},
): Promise<string> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT u.id FROM users u JOIN organization_members m ON m.user_id = u.id
       WHERE m.organization_id IN (?1${orDistrict ? ", (SELECT district_id FROM organizations WHERE id = ?1)" : ""})
         AND m.removed_at IS NULL AND lower(u.email) = ?2 LIMIT 2`,
    )
    .bind(organizationId, email)
    .all<{ id: string }>();
  if (results.length === 0) throw new ApiError("not_found");
  // Two accounts with one address (two providers): not guessed between.
  if (results.length > 1) throw new ApiError("conflict");
  return results[0]!.id;
}

/** Nobody teaches or helps in a class they are a student in. */
export async function refuseStudentAsStaff(db: D1Database, userId: string, classId: string): Promise<void> {
  const studying = await db
    .prepare(`SELECT 1 AS found WHERE ${studentOfClass("?1", "?2")}`)
    .bind(userId, classId)
    .first();
  if (studying) throw new ApiError("conflict");
}

export const organizationOf = async (db: D1Database, table: "classes" | "students", id: string) =>
  (await db.prepare(`SELECT organization_id FROM ${table} WHERE id = ?1`).bind(id).first<string>("organization_id"))!;

/** True while someone other than `user` still leads class `classId` (both parameters, ?1 and ?2 by default). */
export const anotherLeads = (classId = "?1", user = "?2") => `EXISTS (SELECT 1 FROM class_staff o
  JOIN organization_members m ON m.organization_id = o.organization_id AND m.user_id = o.user_id
    AND m.removed_at IS NULL
  WHERE o.class_id = ${classId} AND o.user_id <> ${user} AND o.removed_at IS NULL
    AND o.role IN ('teacher', 'co-teacher'))`;

export const peopleRoutes: readonly Route[] = [
  {
    method: "GET",
    path: "/api/classes/:classId/staff",
    async handler(context) {
      await requireUser(context);
      const classId = context.params.classId!;
      await requireAccess(context, { action: "people.see", classId });
      const { results } = await context.env.DB.prepare(
        `SELECT u.id AS userId, u.name, u.email, cs.role FROM class_staff cs JOIN users u ON u.id = cs.user_id
         WHERE cs.class_id = ?1 AND cs.removed_at IS NULL ORDER BY cs.role DESC, u.name, u.id LIMIT ?2`,
      )
        .bind(classId, STAFF_MAX)
        .all<StaffBody>();
      return json({ staff: results });
    },
  },
  {
    method: "POST",
    path: "/api/classes/:classId/staff",
    async handler(context) {
      await requireUser(context);
      const { email, role } = parseStaff(context.body);
      const classId = context.params.classId!;
      // `reading`: that the class is a teacher's own is said before anything about a license.
      await requireAccess(context, { action: "class.change", classId }, { reading: true });
      const { env, now } = context;
      const organizationId = await organizationOf(env.DB, "classes", classId);
      await requireSchoolFeature(env.DB, organizationId);
      await requireLicense(env.DB, { organizationId }, now);
      const userId = await member(env.DB, organizationId, email);
      await refuseStudentAsStaff(env.DB, userId, classId);
      const others = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM class_staff WHERE class_id = ?1 AND user_id <> ?2 AND removed_at IS NULL",
      )
        .bind(classId, userId)
        .first<number>("n");
      if (others! >= STAFF_MAX) throw new ApiError("limit");
      await env.DB.prepare(
        `INSERT INTO class_staff (class_id, organization_id, user_id, role, added_at) VALUES (?1, ?3, ?2, ?4, ?5)
         ON CONFLICT (class_id, user_id) DO UPDATE SET role = excluded.role, removed_at = NULL`,
      )
        .bind(classId, userId, organizationId, role, now)
        .run();
      return json({ userId, role }, 201);
    },
  },
  {
    method: "DELETE",
    path: "/api/classes/:classId/staff/:userId",
    async handler(context) {
      await requireUser(context);
      const { classId, userId } = context.params as { classId: string; userId: string };
      await requireAccess(context, { action: "people.manage", classId });
      const { env, now } = context;
      const result = await env.DB.prepare(
        `UPDATE class_staff SET removed_at = ?3 WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL
         AND ${anotherLeads()}`,
      )
        .bind(classId, userId, now)
        .run();
      if (result.meta.changes === 0) {
        const there = await env.DB.prepare(
          "SELECT 1 AS found FROM class_staff WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL",
        )
          .bind(classId, userId)
          .first();
        throw new ApiError(there ? "last_teacher" : "not_found");
      }
      await disconnect(env, { role: "staff", id: userId }, [classId]);
      return json({ status: "ok" });
    },
  },
];
