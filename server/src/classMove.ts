/**
 * Moving a class out of a teacher's own space into a school they belong to (docs/tiers-plan.md): the class, its
 * assignments as given, its students with their work, marks, supports and goals.
 *
 * A student is one record in an organization. Each of the class's students becomes, in the school, the record with
 * the same Google account or school email, or the one made for them by an earlier move; failing that their own record
 * moves. One who is also in another class that stays behind gets a copy there instead (name, supports, account or
 * email), and their goals follow with their last class.
 */
import { logStatement } from "./accessLog";
import { newId } from "./ids";

interface Student {
  id: string;
  name: string;
  /** In, or with work of, another class of the space the class is leaving. */
  stays: number;
}

/** The school's record for a student of the space being left, or null. */
async function match(db: D1Database, studentId: string, school: string): Promise<string | null> {
  return db
    .prepare(
      `SELECT id FROM (
         SELECT moved_to AS id, 1 AS n FROM student_moves WHERE student_id = ?1 AND organization_id = ?2
         UNION ALL SELECT t.student_id, 2 FROM student_links s JOIN student_links t ON t.user_id = s.user_id
           WHERE s.student_id = ?1 AND t.organization_id = ?2
         UNION ALL SELECT t.student_id, 3 FROM student_emails s JOIN student_emails t ON t.email = s.email
           WHERE s.student_id = ?1 AND t.organization_id = ?2
         UNION ALL SELECT t.student_id, 3 FROM student_emails s JOIN users u ON lower(u.email) = s.email
           JOIN student_links t ON t.user_id = u.id WHERE s.student_id = ?1 AND t.organization_id = ?2
         UNION ALL SELECT t.student_id, 3 FROM student_links s JOIN users u ON u.id = s.user_id
           JOIN student_emails t ON t.email = lower(u.email) WHERE s.student_id = ?1 AND t.organization_id = ?2
       ) ORDER BY n, id LIMIT 1`,
    )
    .bind(studentId, school)
    .first<string>("id");
}

