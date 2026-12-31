-- Payment through Stripe (docs/tiers-plan.md, step T4). The rules of 0001_base.sql hold here too. Card, address and
-- email stay with Stripe: only its customer and subscription ids are kept here.

-- The Stripe customer of a teacher's own space. No foreign key, on purpose: the row has to outlive the space, so the
-- daily run can cancel what that customer still pays for (server/src/billing.ts).
CREATE TABLE billing_customers (
  organization_id TEXT PRIMARY KEY,
  customer TEXT NOT NULL UNIQUE CHECK (length(customer) BETWEEN 1 AND 255)
) STRICT;

-- The webhook events already acted on, so one sent again does nothing. Cleared after 30 days (server/src/cleanup.ts).
CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 255),
  received_at INTEGER NOT NULL
) STRICT;

-- One license for each subscription.
CREATE UNIQUE INDEX licenses_subscription ON licenses (stripe_subscription) WHERE stripe_subscription IS NOT NULL;

-- "I'm a teacher or tutor, 18 or older", said when paying without having had the trial: the date only.
ALTER TABLE users ADD COLUMN adult_confirmed_at INTEGER;
