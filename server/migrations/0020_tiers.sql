-- The account tiers (docs/tiers-plan.md, step T2). The rules of 0001_base.sql hold here too.

-- A district is an organization of its own, with schools under it (one level only). The kind's CHECK can't be changed
-- in place, and rebuilding the table would delete what hangs off it (ON DELETE CASCADE), so the columns from kind on
-- are replaced, in their order: every row is kept, and nothing that refers to an organization is touched. The defaults
-- are SQLite's price for adding a column, and nothing relies on them.
ALTER TABLE organizations ADD COLUMN kind_2 TEXT NOT NULL DEFAULT 'school' CHECK (kind_2 IN ('school', 'individual', 'district'));

ALTER TABLE organizations ADD COLUMN name_2 TEXT NOT NULL DEFAULT '-' CHECK (length(trim(name_2)) BETWEEN 1 AND 200);

ALTER TABLE organizations ADD COLUMN created_at_2 INTEGER NOT NULL DEFAULT 0;

UPDATE organizations SET kind_2 = kind, name_2 = name, created_at_2 = created_at;

ALTER TABLE organizations DROP COLUMN kind;

ALTER TABLE organizations DROP COLUMN name;

ALTER TABLE organizations DROP COLUMN created_at;

ALTER TABLE organizations RENAME COLUMN kind_2 TO kind;

ALTER TABLE organizations RENAME COLUMN name_2 TO name;

ALTER TABLE organizations RENAME COLUMN created_at_2 TO created_at;

ALTER TABLE organizations ADD COLUMN district_id TEXT REFERENCES organizations (id) ON DELETE SET NULL CHECK (district_id IS NULL OR kind = 'school');

CREATE INDEX organizations_district ON organizations (district_id);

-- What a license is for and where it came from. Stripe's ids are for later (T4).
ALTER TABLE licenses ADD COLUMN tier TEXT NOT NULL DEFAULT 'school' CHECK (tier IN ('educator', 'school', 'district', 'trial'));

ALTER TABLE licenses ADD COLUMN source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'stripe', 'trial'));

ALTER TABLE licenses ADD COLUMN stripe_customer TEXT CHECK (stripe_customer IS NULL OR length(stripe_customer) BETWEEN 1 AND 255);

ALTER TABLE licenses ADD COLUMN stripe_subscription TEXT CHECK (stripe_subscription IS NULL OR length(stripe_subscription) BETWEEN 1 AND 255);

UPDATE licenses SET tier = 'educator' WHERE organization_id IN (SELECT id FROM organizations WHERE kind = 'individual');

-- Aides become co-teachers. Nothing refers to class_staff, so it can be rebuilt.
CREATE TABLE class_staff_2 (
  class_id TEXT NOT NULL,
  organization_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('teacher', 'co-teacher')),
  added_at INTEGER NOT NULL,
  removed_at INTEGER,
  PRIMARY KEY (class_id, user_id),
  FOREIGN KEY (class_id, organization_id) REFERENCES classes (id, organization_id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, user_id) REFERENCES organization_members (organization_id, user_id) ON DELETE CASCADE
) STRICT;

INSERT INTO class_staff_2 SELECT class_id, organization_id, user_id, CASE role WHEN 'aide' THEN 'co-teacher' ELSE role END, added_at, removed_at FROM class_staff;

DROP TABLE class_staff;

ALTER TABLE class_staff_2 RENAME TO class_staff;

CREATE INDEX class_staff_member ON class_staff (organization_id, user_id);

-- A case manager's caseload: they see that student in every class. organization_id is the student's school. The case
-- manager belongs to it or to its district (the access rules check that on every request).
CREATE TABLE caseloads (
  organization_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  approved_by TEXT,
  approved_at INTEGER NOT NULL,
  PRIMARY KEY (student_id, user_id),
  FOREIGN KEY (student_id, organization_id) REFERENCES students (id, organization_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX caseloads_user ON caseloads (user_id);

INSERT INTO caseloads SELECT organization_id, student_id, user_id, NULL, added_at FROM case_links;

DROP TABLE case_links;

-- A case manager asking for a student, until an admin or a teacher of the student answers.
CREATE TABLE caseload_requests (
  id TEXT PRIMARY KEY CHECK (length(id) = 22 AND id NOT GLOB '*[^A-Za-z0-9_-]*'),
  organization_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  requested_at INTEGER NOT NULL,
  UNIQUE (student_id, user_id),
  FOREIGN KEY (student_id, organization_id) REFERENCES students (id, organization_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX caseload_requests_user ON caseload_requests (user_id);

CREATE INDEX caseload_requests_organization ON caseload_requests (organization_id);

-- "13 or older", confirmed when signing up: the date only. The birth year is never stored.
ALTER TABLE users ADD COLUMN age13_confirmed_at INTEGER;

ALTER TABLE sign_ins ADD COLUMN age13 INTEGER NOT NULL DEFAULT 0 CHECK (age13 IN (0, 1));

-- The 30-day trial, once an account. adult_confirmed_at: they said they are a teacher or tutor, 18 or older.
CREATE TABLE trials (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  started_on TEXT NOT NULL CHECK (date(started_on) IS started_on),
  adult_confirmed_at INTEGER NOT NULL
) STRICT;

-- Folders for one's own boards. Deleting one moves what is in it up (server/src/routes/folders.ts).
CREATE TABLE board_folders (
  id TEXT PRIMARY KEY CHECK (length(id) = 22 AND id NOT GLOB '*[^A-Za-z0-9_-]*'),
  organization_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  parent_id TEXT REFERENCES board_folders (id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (organization_id, owner_id) REFERENCES organization_members (organization_id, user_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX board_folders_owner ON board_folders (owner_id);

ALTER TABLE boards ADD COLUMN folder_id TEXT REFERENCES board_folders (id) ON DELETE SET NULL;

-- A student who stayed in their teacher's own space when one of their classes moved into a school: the record made for
-- them there, so their next class joins it.
CREATE TABLE student_moves (
  student_id TEXT NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL,
  moved_to TEXT NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, organization_id)
) STRICT;

-- What admins read of classes, students and teachers. Only admins read it; teachers never. It goes when the matching
-- lines of the access log would (server/src/deletion.ts, account.ts).
CREATE TABLE admin_access_log (
  id TEXT PRIMARY KEY CHECK (length(id) = 22 AND id NOT GLOB '*[^A-Za-z0-9_-]*'),
  organization_id TEXT NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  class_id TEXT,
  admin_id TEXT NOT NULL,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('class', 'student', 'teacher', 'organization')),
  target_id TEXT NOT NULL,
  at INTEGER NOT NULL
) STRICT;

CREATE INDEX admin_access_log_organization ON admin_access_log (organization_id, at);

-- The access log, again, to add moving a class into a school and adding or removing a case manager. The columns are as
-- they were, and every row is kept.
CREATE TABLE access_log_2 (
  id TEXT PRIMARY KEY CHECK (length(id) = 22 AND id NOT GLOB '*[^A-Za-z0-9_-]*'),
  organization_id TEXT NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  class_id TEXT,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('staff', 'student', 'system')),
  actor_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('open_work', 'open_goals', 'export', 'export_goals', 'delete',
    'license_on', 'license_change', 'license_end', 'account_delete', 'operator_access', 'staff_assign',
    'staff_remove', 'student_link', 'student_unlink', 'student_email', 'class_move', 'case_add', 'case_remove')),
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