export async function moveClass(
  db: D1Database,
  classId: string,
  from: string,
  school: string,
  userId: string,
  now: number,
): Promise<void> {
  const { results: students } = await db
    .prepare(
      `SELECT s.id, s.display_name AS name,
         EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.class_id <> ?1)
           OR EXISTS (SELECT 1 FROM works w JOIN givens g ON g.id = w.given_id
             WHERE w.student_id = s.id AND g.class_id <> ?1) AS stays
       FROM students s WHERE s.organization_id = ?2 AND s.id IN (
         SELECT student_id FROM enrollments WHERE class_id = ?1
         UNION SELECT w.student_id FROM works w JOIN givens g ON g.id = w.given_id WHERE g.class_id = ?1
         UNION SELECT student_id FROM join_requests WHERE class_id = ?1 AND student_id IS NOT NULL
         UNION SELECT admitted_student_id FROM join_requests WHERE class_id = ?1 AND admitted_student_id IS NOT NULL)
       ORDER BY s.id`,
    )
    .bind(classId, from)
    .all<Student>();

  const sql = (text: string, ...values: unknown[]) => db.prepare(text).bind(...values);
  const statements: D1PreparedStatement[] = [
    // Checked at the end of the transaction: the rows of a class name their organization, and change one by one.
    db.prepare("PRAGMA defer_foreign_keys = true"),
    sql("UPDATE classes SET organization_id = ?2, version = version + 1 WHERE id = ?1", classId, school),
    // Co-teachers who don't belong to the school stay behind.
    sql(
      `DELETE FROM class_staff WHERE class_id = ?1 AND user_id NOT IN
         (SELECT user_id FROM organization_members WHERE organization_id = ?2 AND removed_at IS NULL)`,
      classId,
      school,
    ),
    sql("UPDATE class_staff SET organization_id = ?2 WHERE class_id = ?1", classId, school),
    sql("UPDATE givens SET organization_id = ?2 WHERE class_id = ?1", classId, school),
    sql("UPDATE join_requests SET organization_id = ?2 WHERE class_id = ?1", classId, school),
    sql("UPDATE access_log SET organization_id = ?2 WHERE class_id = ?1", classId, school),
    sql("DELETE FROM live_shown WHERE class_id = ?1", classId),
  ];
  const enrolled =
    "UPDATE enrollments SET organization_id = ?3, student_id = ?4 WHERE class_id = ?1 AND student_id = ?2";
  const worked = `UPDATE works SET organization_id = ?3, student_id = ?4
    WHERE student_id = ?2 AND given_id IN (SELECT id FROM givens WHERE class_id = ?1)`;

  const taken = new Set<string>();
  for (const student of students) {
    const found = await match(db, student.id, school);
    // Two students of one class are never made one.
    const known = found !== null && !taken.has(found) ? found : null;
    const target = known ?? (student.stays ? newId() : student.id);
    taken.add(target);
    const id = student.id;

    if (!known && student.stays) {
      statements.push(
        sql(
          "INSERT INTO students (id, organization_id, display_name) VALUES (?1, ?2, ?3)",
          target,
          school,
          student.name,
        ),
        sql(
          `INSERT INTO student_profiles (student_id, extra_time, hints, calculator, fewer_questions, version)
           SELECT ?2, extra_time, hints, calculator, fewer_questions, 1 FROM student_profiles WHERE student_id = ?1`,
          id,
          target,
        ),
        sql(
          `INSERT OR IGNORE INTO student_links (student_id, organization_id, user_id, linked_at)
           SELECT ?2, ?3, user_id, ?4 FROM student_links WHERE student_id = ?1`,
          id,
          target,
          school,
          now,
        ),
        sql(
          `INSERT OR IGNORE INTO student_emails (student_id, organization_id, email, added_by, added_at)
           SELECT ?2, ?3, email, added_by, ?4 FROM student_emails WHERE student_id = ?1`,
          id,
          target,
          school,
          now,
        ),
        sql(
          "INSERT INTO student_moves (student_id, organization_id, moved_to) VALUES (?1, ?2, ?3)",
          id,
          school,
          target,
        ),
      );
    }
    if (target === id) {
      // Their own record moves, with all that names its organization.
      for (const table of ["students", "goals", "student_links", "student_emails", "caseloads", "caseload_requests"]) {
        const key = table === "students" ? "id" : "student_id";
        statements.push(sql(`UPDATE ${table} SET organization_id = ?2 WHERE ${key} = ?1`, id, school));
      }
    }
    statements.push(sql(enrolled, classId, id, school, target), sql(worked, classId, id, school, target));
    if (target === id) continue;
    statements.push(
      sql("UPDATE join_requests SET student_id = ?3 WHERE class_id = ?1 AND student_id = ?2", classId, id, target),
      sql(
        "UPDATE join_requests SET admitted_student_id = ?3 WHERE class_id = ?1 AND admitted_student_id = ?2",
        classId,
        id,
        target,
      ),
      sql(
        "UPDATE access_log SET target_id = ?3 WHERE class_id = ?1 AND target_kind = 'student' AND target_id = ?2",
        classId,
        id,
        target,
      ),
    );
    if (student.stays) continue;
    // Nothing of theirs stays behind: the rest goes over, where the school's record doesn't have its own.
    statements.push(
      sql("UPDATE goals SET student_id = ?2, organization_id = ?3 WHERE student_id = ?1", id, target, school),
      sql("UPDATE OR IGNORE student_profiles SET student_id = ?2 WHERE student_id = ?1", id, target),
      sql(
        `UPDATE OR IGNORE student_links SET student_id = ?2, organization_id = ?3 WHERE student_id = ?1
         AND NOT EXISTS (SELECT 1 FROM student_links WHERE student_id = ?2)`,
        id,
        target,
        school,
      ),
      sql(
        `UPDATE OR IGNORE student_emails SET student_id = ?2, organization_id = ?3 WHERE student_id = ?1
         AND NOT EXISTS (SELECT 1 FROM student_emails WHERE student_id = ?2)
         AND NOT EXISTS (SELECT 1 FROM student_links WHERE student_id = ?2)`,
        id,
        target,
        school,
      ),
      sql("DELETE FROM students WHERE id = ?1", id),
    );
  }
  // In both spaces' logs; in the class's own log once.
  const line = { userId, action: "class_move", targetKind: "class", targetId: classId } as const;
  statements.push(
    logStatement(db, { ...line, organizationId: from, classId: null }, now),
    logStatement(db, { ...line, organizationId: school, classId }, now),
  );
  await db.batch(statements);
}
