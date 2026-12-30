-- Students who sign in with their school Google account (docs/student-accounts-plan.md, step SA1). The rules of
-- 0001_base.sql hold here too.

-- A student record linked to one account. A person is at most one student in each organization.
CREATE TABLE student_links (
  student_id TEXT PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  linked_at INTEGER NOT NULL,
  UNIQUE (user_id, organization_id),
  FOREIGN KEY (student_id, organization_id) REFERENCES students (id, organization_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX student_links_user ON student_links (user_id);

-- A school email a teacher added for a student who has no account yet. Deleted when the link is made: the address is
-- then kept with the account only.
CREATE TABLE student_emails (
  student_id TEXT PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL,
  email TEXT NOT NULL CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 320),
  added_by TEXT REFERENCES users (id) ON DELETE SET NULL,
  added_at INTEGER NOT NULL,
  UNIQUE (organization_id, email),
  FOREIGN KEY (student_id, organization_id) REFERENCES students (id, organization_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX student_emails_email ON student_emails (email);

-- Accounts that were made for a student (by joining a class, or being added by email), not by an invitation. Only these
-- are deleted once they are in no open class (retention.ts). An accepted invitation takes an account out of here.
CREATE TABLE student_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE
) STRICT;

-- The class code a sign-in was started with, if any: it can make an account at the end.
ALTER TABLE sign_ins ADD COLUMN join_code TEXT CHECK (join_code IS NULL OR length(join_code) = 6);

-- A request to join made by someone signed in with an account.
ALTER TABLE join_requests ADD COLUMN user_id TEXT REFERENCES users (id) ON DELETE CASCADE;

-- The access log, again, to add linking and unlinking a student's account and adding their school email. The columns
-- are as they were, and every row is kept.
CREATE TABLE access_log_2 (
  id TEXT PRIMARY KEY CHECK (length(id) = 22 AND id NOT GLOB '*[^A-Za-z0-9_-]*'),
  organization_id TEXT NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  class_id TEXT,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('staff', 'student', 'system')),
  actor_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('open_work', 'open_goals', 'export', 'export_goals', 'delete',
    'license_on', 'license_change', 'license_end', 'account_delete', 'operator_access', 'staff_assign',
    'staff_remove', 'student_link', 'student_unlink', 'student_email')),
  target_kind TEXT NOT NULL CHECK (target_kind IN ('class', 'student', 'board', 'goal', 'license', 'account',
    'organization', 'staff')),
  target_id TEXT,
  at INTEGER NOT NULL,
  reason TEXT CHECK (reason IN ('problem', 'request', 'security', 'legal')),
  CHECK ((actor_kind = 'system') = (actor_id IS NULL)),
  CHECK (target_id IS NOT NULL OR action IN ('delete', 'account_delete')),
  CHECK ((action = 'operator_access') = (reason IS NOT NULL))
) STRICT;

INSERT INTO access_log_2 SELECT * FROM access_log;

DROP TABLE access_log;

ALTER TABLE access_log_2 RENAME TO access_log;

CREATE INDEX access_log_organization ON access_log (organization_id, at);

CREATE INDEX access_log_class ON access_log (class_id, at);
