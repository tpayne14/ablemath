/**
 * Keeping staff data (the owner's decision, 27 December 2026; server/README.md, "Keeping and deleting"). What nothing
 * else removes goes in the daily run: an account nobody has used for 2 years, a removed member's own boards and
 * assignments in a school 30 days after the removal, a space a year after its license ended and its last class was
 * deleted, and a student's account once they are in no open class. Each account, member and space is one transaction that checks again that it may go, so a run that stops part
 * way leaves the rest whole for the next day, and running again changes nothing. A run takes only so many of each.
 */
import type { LeavingSpace } from "../../shared/license";
import { todayFor } from "./access/dates";
import { deleteAccount, onlyAdmin, teaches } from "./account";
import { licenseOf } from "./organizations";
import { hasOpenClass } from "./studentAccess";

const DAY = 24 * 60 * 60 * 1000;

/** 2 years (731 days), and the day by which the note of an account's last use may be behind (sessions.ts). */
export const UNUSED_AFTER = 732 * DAY;
/** A sign-in this close to the day says so. */
export const UNUSED_WARNING = 30 * DAY;
/** How long a removed member can still read their own boards in a school's space, before they are deleted. */
export const LEAVING_LASTS = 30 * DAY;

/** How many of each one daily run takes at most. */
const PER_RUN = 500;
const BOARDS_LISTED = 500;

const failed = (what: string, error: unknown) =>
  console.log({ [what]: "failed", error: error instanceof Error ? error.constructor.name : typeof error });

/** Each of these, going on past one that fails: it is tried again tomorrow. */
async function each<T>(rows: readonly T[], what: string, remove: (row: T) => Promise<unknown>): Promise<number> {
  let done = 0;
  for (const row of rows) {
    try {
      await remove(row);
      done++;
    } catch (error) {
      failed(what, error);
    }
  }
  return done;
}

/**
 * The day a sign-in at `now` should say the account would have been deleted on, or null: it was last used long enough
 * ago to be in the last 30 days (or past them), and nothing keeps it (a class they teach, a school only they run).
 */
export async function unusedWarning(db: D1Database, userId: string, now: number): Promise<string | null> {
  const used = await db
    .prepare(
      `SELECT COALESCE(u.last_used_at, u.created_at) AS used FROM users u
       WHERE u.id = ?1 AND COALESCE(u.last_used_at, u.created_at) <= ?3 AND NOT ${teaches("u.id")}
         AND NOT ${onlyAdmin("u.id", "?2")}`,
    )
    .bind(userId, todayFor(now), now - (UNUSED_AFTER - UNUSED_WARNING))
    .first<number>("used");
  return used === null ? null : todayFor(used + UNUSED_AFTER);
}

/** Deletes accounts nobody has used for 2 years, as deleting one's own does. Returns how many went. */
export async function deleteUnusedAccounts(db: D1Database, now: number, limit = PER_RUN): Promise<number> {
  const since = now - UNUSED_AFTER;
  // Those that must wait are left out here, so they don't take up the run.
  const { results } = await db
    .prepare(
      `SELECT u.id FROM users u WHERE COALESCE(u.last_used_at, u.created_at) <= ?2 AND NOT ${teaches("u.id")}
         AND NOT ${onlyAdmin("u.id", "?1")} ORDER BY COALESCE(u.last_used_at, u.created_at), u.id LIMIT ?3`,
    )
    .bind(todayFor(now), since, limit)
    .all<{ id: string }>();
  return each(results, "unusedAccount", ({ id }) => deleteAccount(db, id, now, { unusedSince: since }));
}

/**
 * SQL: account `user` was made for a student (student_accounts), and nothing keeps it: no membership now or in the last
 * 30 days, no linked student in an open class, no invitation waiting, and no sign-in used in the last day.
 */
