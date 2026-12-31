/**
 * Who a sign-in belongs to. An account is the provider and its subject id, never an email address: two providers with
 * one address are two accounts. An address only matches an invitation or a student's school email, and only when the
 * provider vouches for it. A new account is made for an invitation, for a student a teacher added by that address, or
 * for a sign-in started with a class code that is open; and, where sign-up is open (the SIGN_UP setting), for any
 * verified address whose owner said they are 13 or older. Anyone else leaves nothing behind. An account made through
 * a class is a student's only (student_accounts, retention.ts); a free account signed up for is not.
 */
import { todayFor } from "../access/dates";
import { licensed } from "../licenses";
import { newId } from "../ids";
import { linkFromEmail } from "../studentLinks";
import type { Provider } from "./providers";

export type SignedIn = { userId: string } | { refused: "not-invited" | "unverified-email" | "failed" };

const PENDING = "accepted_at IS NULL AND withdrawn_at IS NULL AND expires_at > ?";

/** SQL: the class code `code` is open (?now, ?today) for a class that is open, in a space with a live license. */
const openCode = (code: string, now: string, today: string) =>
  `EXISTS (SELECT 1 FROM class_codes k JOIN classes c ON c.id = k.class_id
     WHERE k.code = ${code} AND k.closes_at > ${now} AND c.status = 'active' AND c.delete_on >= ${today}
       AND (c.ends_on IS NULL OR c.ends_on >= ${today}) AND ${licensed("c.organization_id", today)})`;

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function accountFor(
  db: D1Database,
  provider: Provider,
  claims: Record<string, unknown>,
  now: number,
  /** The class code the sign-in started with, if any (already normalized). */
  joinCode: string | null = null,
  /** `age13`: they said they are 13 or older. `open`: anyone may sign up. */
  { age13 = false, open = false }: { age13?: boolean; open?: boolean } = {},
): Promise<SignedIn> {
  const subject = typeof claims.sub === "string" && claims.sub.length <= 255 ? claims.sub : "";
  if (!subject) return { refused: "failed" };
  const email = typeof claims.email === "string" && claims.email.length <= 320 ? claims.email.trim() : "";
  const verified = email.length >= 3 && provider.emailVerified(claims);
  const name = text(claims.name, 200) || email.split("@")[0]!.slice(0, 200) || "Teacher";

  const existing = await db
    .prepare("SELECT id FROM users WHERE provider = ?1 AND subject = ?2")
    .bind(provider.id, subject)
    .first<{ id: string }>();

  const invitations = verified
    ? (
        await db
          .prepare(`SELECT id, organization_id FROM invitations WHERE email = ?1 AND ${PENDING.replace("?", "?2")}`)
          .bind(email.toLowerCase(), now)
          .all<{ id: string; organization_id: string | null }>()
      ).results
    : [];

  const address = email.toLowerCase();
  // Students a teacher added this address for, who have no account yet.
  const emailed = verified
    ? (
        await db
          .prepare("SELECT student_id FROM student_emails WHERE email = ?1")
          .bind(address)
          .all<{ student_id: string }>()
      ).results
    : [];
  const today = todayFor(now);
  const signingUp = open && age13 && verified;
  // Whether a class is why the account may be made: then it is a student's only, unless invited.
  let throughClass = emailed.length > 0;

  if (!existing) {
    if (!verified) return { refused: "unverified-email" };
    const joining =
      joinCode !== null &&
      (await db
        .prepare(`SELECT 1 AS found WHERE ${openCode("?1", "?2", "?3")}`)
        .bind(joinCode, now, today)
        .first()) !== null;
    throughClass ||= joining;
    if (invitations.length === 0 && !throughClass && !signingUp) return { refused: "not-invited" };
  }

  const userId = existing?.id ?? newId();
  const statements: D1PreparedStatement[] = [];
  if (!existing) {
    // Only if one of the reasons still holds at this very moment: the batch is one transaction.
    statements.push(
      db
        .prepare(
          `INSERT INTO users (id, provider, subject, email, name, created_at, last_used_at)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6 WHERE EXISTS
             (SELECT 1 FROM invitations WHERE email = ?7 AND accepted_at IS NULL AND withdrawn_at IS NULL
              AND expires_at > ?6)
             OR EXISTS (SELECT 1 FROM student_emails WHERE email = ?7)
             OR ${openCode("?8", "?6", "?9")} OR ?10`,
        )
        .bind(userId, provider.id, subject, email, name, now, address, joinCode, today, Number(signingUp)),
    );
  } else if (verified) {
    statements.push(db.prepare("UPDATE users SET email = ?2, name = ?3 WHERE id = ?1").bind(userId, email, name));
  }

  for (const invitation of invitations) {
    // Each line does something only while the invitation is unused, and the last line uses it up.
    const stillOpen = `FROM invitations i WHERE i.id = ?1 AND i.accepted_at IS NULL AND i.withdrawn_at IS NULL
      AND i.expires_at > ?3 AND EXISTS (SELECT 1 FROM users WHERE id = ?2)`;
    let organizationId = invitation.organization_id;
    if (organizationId === null) {
      // A space of their own, unless they have one.
      organizationId = newId();
      statements.push(
        db
          .prepare(
            `INSERT INTO organizations (id, kind, name, created_at) SELECT ?4, 'individual', ?5, ?3 ${stillOpen}
             AND NOT EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id = m.organization_id
               WHERE m.user_id = ?2 AND o.kind = 'individual' AND m.is_admin = 1)`,
          )
          .bind(invitation.id, userId, now, organizationId, name),
        db
          .prepare(
            `INSERT INTO organization_members (organization_id, user_id, is_admin, created_at)
             SELECT id, ?1, 1, ?3 FROM organizations WHERE id = ?2`,
          )
          .bind(userId, organizationId, now),
      );
    } else {
      statements.push(
        db
          .prepare(
            `INSERT INTO organization_members (organization_id, user_id, is_admin, created_at)
             SELECT i.organization_id, ?2, i.is_admin, ?3 ${stillOpen}
             ON CONFLICT (organization_id, user_id) DO UPDATE SET
               is_admin = CASE WHEN removed_at IS NULL THEN max(is_admin, excluded.is_admin) ELSE excluded.is_admin END,
               removed_at = NULL`,
          )
          .bind(invitation.id, userId, now),
      );
    }
    statements.push(
      db
        .prepare(
          `UPDATE invitations SET accepted_at = ?3, accepted_by = ?2 WHERE id = ?1 AND accepted_at IS NULL
           AND withdrawn_at IS NULL AND expires_at > ?3 AND EXISTS (SELECT 1 FROM users WHERE id = ?2)`,
        )
        .bind(invitation.id, userId, now),
    );
  }
  for (const { student_id } of emailed) statements.push(...linkFromEmail(db, student_id, userId, address, now));
  if (age13) {
    statements.push(
      db
        .prepare("UPDATE users SET age13_confirmed_at = COALESCE(age13_confirmed_at, ?2) WHERE id = ?1")
        .bind(userId, now),
    );
  }
  if (!existing && throughClass) {
    // Made as a student's only, unless an invitation just made them a member.
    statements.push(
      db
        .prepare(
          `INSERT INTO student_accounts (user_id) SELECT ?1 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1)
           AND NOT EXISTS (SELECT 1 FROM organization_members WHERE user_id = ?1)`,
        )
        .bind(userId),
    );
  } else if (invitations.length > 0) {
    statements.push(
      db
        .prepare(
          `DELETE FROM student_accounts WHERE user_id = ?1
           AND EXISTS (SELECT 1 FROM organization_members WHERE user_id = ?1)`,
        )
        .bind(userId),
    );
  }
  if (statements.length > 0) await db.batch(statements);

  // A new account exists only if what allowed it was still good.
  if (!existing && !(await db.prepare("SELECT 1 AS found FROM users WHERE id = ?1").bind(userId).first())) {
    return { refused: "not-invited" };
  }
  return { userId };
}
