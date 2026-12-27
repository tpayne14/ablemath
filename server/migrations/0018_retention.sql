-- Keeping staff data (the owner's decision, 27 December 2026; server/src/retention.ts).

-- When an account was last used: a sign-in, or a session in use, noted to within a day (sessions.ts). What was there
-- before counts as used on the day this is applied, so nobody is deleted on the strength of no record.
ALTER TABLE users ADD COLUMN last_used_at INTEGER;
UPDATE users SET last_used_at = unixepoch() * 1000;

-- Set on a sign-in that came in the last 30 days before the account would have been deleted: the day ('YYYY-MM-DD')
-- it would have been, which `me` tells them while that sign-in lasts.
ALTER TABLE sessions ADD COLUMN unused_delete_on TEXT;