function onlyStudentAndDone(user: string, now: number): string {
  const today = `'${todayFor(now)}'`;
  const [since, left] = [Math.trunc(now - DAY), Math.trunc(now - LEAVING_LASTS)];
  return `EXISTS (SELECT 1 FROM student_accounts sa WHERE sa.user_id = ${user})
    AND NOT EXISTS (SELECT 1 FROM organization_members m WHERE m.user_id = ${user}
      AND (m.removed_at IS NULL OR m.removed_at > ${left}))
    AND NOT EXISTS (SELECT 1 FROM student_links sl WHERE sl.user_id = ${user}
      AND ${hasOpenClass("sl.student_id", today)})
    AND NOT EXISTS (SELECT 1 FROM invitations i JOIN users iu ON iu.id = ${user} WHERE i.email = lower(iu.email)
      AND i.accepted_at IS NULL AND i.withdrawn_at IS NULL AND i.expires_at > ${Math.trunc(now)})
    AND NOT EXISTS (SELECT 1 FROM sessions se WHERE se.user_id = ${user}
      AND COALESCE(se.used_at, se.created_at) > ${since})`;
}

/**
 * Deletes accounts that are only a student's once they are in no open class. The student records stay with their
 * classes. Returns how many went.
 */
export async function deleteStudentAccounts(db: D1Database, now: number, limit = PER_RUN): Promise<number> {
  const { results } = await db
    .prepare(`SELECT u.id FROM users u WHERE ${onlyStudentAndDone("u.id", now)} ORDER BY u.created_at, u.id LIMIT ?1`)
    .bind(limit)
    .all<{ id: string }>();
  return each(results, "studentAccount", ({ id }) =>
    deleteAccount(db, id, now, { studentOnly: onlyStudentAndDone("?1", now) }),
  );
}

/** SQL, ?1 the organization, ?2 the user, ?3 the latest time of removal: removed from a school that long ago. */
const LONG_GONE = `EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id = m.organization_id
  WHERE m.organization_id = ?1 AND m.user_id = ?2 AND o.kind IN ('school', 'district') AND m.removed_at <= ?3)`;

/** Deletes the own boards and assignments of members removed from a school 30 days ago. Returns for how many. */
export async function deleteLeftBoards(db: D1Database, now: number, limit = PER_RUN): Promise<number> {
  const before = now - LEAVING_LASTS;
  const { results } = await db
    .prepare(
      `SELECT m.organization_id, m.user_id FROM organization_members m
       JOIN organizations o ON o.id = m.organization_id
       WHERE o.kind IN ('school', 'district') AND m.removed_at <= ?1 AND (EXISTS
           (SELECT 1 FROM boards b WHERE b.organization_id = m.organization_id AND b.owner_id = m.user_id)
         OR EXISTS (SELECT 1 FROM board_folders f WHERE f.organization_id = m.organization_id
           AND f.owner_id = m.user_id))
       ORDER BY m.removed_at, m.user_id LIMIT ?2`,
    )
    .bind(before, limit)
    .all<{ organization_id: string; user_id: string }>();
  return each(results, "leftBoards", ({ organization_id, user_id }) => {
    const bound = (sql: string) => db.prepare(sql).bind(organization_id, user_id, before);
    const theirs = `organization_id = ?1 AND owner_id = ?2 AND ${LONG_GONE}`;
    return db.batch([
      bound(`INSERT OR IGNORE INTO board_cleanups (board_id, deleted_at) SELECT id, 0 FROM boards WHERE ${theirs}`),
      // Their assignments and share links go with the boards; what was given stays with its classes.
      bound(`DELETE FROM boards WHERE ${theirs}`),
      bound(`DELETE FROM board_folders WHERE ${theirs}`),
    ]);
  });
}

/** SQL: the last day license `l` ran: its end, or the day it was ended early (dates.ts, todayFor). */
const LAST_DAY = `(CASE WHEN l.ended_at IS NULL THEN l.ends_on
  ELSE min(l.ends_on, date(l.ended_at / 1000 - 36000, 'unixepoch')) END)`;

