/**
 * Sessions (docs/phase3-plan.md, section 2): 32 random bytes in a `__Host-` cookie that scripts can't read and other
 * sites' requests don't carry. Only the SHA-256 of the token is stored, so a copy of the database signs no one in.
 */
import type { Actor } from "./access/rules";
import { todayFor } from "./access/dates";
import { newToken } from "./ids";
import { unusedWarning } from "./retention";
import { hasOpenClass } from "./studentAccess";

export const SESSION_COOKIE = "__Host-ablemath-session";

const HOUR = 60 * 60 * 1000;
export const STAFF_LIFETIME = 30 * 24 * HOUR;
export const SHARED_DEVICE_LIFETIME = 8 * HOUR;
/** A teacher's (or admin's) session that nothing has used for this long ends, though its 30 days aren't up. */
export const STAFF_IDLE = 14 * 24 * HOUR;
/** How stale the note of a session's last use may get: it spares a write on most requests. */
const USE_NOTED_EVERY = HOUR;
/** The same for the account's (users.last_used_at), which the deleting of unused accounts goes by. */
const ACCOUNT_USE_NOTED_EVERY = 24 * HOUR;

export interface Session {
  actor: Actor;
  sharedDevice: boolean;
  expiresAt: number;
  /** Set when a signed-in account is acting as a student of theirs: the account's id. */
  userId?: string;
}

/** Names the student a signed-in account asks to be served as. */
export const STUDENT_HEADER = "X-AbleMath-Student";
/** The same on a socket's URL, which can't carry headers. */
export const STUDENT_PARAM = "student";

/**
 * The student this request asks to be: null when none, "" when it is said in a way that isn't trusted (twice, or two
 * ways that differ). The parameter counts only when a socket is being opened.
 */
function askedStudent(request: Request): string | null {
  const values: string[] = [];
  const header = request.headers.get(STUDENT_HEADER);
  if (header !== null) values.push(header);
  if (request.headers.get("Upgrade")?.toLowerCase() === "websocket")
    values.push(...new URL(request.url).searchParams.getAll(STUDENT_PARAM));
  if (values.length === 0) return null;
  return values.every((v) => v === values[0]) && /^[A-Za-z0-9_-]{1,64}$/.test(values[0]!) ? values[0]! : "";
}

/**
 * The session a request is served as: the cookie's, or, for a signed-in account that names a student record linked to
 * it, that student's, only while the student has an open class. This is the one place that turns an account into a
 * student. "refused": it asks to be a student it may not be, which is answered as "no such thing".
 */
export async function sessionOf(db: D1Database, request: Request, now: number): Promise<Session | null | "refused"> {
  const token = sessionToken(request);
  const session = token ? await findSession(db, token, now) : null;
  if (!session) return null;
  const asked = askedStudent(request);
  if (asked === null) return session;
  const { actor } = session;
  if (actor.kind === "student") return asked === actor.studentId ? session : "refused";
  const may = await db
    .prepare(
      `SELECT 1 AS found FROM student_links l WHERE l.student_id = ?1 AND l.user_id = ?2
       AND ${hasOpenClass("l.student_id", "?3")}`,
    )
    .bind(asked, actor.userId, todayFor(now))
    .first();
  if (!may) return "refused";
  return { ...session, actor: { kind: "student", studentId: asked }, userId: actor.userId };
}

export type NewSession = { actor: Actor; sharedDevice: boolean } & {
  /** For a student: when their class ends, which is as long as they stay signed in on their own device. */
  classEndsAt?: number;
};

