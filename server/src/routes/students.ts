/** A class's students (docs/phase3-plan.md, step B3). A display name is the only thing kept that identifies one. */
import { parseNames, parseStudentRename, parseStudentsToAdd, type StudentToAdd } from "../../../shared/classes";
import { nameKey, ROSTER_MAX } from "../../../shared/roster";
import { enrollableStudents, visibleRoster } from "../access/lists";
import { ApiError, json, type Route } from "../app";
import { retryCleanups } from "../boards";
import { deleteStudent } from "../deletion";
import { requireAccess, requireUser } from "../http";
import { newId } from "../ids";
import { classesOf, disconnect, disconnectStudents } from "../liveRooms";
import { logStudent, userWithEmail } from "../studentLinks";
import { findClass } from "./classes";

/** Staff of the class (not a case manager alone) also see each student's school email and whether they sign in. */
async function withSignIn<T extends { id: string }>(
  db: D1Database,
  userId: string,
  classId: string,
  students: T[],
): Promise<(T & { email?: string | null; signsIn?: "google" | null })[]> {
  const staff = await db
    .prepare("SELECT 1 AS found FROM class_staff WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL")
    .bind(classId, userId)
    .first();
  if (!staff) return students;
  const { results } = await db
    .prepare(
      `SELECT s.value AS id, u.email AS linked, e.email AS added FROM json_each(?1) s
       LEFT JOIN student_links l ON l.student_id = s.value LEFT JOIN users u ON u.id = l.user_id
       LEFT JOIN student_emails e ON e.student_id = s.value`,
    )
    .bind(JSON.stringify(students.map((s) => s.id)))
    .all<{ id: string; linked: string | null; added: string | null }>();
  const of = new Map(results.map((row) => [row.id, row]));
  return students.map((student) => {
    const row = of.get(student.id);
    return {
      ...student,
      email: row?.linked?.toLowerCase() ?? row?.added ?? null,
      signsIn: row?.linked ? ("google" as const) : null,
    };
  });
}

/**
 * What adding these students changes. An email that already belongs to a student in this organization (by its account,
 * or added before) is that student: one person is one record across a school's classes. Refused (409) when an email
 * belongs to another record than the one named, or the record already has another email or account.
 */
async function planAdding(db: D1Database, organizationId: string, classId: string, wanted: StudentToAdd[]) {
  const added: { id: string; name: string }[] = [];
  const reused: string[] = [];
  const links: { studentId: string; account: string }[] = [];
  const emails: { studentId: string; email: string }[] = [];
  const emailed: string[] = [];
  for (const entry of wanted) {
    const { email } = entry;
    if (email === undefined) {
      if ("name" in entry) added.push({ id: newId(), name: entry.name });
      continue;
    }
    const account = await userWithEmail(db, email);
    if (account) {
      const staff = await db
        .prepare("SELECT 1 AS found FROM class_staff WHERE class_id = ?1 AND user_id = ?2 AND removed_at IS NULL")
        .bind(classId, account)
        .first();
      if (staff) throw new ApiError("conflict");
    }
    const linked = account
      ? await db
          .prepare("SELECT student_id FROM student_links WHERE user_id = ?1 AND organization_id = ?2")
          .bind(account, organizationId)
          .first<string>("student_id")
      : null;
    const pending = await db
      .prepare("SELECT student_id FROM student_emails WHERE organization_id = ?1 AND email = ?2")
      .bind(organizationId, email)
      .first<string>("student_id");
    const known = linked ?? pending;
    let studentId: string;
    if ("name" in entry) {
      if (known) reused.push(known);
      else added.push({ id: newId(), name: entry.name });
      studentId = known ?? added.at(-1)!.id;
    } else {
      studentId = entry.studentId;
      if (known && known !== studentId) throw new ApiError("conflict");
      if (!known) {
        // Theirs already, by another address or account: unlink first.
        const taken = await db
          .prepare(
            `SELECT 1 AS found FROM student_links WHERE student_id = ?1
             UNION SELECT 1 FROM student_emails WHERE student_id = ?1`,
          )
          .bind(studentId)
          .first();
        if (taken) throw new ApiError("conflict");
      }
    }
    emailed.push(studentId);
    if (linked) continue;
    if (account) links.push({ studentId, account });
    else if (!pending) emails.push({ studentId, email });
  }
  return { added, reused: [...new Set(reused)], links, emails, emailed };
}

