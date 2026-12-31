/**
 * Deleting one's own account (server/README.md, "Deleting an account"). Refused while it would leave a class without a
 * teacher, or an organization others are in without an admin. A space of one's own goes with the account only once its
 * classes are deleted and nobody else is in it or has anything in it: nothing of anyone else's is ever deleted. What
 * is left of the person elsewhere is a random id that no longer names anyone (who gave or
 * marked what); in the access log their lines read "a deleted account". The daily run does the same to an account
 * nobody has used for 2 years (retention.ts).
 */
import { todayFor } from "./access/dates";
import { ApiError } from "./app";

/** What stands for the actor in the access log once their account is gone. */
export const DELETED_ACTOR = "deleted";

/** SQL, ?1 the user, ?2 today: a class not yet deleted that they lead and nobody else does. */
const ONLY_LEAD = `EXISTS (SELECT 1 FROM class_staff s JOIN classes c ON c.id = s.class_id
  WHERE s.user_id = ?1 AND s.removed_at IS NULL AND s.role IN ('teacher', 'co-teacher') AND c.delete_on >= ?2
    AND NOT EXISTS (SELECT 1 FROM class_staff o JOIN organization_members m
      ON m.organization_id = o.organization_id AND m.user_id = o.user_id AND m.removed_at IS NULL
      WHERE o.class_id = s.class_id AND o.user_id <> ?1 AND o.removed_at IS NULL
        AND o.role IN ('teacher', 'co-teacher')))`;

/** SQL: the organizations where `user` is the only admin. */
const onlyAdminOf = (user: string) => `SELECT m.organization_id FROM organization_members m WHERE m.user_id = ${user}
  AND m.removed_at IS NULL AND m.is_admin = 1 AND NOT EXISTS (SELECT 1 FROM organization_members a
    WHERE a.organization_id = m.organization_id AND a.user_id <> ${user} AND a.is_admin = 1 AND a.removed_at IS NULL)`;

/** SQL: someone else belongs to the organization `o`. */
const othersIn = (user: string) => `EXISTS (SELECT 1 FROM organization_members p
  WHERE p.organization_id = o.id AND p.user_id <> ${user} AND p.removed_at IS NULL)`;

/** SQL: a school or district `user` alone runs, or a space of their own that still has a class or another member. */
export const onlyAdmin = (user: string, today: string) => `EXISTS (SELECT 1 FROM organizations o
  WHERE o.id IN (${onlyAdminOf(user)}) AND (o.kind IN ('school', 'district')
  OR ${othersIn(user)}
  OR EXISTS (SELECT 1 FROM classes c WHERE c.organization_id = o.id AND c.delete_on >= ${today})))`;

/**
 * SQL: `user` is the teacher or co-teacher of a class that hasn't been deleted yet. An account that is simply unused
 * waits for that (retention.ts).
 */
export const teaches = (user: string) => `EXISTS (SELECT 1 FROM class_staff s JOIN classes c ON c.id = s.class_id
  WHERE s.user_id = ${user} AND s.removed_at IS NULL AND s.role IN ('teacher', 'co-teacher'))`;

/** SQL: the spaces of their own that they alone run. */
const RUN_ALONE = `SELECT id FROM organizations WHERE kind = 'individual' AND id IN (${onlyAdminOf("?1")})`;

/**
 * SQL: those that go with them. One where someone else's board (or assignment) is left, say of a member since removed,
 * stays, without them.
 */
const OWN_SPACES = `SELECT o.id FROM organizations o WHERE o.id IN (${RUN_ALONE}) AND NOT ${othersIn("?1")}
  AND NOT EXISTS (SELECT 1 FROM boards b WHERE b.organization_id = o.id AND b.owner_id <> ?1)`;

/** Every statement of the deletion does nothing unless it is allowed, so it is all in one transaction. */
const ALLOWED = `NOT ${ONLY_LEAD} AND NOT ${onlyAdmin("?1", "?2")}`;