export function sessionExpiry({ actor, sharedDevice, classEndsAt }: NewSession, now: number): number {
  if (actor.kind === "student") {
    if (classEndsAt === undefined) throw new Error("A student session needs the end of the class.");
    return sharedDevice ? Math.min(now + SHARED_DEVICE_LIFETIME, classEndsAt) : classEndsAt;
  }
  return now + (sharedDevice ? SHARED_DEVICE_LIFETIME : STAFF_LIFETIME);
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const TOKEN_FORM = /^[A-Za-z0-9_-]{43}$/;

/** The token goes to the browser in `cookie` and nowhere else. */
export async function createSession(
  db: D1Database,
  input: NewSession,
  now = Date.now(),
): Promise<{ token: string; cookie: string; expiresAt: number }> {
  const token = newToken();
  const expiresAt = sessionExpiry(input, now);
  const { actor, sharedDevice } = input;
  // Asked before the sign-in is noted as a use, which is what keeps the account.
  const deleteOn = actor.kind === "user" ? await unusedWarning(db, actor.userId, now) : null;
  const statements = [
    db
      .prepare(
        `INSERT INTO sessions
           (token_hash, kind, user_id, student_id, shared_device, created_at, expires_at, unused_delete_on)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
      )
      .bind(
        await hashToken(token),
        actor.kind === "user" ? "staff" : "student",
        actor.kind === "user" ? actor.userId : null,
        actor.kind === "student" ? actor.studentId : null,
        sharedDevice ? 1 : 0,
        now,
        expiresAt,
        deleteOn,
      ),
  ];
  if (actor.kind === "user")
    statements.push(db.prepare("UPDATE users SET last_used_at = ?2 WHERE id = ?1").bind(actor.userId, now));
  await db.batch(statements);
  return { token, cookie: sessionCookie(token, sharedDevice ? null : expiresAt - now), expiresAt };
}

/**
 * Null for a token that is unknown, revoked, expired or not a token at all, and for a student with no open class left
 * (their session is kept, and finds nothing).
 */
export async function findSession(db: D1Database, token: string, now = Date.now()): Promise<Session | null> {
  if (!TOKEN_FORM.test(token)) return null;
  const hash = await hashToken(token);
  const row = await db
    .prepare(
      `SELECT user_id, student_id, shared_device, expires_at, COALESCE(used_at, created_at) AS used_at,
         (student_id IS NULL OR ${hasOpenClass("sessions.student_id", "?2")}) AS usable,
         (SELECT COALESCE(last_used_at, created_at) FROM users WHERE id = sessions.user_id) AS account_used_at
       FROM sessions WHERE token_hash = ?1`,
    )
    .bind(hash, todayFor(now))
    .first<{
      user_id: string | null;
      student_id: string | null;
      shared_device: number;
      expires_at: number;
      used_at: number;
      usable: number;
      account_used_at: number | null;
    }>();
  if (!row) return null;
  // Students' sessions aren't ended for being left: theirs last as their class does, or 8 hours on a shared device.
  if (row.expires_at <= now || (row.user_id && row.used_at + STAFF_IDLE <= now)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(hash).run();
    return null;
  }
  if (!row.usable) return null;
  if (row.user_id && now - row.used_at >= USE_NOTED_EVERY) {
    await db.prepare("UPDATE sessions SET used_at = ?2 WHERE token_hash = ?1").bind(hash, now).run();
  }
  if (row.user_id && now - row.account_used_at! >= ACCOUNT_USE_NOTED_EVERY) {
    await db.prepare("UPDATE users SET last_used_at = ?2 WHERE id = ?1").bind(row.user_id, now).run();
  }
  const actor: Actor | null = row.user_id
    ? { kind: "user", userId: row.user_id }
    : row.student_id
      ? { kind: "student", studentId: row.student_id }
      : null;
  return actor && { actor, sharedDevice: row.shared_device === 1, expiresAt: row.expires_at };
}

export async function revokeSession(db: D1Database, token: string): Promise<void> {
  await db
    .prepare("DELETE FROM sessions WHERE token_hash = ?1")
    .bind(await hashToken(token))
    .run();
}

/** Sign out everywhere. */
export async function revokeAllSessions(db: D1Database, actor: Actor): Promise<void> {
  const [column, id] = actor.kind === "user" ? ["user_id", actor.userId] : ["student_id", actor.studentId];
  await db.prepare(`DELETE FROM sessions WHERE ${column} = ?1`).bind(id).run();
}

export async function deleteExpiredSessions(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?1").bind(now).run();
}

/** `maxAge` null: the browser forgets it when closed (a shared device). The server's expiry holds either way. */
export function sessionCookie(token: string, maxAge: number | null): string {
  const age = maxAge === null ? "" : `; Max-Age=${Math.max(0, Math.floor(maxAge / 1000))}`;
  return `${SESSION_COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict${age}`;
}

export const CLEARED_SESSION_COOKIE = sessionCookie("", 0);

/** The session token of a request. A name sent twice is not trusted. */
export function sessionToken(request: Request): string | null {
  const values = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${SESSION_COOKIE}=`))
    .map((part) => part.slice(SESSION_COOKIE.length + 1));
  return values.length === 1 && TOKEN_FORM.test(values[0]!) ? values[0]! : null;
}