export const studentRoutes: readonly Route[] = [
  {
    method: "GET",
    path: "/api/classes/:classId/students",
    async handler(context) {
      const userId = await requireUser(context);
      const classId = context.params.classId!;
      await requireAccess(context, { action: "class.see", classId });
      const { env, now } = context;
      const roster = await visibleRoster(env.DB, userId, classId, now);
      return json({ students: await withSignIn(env.DB, userId, classId, roster) });
    },
  },
  {
    method: "POST",
    path: "/api/classes/:classId/students",
    async handler(context) {
      const userId = await requireUser(context);
      const wanted = parseStudentsToAdd(context.body);
      const classId = context.params.classId!;
      await requireAccess(context, { action: "class.change", classId });
      const { env, now } = context;
      const db = env.DB;
      const { organizationId } = await findClass(db, userId, classId);

      // Students already there are added to this class too only by someone who already teaches them.
      const existing = [...new Set(wanted.flatMap((w) => ("studentId" in w ? [w.studentId] : [])))];
      const found = existing.length ? await enrollableStudents(db, userId, organizationId, now, existing) : [];
      if (found.length !== existing.length) throw new ApiError("not_found");

      const plan = await planAdding(db, organizationId, classId, wanted);
      const added = plan.added.map((s) => ({ id: s.id, name: s.name, version: 1 }));
      const reused = plan.reused.filter((id) => !existing.includes(id));
      const ids = [...added.map((s) => s.id), ...existing, ...reused];
      // Never a student in a class they teach or help in.
      const taught = await db
        .prepare(
          `SELECT 1 AS found FROM student_links l JOIN class_staff s ON s.class_id = ?1 AND s.user_id = l.user_id
             AND s.removed_at IS NULL WHERE l.student_id IN (SELECT value FROM json_each(?2))`,
        )
        .bind(classId, JSON.stringify(ids))
        .first();
      if (taught) throw new ApiError("conflict");

      const after = await db
        .prepare(
          `SELECT COUNT(*) AS n FROM enrollments WHERE class_id = ?1 AND removed_at IS NULL
           AND student_id NOT IN (SELECT value FROM json_each(?2))`,
        )
        .bind(classId, JSON.stringify(ids))
        .first<number>("n");
      if (after! + ids.length > ROSTER_MAX) throw new ApiError("limit");

      // One transaction. The log lines come after the enrollments, which say which class.
      await db.batch([
        db
          .prepare(
            `INSERT INTO students (id, organization_id, display_name)
             SELECT json_extract(value, '$.id'), ?1, json_extract(value, '$.name') FROM json_each(?2)`,
          )
          .bind(organizationId, JSON.stringify(added)),
        db
          .prepare(
            `INSERT INTO enrollments (class_id, organization_id, student_id, added_at)
             SELECT ?1, ?2, value, ?3 FROM json_each(?4) WHERE true
             ON CONFLICT (class_id, student_id) DO UPDATE SET removed_at = NULL`,
          )
          .bind(classId, organizationId, now, JSON.stringify(ids)),
        ...plan.links.flatMap(({ studentId, account }) => [
          db
            .prepare(
              "INSERT INTO student_links (student_id, organization_id, user_id, linked_at) VALUES (?1, ?2, ?3, ?4)",
            )
            .bind(studentId, organizationId, account, now),
          db.prepare("DELETE FROM student_emails WHERE student_id = ?1").bind(studentId),
          logStudent(db, "student_link", studentId, userId, now, "class_id = ?4", classId),
        ]),
        ...plan.emails.flatMap(({ studentId, email }) => [
          db
            .prepare(
              `INSERT INTO student_emails (student_id, organization_id, email, added_by, added_at)
               VALUES (?1, ?2, ?3, ?4, ?5)`,
            )
            .bind(studentId, organizationId, email, userId, now),
          logStudent(db, "student_email", studentId, userId, now, "class_id = ?4", classId),
        ]),
      ]);

      const others = reused.length
        ? (
            await db
              .prepare(
                `SELECT id, display_name AS name, version FROM students
                 WHERE id IN (SELECT value FROM json_each(?1))`,
              )
              .bind(JSON.stringify(reused))
              .all<{ id: string; name: string; version: number }>()
          ).results
        : [];
      const all = [...added, ...found, ...others];
      // The address and whether they sign in, for those it was given for.
      const emailed = new Set(plan.emailed);
      const signIn = emailed.size ? await withSignIn(db, userId, classId, all) : [];
      return json({ students: all.map((s) => (emailed.has(s.id) ? signIn.find((x) => x.id === s.id)! : s)) }, 201);
    },
  },
  {
    // Before adding: which of these names might be students one already teaches. Nothing is joined by itself.
    method: "POST",
    path: "/api/classes/:classId/students/matches",
    async handler(context) {
      const userId = await requireUser(context);
      const names = parseNames(context.body);
      const classId = context.params.classId!;
      await requireAccess(context, { action: "class.change", classId });
      const { env, now } = context;
      const { organizationId } = await findClass(env.DB, userId, classId);
      const here = new Set((await visibleRoster(env.DB, userId, classId, now)).map((s) => s.id));
      const known = (await enrollableStudents(env.DB, userId, organizationId, now)).filter((s) => !here.has(s.id));
      const matches = [...new Set(names)].flatMap((name) => {
        const students = known.filter((s) => nameKey(s.name) === nameKey(name)).map(({ id }) => ({ id, name }));
        return students.length ? [{ name, students: students.slice(0, 10) }] : [];
      });
      return json({ matches });
    },
  },
  {
    method: "DELETE",
    path: "/api/classes/:classId/students/:studentId",
    async handler(context) {
      await requireUser(context);
      const { classId, studentId } = context.params as { classId: string; studentId: string };
      await requireAccess(context, { action: "class.change", classId });
      const { env, now } = context;
      // Not from their only class: nobody could reach them any more, and nothing would ever delete them.
      const result = await env.DB.prepare(
        `UPDATE enrollments SET removed_at = ?3 WHERE class_id = ?1 AND student_id = ?2 AND removed_at IS NULL
         AND EXISTS (SELECT 1 FROM enrollments o WHERE o.student_id = ?2 AND o.class_id <> ?1
           AND o.removed_at IS NULL)`,
      )
        .bind(classId, studentId, now)
        .run();
      if (result.meta.changes === 0) {
        const there = await env.DB.prepare(
          "SELECT 1 AS found FROM enrollments WHERE class_id = ?1 AND student_id = ?2 AND removed_at IS NULL",
        )
          .bind(classId, studentId)
          .first();
        throw new ApiError(there ? "last_class" : "not_found");
      }
      await disconnect(env, { role: "student", id: studentId }, [classId]);
      return json({ status: "ok" });
    },
  },
  {
    // Their record, work and cards stay; only the Google account and any added email go.
    method: "DELETE",
    path: "/api/students/:studentId/link",
    async handler(context) {
      const userId = await requireUser(context);
      const studentId = context.params.studentId!;
      // A teacher or co-teacher of one of their open classes, as for any change to the class.
      await requireAccess(context, { action: "profile.change", studentId });
      const { env, now } = context;
      const linked = `EXISTS (SELECT 1 FROM student_links WHERE student_id = ?1)
        OR EXISTS (SELECT 1 FROM student_emails WHERE student_id = ?1)`;
      await env.DB.batch([
        logStudent(env.DB, "student_unlink", studentId, userId, now, linked),
        env.DB.prepare("DELETE FROM student_links WHERE student_id = ?1").bind(studentId),
        env.DB.prepare("DELETE FROM student_emails WHERE student_id = ?1").bind(studentId),
      ]);
      await disconnectStudents(env, [studentId]);
      return json({ status: "ok" });
    },
  },
  {
    method: "PATCH",
    path: "/api/students/:studentId",
    async handler(context) {
      await requireUser(context);
      const { name, version } = parseStudentRename(context.body);
      const studentId = context.params.studentId!;
      await requireAccess(context, { action: "profile.change", studentId });
      const result = await context.env.DB.prepare(
        "UPDATE students SET display_name = ?3, version = version + 1 WHERE id = ?1 AND version = ?2",
      )
        .bind(studentId, version, name)
        .run();
      if (result.meta.changes === 0) throw new ApiError("conflict");
      return json({ id: studentId, name, version: version + 1 });
    },
  },
  {
    method: "DELETE",
    path: "/api/students/:studentId",
    async handler(context) {
      const userId = await requireUser(context);
      const studentId = context.params.studentId!;
      await requireAccess(context, { action: "student.delete", studentId });
      const who = { role: "student", id: studentId } as const;
      const classes = await classesOf(context.env.DB, who);
      await deleteStudent(context.env.DB, studentId, userId, context.now);
      await disconnect(context.env, who, classes);
      await retryCleanups(context.env, 40);
      return json({ status: "ok" });
    },
  },
];