/**
 * `unusedSince` and `studentOnly`: set by the daily run alone (retention.ts). The first deletes only an account not
 * used since then and teaching no class; the second only one for which that SQL (?1 the user, ?2 today) holds. Its
 * log lines say AbleMath did it.
 */
export async function deleteAccount(
  db: D1Database,
  userId: string,
  now: number,
  { unusedSince, studentOnly }: { unusedSince?: number; studentOnly?: string } = {},
): Promise<void> {
  // A number of our own, so it can be part of the statement.
  const byRun = unusedSince !== undefined || studentOnly !== undefined;
  const allowed =
    studentOnly !== undefined
      ? `${ALLOWED} AND ${studentOnly}`
      : unusedSince === undefined
        ? ALLOWED
        : `${ALLOWED} AND NOT ${teaches("?1")} AND EXISTS (SELECT 1 FROM users u WHERE u.id = ?1
          AND COALESCE(u.last_used_at, u.created_at) <= ${Math.trunc(unusedSince)})`;
  const actor = byRun ? "'system', NULL" : `'staff', '${DELETED_ACTOR}'`;
  const bound = (sql: string) => db.prepare(sql).bind(userId, todayFor(now));
  const boards = `owner_id = ?1 AND ${allowed}`;
  await db.batch([
    // A line for each organization they have belonged to, naming nobody. ?3 is the time.
    db
      .prepare(
        `INSERT INTO access_log (id, organization_id, class_id, actor_kind, actor_id, action, target_kind, target_id, at)
         SELECT hex(randomblob(11)), organization_id, NULL, ${actor}, 'account_delete', 'account',
           NULL, ?3
         FROM organization_members WHERE user_id = ?1 AND ${allowed}`,
      )
      .bind(userId, todayFor(now), now),
    // What their boards, and a space's classes, have outside the database (boards.ts clears it after).
    bound(`INSERT OR IGNORE INTO board_cleanups (board_id, deleted_at) SELECT id, 0 FROM boards WHERE ${boards}`),
    bound(`INSERT OR IGNORE INTO board_cleanups (board_id, deleted_at)
      SELECT 'class:' || id, 0 FROM classes WHERE organization_id IN (${OWN_SPACES}) AND ${allowed}`),
    // Their assignments and share links go with the boards; what was given stays with its classes.
    bound(`DELETE FROM boards WHERE ${boards}`),
    bound(`DELETE FROM invitations WHERE (accepted_by = ?1 OR (accepted_at IS NULL
      AND email = (SELECT lower(email) FROM users WHERE id = ?1))
      OR (accepted_at IS NULL AND organization_id IN (${RUN_ALONE}))) AND ${allowed}`),
    bound(`UPDATE access_log SET actor_id = '${DELETED_ACTOR}' WHERE actor_id = ?1 AND ${allowed}`),
    bound(`UPDATE access_log SET target_id = '${DELETED_ACTOR}'
      WHERE target_kind = 'staff' AND target_id = ?1 AND ${allowed}`),
    // In the admins' log too, they are "a deleted account".
    bound(`UPDATE admin_access_log SET admin_id = '${DELETED_ACTOR}' WHERE admin_id = ?1 AND ${allowed}`),
    bound(`UPDATE admin_access_log SET target_id = '${DELETED_ACTOR}'
      WHERE target_kind = 'teacher' AND target_id = ?1 AND ${allowed}`),
    bound(`DELETE FROM organizations WHERE id IN (${OWN_SPACES}) AND ${allowed}`),
    // Sessions, memberships, class roles, caseloads, folders, the trial's record and approvals go with the user.
    bound(`DELETE FROM users WHERE id = ?1 AND ${allowed}`),
  ]);
  if (byRun) return;
  const left = await bound(`SELECT ${ONLY_LEAD} AS leads FROM users WHERE id = ?1`).first<{ leads: number }>();
  if (left) throw new ApiError(left.leads ? "last_teacher" : "last_admin");
}
