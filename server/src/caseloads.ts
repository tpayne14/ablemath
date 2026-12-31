/** A case manager's caseload (docs/tiers-plan.md): the students they see in every class. */

/** SQL, of a row of `table` (caseloads or caseload_requests): its user belongs to the student's school or district. */
const belongs = (table: string) => `EXISTS (SELECT 1 FROM organization_members m
  JOIN organizations o ON o.id = ${table}.organization_id
  WHERE m.user_id = ${table}.user_id AND m.removed_at IS NULL AND m.organization_id IN (o.id, o.district_id))`;

/**
 * Deletes the caseload entries and requests of people who no longer belong to the student's school or district, after
 * someone was removed or a school left its district. `userId`: of that person only; null: of anyone.
 */
export function dropStrayCaseloads(db: D1Database, userId: string | null): D1PreparedStatement[] {
  return ["caseloads", "caseload_requests"].map((table) =>
    db.prepare(`DELETE FROM ${table} WHERE (?1 IS NULL OR user_id = ?1) AND NOT ${belongs(table)}`).bind(userId),
  );
}