/**
 * SQL, ?1 the day a year ago, ?2 the time a year ago: organization `o` once had a license, none has run since then or
 * is still to come, it has no class, and none was deleted since then. A district's licenses count for its schools, and
 * a district with schools stays.
 */
const OVER = `EXISTS (SELECT 1 FROM licenses l WHERE ${licenseOf("o.id")} AND ${LAST_DAY} >= l.starts_on)
  AND NOT EXISTS (SELECT 1 FROM licenses l WHERE ${licenseOf("o.id")} AND ${LAST_DAY} >= l.starts_on
    AND ${LAST_DAY} >= ?1)
  AND NOT EXISTS (SELECT 1 FROM organizations s WHERE s.district_id = o.id)
  AND NOT EXISTS (SELECT 1 FROM classes c WHERE c.organization_id = o.id)
  AND NOT EXISTS (SELECT 1 FROM access_log a WHERE a.organization_id = o.id AND a.action = 'delete'
    AND a.target_kind = 'class' AND a.at > ?2)`;

/**
 * Deletes each space whose license ended, and whose last class was deleted, a year ago or more: its members'
 * memberships, boards and assignments, students, licenses and access log. Its people's accounts stay. Returns how many.
 */
export async function deleteEndedSpaces(db: D1Database, now: number, limit = PER_RUN): Promise<number> {
  const day = new Date(`${todayFor(now)}T00:00:00Z`);
  day.setUTCFullYear(day.getUTCFullYear() - 1);
  const [yearAgo, before] = [day.toISOString().slice(0, 10), now - 366 * DAY];
  const { results } = await db
    .prepare(`SELECT o.id FROM organizations o WHERE ${OVER} ORDER BY o.created_at, o.id LIMIT ?3`)
    .bind(yearAgo, before, limit)
    .all<{ id: string }>();
  return each(results, "endedSpace", ({ id }) => {
    const bound = (sql: string) => db.prepare(sql).bind(yearAgo, before, id);
    const theirs = `organization_id IN (SELECT o.id FROM organizations o WHERE o.id = ?3 AND ${OVER})`;
    return db.batch([
      bound(`INSERT OR IGNORE INTO board_cleanups (board_id, deleted_at) SELECT id, 0 FROM boards WHERE ${theirs}`),
      bound(`DELETE FROM boards WHERE ${theirs}`),
      // Everything else of the organization goes with it (ON DELETE CASCADE).
      bound(`DELETE FROM organizations AS o WHERE o.id = ?3 AND ${OVER}`),
    ]);
  });
}

/**
 * The schools they were removed from in the last 30 days where they still have boards or assignments, with the day
 * those are deleted, and what there is to download: each board, and the board of each assignment under its title.
 */
export async function leavingSpaces(db: D1Database, userId: string, now: number): Promise<LeavingSpace[]> {
  const { results } = await db
    .prepare(
      `SELECT o.id AS organizationId, o.name AS school, m.removed_at, b.id, COALESCE(a.title, b.name) AS name
       FROM organization_members m JOIN organizations o ON o.id = m.organization_id
       JOIN boards b ON b.organization_id = m.organization_id AND b.owner_id = m.user_id
       LEFT JOIN assignments a ON a.board_id = b.id
       WHERE m.user_id = ?1 AND o.kind IN ('school', 'district') AND m.removed_at > ?2
       ORDER BY m.removed_at, o.id, name, b.id LIMIT ?3`,
    )
    .bind(userId, now - LEAVING_LASTS, BOARDS_LISTED)
    .all<{ organizationId: string; school: string; removed_at: number; id: string; name: string }>();
  const spaces = new Map<string, LeavingSpace>();
  for (const row of results) {
    let space = spaces.get(row.organizationId);
    if (!space) {
      const deleteOn = todayFor(row.removed_at + LEAVING_LASTS);
      space = { organizationId: row.organizationId, name: row.school, deleteOn, boards: [] };
      spaces.set(row.organizationId, space);
    }
    space.boards.push({ id: row.id, name: row.name });
  }
  return [...spaces.values()];
}
