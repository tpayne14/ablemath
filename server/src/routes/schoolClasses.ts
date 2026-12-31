/**
 * An admin's view of a school's (or district's) classes, and putting a teacher on one, so a class whose teacher has left isn't
 * stranded (the owner's decision, 27 December 2026). Names of classes and staff only: nothing here reads a student,
 * their work, marks or goals. An admin who puts themself on a class gets what any teacher gets, and the log says so.
 * Every change is written to the access log, in the same batch.
 */
import { parseStaffAssignment, type SchoolClassBody, type StaffBody } from "../../../shared/classes";
import { todayFor } from "../access/dates";
import { logListing } from "../adminLog";
import { within } from "../organizations";
import { logStaff } from "../accessLog";
import { ApiError, json, type Route } from "../app";
import { requireAccess, requireUser } from "../http";
import { disconnect } from "../liveRooms";
import { anotherLeads, organizationOf, refuseStudentAsStaff, STAFF_MAX } from "./people";

const LIST_MAX = 500;

export const schoolClassRoutes: readonly Route[] = [
  {
    // A school's classes; for a district, those of each of its schools.
    method: "GET",
    path: "/api/organizations/:organizationId/classes",
    async handler(context) {
      const adminId = await requireUser(context);
      const organizationId = context.params.organizationId!;
      await requireAccess(context, { action: "classes.organization", organizationId });
      const today = todayFor(context.now);
      const db = context.env.DB;
      // A class past its deletion date is treated as already gone, as everywhere.
      const listed = `SELECT id, organization_id, name, status, ends_on FROM classes
        WHERE organization_id IN ${within("?1")} AND delete_on >= ?2 ORDER BY status, name, id LIMIT ${LIST_MAX}`;
      const [classes, staff] = await db.batch<Record<string, string | null>>([
        db.prepare(listed).bind(organizationId, today),
        db
          .prepare(
            `SELECT cs.class_id, u.id AS userId, u.name, u.email, cs.role FROM class_staff cs
             JOIN users u ON u.id = cs.user_id
             WHERE cs.removed_at IS NULL AND cs.class_id IN (SELECT id FROM (${listed}))
             ORDER BY cs.role DESC, u.name, u.id`,
          )
          .bind(organizationId, today),
      ]);
      const of = new Map<string, StaffBody[]>();
      for (const { class_id, ...person } of staff!.results) {
        const list = of.get(class_id!) ?? [];
        list.push(person as unknown as StaffBody);
        of.set(class_id!, list);
      }
      const read = classes!.results.map((c) => c.organization_id!);
      await logListing(db, adminId, organizationId, read, context.now);
      return json({
        classes: classes!.results.map((c): SchoolClassBody => ({
          id: c.id!,
          organizationId: c.organization_id!,
          name: c.name!,
          ended: c.status === "ended" || (c.ends_on !== null && c.ends_on! < today),
          staff: of.get(c.id!) ?? [],
        })),
      });
    },
  },
  {
    // Works without a live license (the owner's decision), so the school can give a stranded class a teacher who can
    // download its records. The class stays read-only otherwise.
    method: "POST",
    path: "/api/classes/:classId/school-staff",
    worksUnlicensed: true,
    async handler(context) {
      const userId = await requireUser(context);
      const wanted = parseStaffAssignment(context.body);
      const classId = context.params.classId!;
      await requireAccess(context, { action: "staff.assign", classId });
      const { env, now } = context;
      const db = env.DB;
      const organizationId = await organizationOf(db, "classes", classId);
      const isMember = `EXISTS (SELECT 1 FROM organization_members WHERE organization_id = ?1 AND user_id = ?2
        AND removed_at IS NULL)`;
      const member = await db
        .prepare(`SELECT 1 AS found WHERE ${isMember}`)
        .bind(organizationId, wanted.userId)
        .first();
      if (!member) throw new ApiError("not_found");
      await refuseStudentAsStaff(db, wanted.userId, classId);
      const others = await db
        .prepare("SELECT COUNT(*) AS n FROM class_staff WHERE class_id = ?1 AND user_id <> ?2 AND removed_at IS NULL")
        .bind(classId, wanted.userId)
        .first<number>("n");
      if (others! >= STAFF_MAX) throw new ApiError("limit");
      // Nothing is changed, or written down, when they have that role already, or left the school a moment ago.
      await db.batch([
        logStaff(
          db,
          "staff_assign",
          { organizationId, classId, userId, targetId: wanted.userId },
          now,
          `EXISTS (SELECT 1 FROM organization_members WHERE organization_id = ?3 AND user_id = ?4
             AND removed_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM class_staff WHERE class_id = ?2 AND user_id = ?4 AND role = ?8
             AND removed_at IS NULL)`,
          wanted.role,
        ),
        db
          .prepare(
            `INSERT INTO class_staff (class_id, organization_id, user_id, role, added_at)
             SELECT ?3, ?1, ?2, ?4, ?5 WHERE ${isMember}
             ON CONFLICT (class_id, user_id) DO UPDATE SET role = excluded.role, removed_at = NULL`,
          )
          .bind(organizationId, wanted.userId, classId, wanted.role, now),
      ]);
      return json(wanted, 201);
    },
  },
  {
    method: "DELETE",
    path: "/api/classes/:classId/school-staff/:userId",
    async handler(context) {
      const adminId = await requireUser(context);
      const { classId, userId } = context.params as { classId: string; userId: string };
      await requireAccess(context, { action: "staff.assign", classId });
      const { env, now } = context;
      const db = env.DB;
      const organizationId = await organizationOf(db, "classes", classId);
      // A class keeps a teacher or co-teacher, whoever asks.
      const [, removed] = await db.batch([
        logStaff(
          db,
          "staff_remove",
          { organizationId, classId, userId: adminId, targetId: userId },
          now,
          `EXISTS (SELECT 1 FROM class_staff WHERE class_id = ?2 AND user_id = ?4 AND removed_at IS NULL
             AND ${anotherLeads("?2", "?4")})`,
        ),
        db
          .prepare(
            `UPDATE class_staff SET removed_at = ?3 WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL
             AND ${anotherLeads()}`,
          )
          .bind(classId, userId, now),
      ]);
      if (removed!.meta.changes === 0) {
        const there = await db
          .prepare("SELECT 1 AS found FROM class_staff WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL")
          .bind(classId, userId)
          .first();
        throw new ApiError(there ? "last_teacher" : "not_found");
      }
      await disconnect(env, { role: "staff", id: userId }, [classId]);
      return json({ status: "ok" });
    },
  },
];
