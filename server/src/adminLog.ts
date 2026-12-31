/**
 * What admins read of classes, students and teachers (docs/tiers-plan.md, "Admins see everything"). Only admins read
 * this log (routes/admin.ts); it is never part of the access log that teachers read. Ids only. Its lines go when the
 * matching lines of the access log would (deletion.ts, account.ts).
 */
import type { AccessRequest } from "./access";
import { newId } from "./ids";

/** Reading the same thing again within this long adds no line. */
const LOG_AGAIN_AFTER = 3_600_000;

export type AdminTarget = "class" | "student" | "teacher" | "organization";

/** One read of `targetId`, filed under the school or district it belongs to. */
export async function logAdminTarget(
  db: D1Database,
  adminId: string,
  entry: { organizationId: string; classId: string | null; kind: AdminTarget; targetId: string },
  now: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_access_log (id, organization_id, class_id, admin_id, target_kind, target_id, at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE NOT EXISTS (SELECT 1 FROM admin_access_log
         WHERE organization_id = ?2 AND admin_id = ?4 AND target_kind = ?5 AND target_id = ?6 AND class_id IS ?3
           AND at > ?8)`,
    )
    .bind(newId(), entry.organizationId, entry.classId, adminId, entry.kind, entry.targetId, now, now - LOG_AGAIN_AFTER)
    .run();
}

/**
 * A list of an organization's classes, students or teachers: a line for it, and for each school under it that the list
 * showed something of, so that school's admins see that their district's admin looked.
 */
export async function logListing(
  db: D1Database,
  adminId: string,
  organizationId: string,
  shown: readonly string[],
  now: number,
): Promise<void> {
  for (const id of new Set([organizationId, ...shown])) {
    const entry = { organizationId: id, classId: null, kind: "organization" as const, targetId: id };
    await logAdminTarget(db, adminId, entry, now);
  }
}

/** A read the access rules allowed only because they are an admin: of the student it names, or else of the class. */
export async function logAdminRead(db: D1Database, adminId: string, request: AccessRequest, now: number) {
  const classId = "classId" in request ? request.classId : null;
  const [kind, targetId, table] =
    "studentId" in request
      ? (["student", request.studentId, "students"] as const)
      : (["class", classId, "classes"] as const);
  if (targetId === null) return;
  const organizationId = await db
    .prepare(`SELECT organization_id FROM ${table} WHERE id = ?1`)
    .bind(targetId)
    .first<string>("organization_id");
  if (organizationId) await logAdminTarget(db, adminId, { organizationId, classId, kind, targetId }, now);
}
