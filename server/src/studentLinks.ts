/**
 * Students who sign in with their school Google account (docs/student-accounts-plan.md). A link ties a student record
 * to one account; an account is at most one student in each organization, and never a student in a class it teaches.
 * Acting as a student is decided in sessions.ts.
 */
import { checkName, NAME_MAX } from "../../shared/roster";

/** SQL: `user` is staff of a class the student `student` is in. */
export const staffOfStudent = (user: string, student: string) =>
  `EXISTS (SELECT 1 FROM enrollments se JOIN class_staff ss ON ss.class_id = se.class_id AND ss.removed_at IS NULL
     WHERE se.student_id = ${student} AND se.removed_at IS NULL AND ss.user_id = ${user})`;

/** SQL: the student record linked to `user` is in class `classId` now. */
export const studentOfClass = (user: string, classId: string) =>
  `EXISTS (SELECT 1 FROM student_links sl JOIN enrollments se ON se.student_id = sl.student_id
     WHERE sl.user_id = ${user} AND se.class_id = ${classId} AND se.removed_at IS NULL)`;

/** "First L." from an account's name. */
export function studentName(accountName: string): string {
  const words = accountName.trim().split(/\s+/);
  const first = [...(words[0] ?? "")].slice(0, NAME_MAX - 4).join("");
  const initial = words.length > 1 ? [...words.at(-1)!].find((c) => /[\p{L}\p{N}]/u.test(c)) : undefined;
  const checked = checkName(initial ? `${first} ${initial.toUpperCase()}.` : first);
  return "name" in checked ? checked.name : "Student";
}

/** The accounts of this address, the most lately used first (only verified addresses are stored). */
export async function userWithEmail(db: D1Database, email: string): Promise<string | null> {
  return db
    .prepare("SELECT id FROM users WHERE lower(email) = ?1 ORDER BY COALESCE(last_used_at, created_at) DESC, id")
    .bind(email)
    .first<string>("id");
}

/** The student records linked to an account. */
export async function linkedStudents(db: D1Database, userId: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT student_id FROM student_links WHERE user_id = ?1")
    .bind(userId)
    .all<{ student_id: string }>();
  return results.map((row) => row.student_id);
}

/**
 * A line in the log of each class the student is in now. `when` says whether it is written; its parameters are ?1
 * (the student), ?2 (the time), ?3 (the actor, null for AbleMath itself), then ?4 on.
 */
export function logStudent(
  db: D1Database,
  action: "student_link" | "student_unlink" | "student_email" | "case_add" | "case_remove",
  studentId: string,
  userId: string | null,
  now: number,
  when = "true",
  ...more: unknown[]
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO access_log (id, organization_id, class_id, actor_kind, actor_id, action, target_kind, target_id, at)
       SELECT hex(randomblob(11)), organization_id, class_id, CASE WHEN ?3 IS NULL THEN 'system' ELSE 'staff' END,
         ?3, '${action}', 'student', student_id, ?2
       FROM enrollments WHERE student_id = ?1 AND removed_at IS NULL AND (${when})`,
    )
    .bind(studentId, now, userId, ...more);
}

/**
 * For a sign-in: links the account to the student a teacher added its address to, if it can be (not already a student
 * in that organization, nor staff of one of the student's classes), and forgets the address. Each statement does
 * nothing otherwise.
 */
export function linkFromEmail(
  db: D1Database,
  studentId: string,
  userId: string,
  email: string,
  now: number,
): D1PreparedStatement[] {
  const linked = "EXISTS (SELECT 1 FROM student_links WHERE student_id = ?1 AND user_id = ?4 AND linked_at = ?2)";
  return [
    db
      .prepare(
        `INSERT INTO student_links (student_id, organization_id, user_id, linked_at)
         SELECT e.student_id, e.organization_id, ?2, ?3 FROM student_emails e
         WHERE e.student_id = ?1 AND e.email = ?4 AND EXISTS (SELECT 1 FROM users WHERE id = ?2)
           AND NOT EXISTS (SELECT 1 FROM student_links l WHERE l.student_id = e.student_id
             OR (l.user_id = ?2 AND l.organization_id = e.organization_id))
           AND NOT ${staffOfStudent("?2", "?1")}`,
      )
      .bind(studentId, userId, now, email),
    logStudent(db, "student_link", studentId, null, now, linked, userId),
    db
      .prepare(
        `DELETE FROM student_emails WHERE student_id = ?1
         AND EXISTS (SELECT 1 FROM student_links WHERE student_id = ?1 AND user_id = ?2)`,
      )
      .bind(studentId, userId),
  ];
}
