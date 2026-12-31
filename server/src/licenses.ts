/**
 * Licenses (docs/phase3-plan.md, step F1). An organization is licensed on a day if one of its licenses covers that day
 * and hasn't been ended. Without that it can't make classes, and its classes are read-only: what changes a class or a
 * student is refused as `license_ended` (requireAccess in http.ts, and the two routes that don't go through it), while
 * reading, downloading, the access log, deleting and signing out go on working.
 *
 * A district's license covers its schools. A teacher's own space is licensed by an educator license or by the 30-day
 * trial (startTrial).
 */
import type { LicenseState } from "../../shared/license";
import { todayFor } from "./access/dates";
import { logLicense } from "./accessLog";
import { ApiError } from "./app";
import { newId } from "./ids";
import { licenseOf } from "./organizations";

/** SQL: true while license `l` covers the day `today` (a parameter). */
const COVERS = (today: string) => `l.ended_at IS NULL AND l.starts_on <= ${today} AND l.ends_on >= ${today}`;

/** SQL: organization `organization` has a license covering `today` (a parameter). */
export const licensed = (organization: string, today: string) =>
  `EXISTS (SELECT 1 FROM licenses l WHERE ${licenseOf(organization)} AND ${COVERS(today)})`;

export type Licensed = { organizationId: string } | { classId: string } | { studentId: string } | { boardId: string };

/** Refuses with `license_ended` unless the organization, or that of the class or student, is licensed today. */
export async function requireLicense(db: D1Database, of: Licensed, now: number): Promise<void> {
  const [organization, id] =
    "organizationId" in of
      ? ["?1", of.organizationId]
      : "classId" in of
        ? ["(SELECT organization_id FROM classes WHERE id = ?1)", of.classId]
        : "studentId" in of
          ? ["(SELECT organization_id FROM students WHERE id = ?1)", of.studentId]
          : ["(SELECT organization_id FROM boards WHERE id = ?1)", of.boardId];
  const live = await db
    .prepare(`SELECT 1 AS live WHERE ${licensed(organization, "?2")}`)
    .bind(id, todayFor(now))
    .first();
  if (!live) throw new ApiError("license_ended");
}

/**
 * Co-teachers and case managers are part of a school's or district's license, never of a teacher's own. Call it only
 * once the rules have said the asker teaches there, so the answer tells no one else anything.
 */
export async function requireSchoolFeature(db: D1Database, organizationId: string): Promise<void> {
  const own = await db
    .prepare("SELECT 1 AS found FROM organizations WHERE id = ?1 AND kind = 'individual'")
    .bind(organizationId)
    .first();
  if (own) throw new ApiError("forbidden", "needs-school-license");
}

export interface LicenseDays {
  starts_on: string;
  ends_on: string;
  ended_at: number | null;
}

const dayAfter = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Whether these licenses cover the day of `now`, and until when: the last day of the unbroken run of licenses that
 * covers it (a renewal that follows on counts), or else the last day any license covered.
 */
export function licenseState(licenses: readonly LicenseDays[], now: number): LicenseState {
  const today = todayFor(now);
  const standing = licenses.filter((l) => l.ended_at === null).sort((a, b) => (a.starts_on < b.starts_on ? -1 : 1));
  let until: string | null = null;
  for (const l of standing)
    if (l.starts_on <= today && l.ends_on >= today && l.ends_on > (until ?? "")) until = l.ends_on;
  if (until !== null) {
    for (const l of standing) if (l.starts_on <= dayAfter(until) && l.ends_on > until) until = l.ends_on;
    return { live: true, until };
  }
  for (const l of licenses) {
    const ended = l.ended_at === null ? l.ends_on : todayFor(l.ended_at);
    const last = ended < l.ends_on ? ended : l.ends_on;
    // Not one that is still to come, or was cancelled before it started.
    if (l.starts_on <= today && last >= l.starts_on && last > (until ?? "")) until = last;
  }
  return { live: false, until };
}

/** The state of each of these organizations: by its own licenses and its district's. */
export async function licenseStates(
  db: D1Database,
  organizationIds: readonly string[],
  now: number,
): Promise<Map<string, LicenseState>> {
  const { results } = await db
    .prepare(
      `SELECT o.value AS organization_id, l.starts_on, l.ends_on, l.ended_at FROM json_each(?1) o
       JOIN licenses l ON ${licenseOf("o.value")}`,
    )
    .bind(JSON.stringify(organizationIds))
    .all<LicenseDays & { organization_id: string }>();
  return new Map(
    organizationIds.map((id) => [
      id,
      licenseState(
        results.filter((l) => l.organization_id === id),
        now,
      ),
    ]),
  );
}

export const TRIAL_DAYS = 30;

/** The last day of a trial that starts at `now`. */
export const trialEnd = (now: number) =>
  new Date(Date.parse(`${todayFor(now)}T00:00:00Z`) + (TRIAL_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);

/**
 * SQL: user ?2 may start their trial in the space ?1: it is a space of their own that never had a license, and they
 * never had a trial.
 */
export const TRIAL_OPEN = `EXISTS (SELECT 1 FROM organizations WHERE id = ?1 AND kind = 'individual')
  AND NOT EXISTS (SELECT 1 FROM licenses WHERE organization_id = ?1)
  AND NOT EXISTS (SELECT 1 FROM trials WHERE user_id = ?2)`;

/**
 * The statements that start the trial, once an account: put them first in the batch that makes the first class. They do
 * nothing where TRIAL_OPEN no longer holds.
 */
export function startTrial(db: D1Database, organizationId: string, userId: string, now: number): D1PreparedStatement[] {
  const id = newId();
  return [
    db
      .prepare(
        `INSERT INTO licenses (id, organization_id, starts_on, ends_on, made_by, made_at, note, tier, source)
         SELECT ?3, ?1, ?4, ?5, ?2, ?6, '', 'trial', 'trial' WHERE ${TRIAL_OPEN}`,
      )
      .bind(organizationId, userId, id, todayFor(now), trialEnd(now), now),
    logLicense(db, "license_on", id, userId, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO trials (user_id, started_on, adult_confirmed_at)
         SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM licenses WHERE id = ?4)`,
      )
      .bind(userId, todayFor(now), now, id),
  ];
}
