/**
 * The access log (docs/phase3-plan.md, section 3): who opened a student's work or goals, exported or deleted, changed a
 * license or deleted their account (account.ts), and when. Ids only, never names. Read by routes/accessLog.ts, which finds the names of people of the organization.
 */
import { newId } from "./ids";

export interface LogEntry {
  organizationId: string;
  classId: string | null;
  /** Null: AbleMath itself (the yearly deletion). */
  userId: string | null;
  action: "open_work" | "open_goals" | "export" | "export_goals" | "delete" | "class_move";
  targetKind: "class" | "student" | "board" | "goal";
  /** Null only for a deletion. */
  targetId: string | null;
}

/**
 * A school admin putting someone on a class's staff, or taking them off (routes/schoolClasses.ts). `when` says whether
 * the change will happen; its parameters are ?2 (the class) and ?4 (the person), then ?8 on. Put it first in one batch
 * with the change, so it is written exactly when the change is made.
 */
export function logStaff(
  db: D1Database,
  action: "staff_assign" | "staff_remove",
  entry: { organizationId: string; classId: string; userId: string; targetId: string },
  now: number,
  when: string,
  ...more: unknown[]
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO access_log (id, organization_id, class_id, actor_kind, actor_id, action, target_kind, target_id, at)
       SELECT ?1, ?3, ?2, 'staff', ?5, ?6, 'staff', ?4, ?7 WHERE ${when}`,
    )
    .bind(newId(), entry.classId, entry.organizationId, entry.targetId, entry.userId, action, now, ...more);
}

export function logStatement(db: D1Database, entry: LogEntry, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO access_log (id, organization_id, class_id, actor_kind, actor_id, action, target_kind, target_id, at)
       VALUES (?1, ?2, ?3, CASE WHEN ?4 IS NULL THEN 'system' ELSE 'staff' END, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(
      newId(),
      entry.organizationId,
      entry.classId,
      entry.userId,
      entry.action,
      entry.targetKind,
      entry.targetId,
      now,
    );
}

/**
 * A license switched on, changed or ended, by the app's owner or by a payment. Put it in one batch with the change: after the insert of
 * a new license, and before a change or an end. One that was already ended gets no line.
 */
export function logLicense(
  db: D1Database,
  action: "license_on" | "license_change" | "license_end",
  licenseId: string,
  /** Null: AbleMath itself (a payment's webhook). */
  userId: string | null,
  now: number,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO access_log (id, organization_id, class_id, actor_kind, actor_id, action, target_kind, target_id, at)
       SELECT ?1, organization_id, NULL, CASE WHEN ?2 IS NULL THEN 'system' ELSE 'staff' END, ?2, ?3, 'license', id, ?4
       FROM licenses WHERE id = ?5 AND ended_at IS NULL`,
    )
    .bind(newId(), userId, action, now, licenseId);
}

/** For the steps that show a student's work to a teacher or co-teacher (B5 on): call it when the work is opened. */
export async function logOpenWork(
  db: D1Database,
  entry: Pick<LogEntry, "organizationId" | "classId" | "userId" | "targetKind" | "targetId">,
  now: number,
): Promise<void> {
  await logStatement(db, { ...entry, action: "open_work" }, now).run();
}
