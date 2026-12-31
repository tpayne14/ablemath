/**
 * Payment through Stripe (docs/tiers-plan.md, step T4), for Individual Educator alone. Off unless the two secrets and
 * the two price ids are set. Card and address never reach the server: Stripe's own pages take them, and only Stripe's
 * customer and subscription ids are kept. Nothing here logs an id, an email address or an amount.
 *
 * A webhook says only that something changed: the subscription is then read from Stripe as it is now, and its license
 * written from that. So the order the events arrive in, and the API version they are sent in, don't matter.
 */
import Stripe from "stripe";
import type { BillingPlan } from "../../shared/billing";
import { todayFor } from "./access/dates";
import { logLicense } from "./accessLog";
import type { Env } from "./env";
import { newId } from "./ids";

export interface Billing {
  stripe: Stripe;
  webhookSecret: string;
  prices: Record<BillingPlan, string>;
}

/** Null while billing is off. */
export function billingOf(env: Env): Billing | null {
  const { STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: webhookSecret } = env;
  const { STRIPE_PRICE_YEARLY: yearly, STRIPE_PRICE_MONTHLY: monthly } = env;
  if (!key || !webhookSecret || !yearly || !monthly) return null;
  const stripe = new Stripe(key, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1,
    telemetry: false,
  });
  return { stripe, webhookSecret, prices: { yearly, monthly } };
}

/** How long classes stay changeable after a renewal that wasn't paid, while Stripe tries the card again. */
const GRACE_DAYS = 7;

const DAY_SECONDS = 86_400;

const idOf = (of: string | { id: string }) => (typeof of === "string" ? of : of.id);

/** The subscription of a webhook's event, if it is one that changes a license. */
export function subscriptionOf(event: Stripe.Event): string | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const { subscription } = event.data.object;
      return subscription ? idOf(subscription) : null;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return event.data.object.id;
    case "invoice.paid": {
      // Where the invoice names its subscription depends on the endpoint's API version.
      const invoice = event.data.object as Stripe.Invoice & { subscription?: string | { id: string } | null };
      const subscription = invoice.parent?.subscription_details?.subscription ?? invoice.subscription;
      return subscription ? idOf(subscription) : null;
    }
    default:
      return null;
  }
}

/** A subscription that can still charge someone. */
const running = (status: Stripe.Subscription.Status) => status !== "canceled" && status !== "incomplete_expired";

export async function subscriptionsOf({ stripe }: Billing, customer: string): Promise<Stripe.Subscription[]> {
  const { data } = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
  return data.filter((s) => running(s.status));
}

/**
 * What to run so the license of this subscription says what Stripe says now. `userId`: whose doing the change is, or
 * null for a webhook's (AbleMath's own, in the access log).
 */
export async function syncSubscription(
  db: D1Database,
  { stripe }: Billing,
  subscriptionId: string,
  userId: string | null,
  now: number,
): Promise<D1PreparedStatement[]> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const known = await db
    .prepare("SELECT id, organization_id, starts_on, ends_on, ended_at FROM licenses WHERE stripe_subscription = ?1")
    .bind(sub.id)
    .first<{ id: string; organization_id: string; starts_on: string; ends_on: string; ended_at: number | null }>();
  // Only one that was made at checkout here (it names its space), or that has a license already.
  const named = known?.organization_id ?? sub.metadata?.organization;
  if (!named || sub.items.data.length === 0) return [];
  const owner = await db
    .prepare(
      `SELECT m.user_id FROM organizations o JOIN organization_members m ON m.organization_id = o.id
         AND m.is_admin = 1 AND m.removed_at IS NULL
       WHERE o.id = ?1 AND o.kind = 'individual' ORDER BY m.created_at, m.user_id LIMIT 1`,
    )
    .bind(named)
    .first<string>("user_id");
  // The space is gone: cancelLeftSubscriptions stops the charging.
  if (!owner) return [];

  const periodStart = Math.min(...sub.items.data.map((i) => i.current_period_start));
  const periodEnd = Math.max(...sub.items.data.map((i) => i.current_period_end));
  const paid = sub.status === "active" || sub.status === "trialing";
  const canceled = sub.status === "canceled";
  const endedAt = sub.ended_at ?? sub.canceled_at ?? Math.floor(now / 1000);
  // Cancelled before the period was over (a refund, or by hand at Stripe): over at once.
  const early = canceled && endedAt < periodEnd - 60;
  const until = paid
    ? periodEnd
    : canceled
      ? Math.min(endedAt, periodEnd)
      : // The new period isn't paid for: a few days' grace from its start.
        Math.min(periodStart + GRACE_DAYS * DAY_SECONDS, periodEnd);
  const day = todayFor(until * 1000);
  const customer = idOf(sub.customer);

  if (!known) {
    if (!paid) return [];
    const id = newId();
    const starts = todayFor(sub.start_date * 1000);
    return [
      db
        .prepare(
          `INSERT INTO licenses (id, organization_id, starts_on, ends_on, made_by, made_at, note, tier, source,
             stripe_customer, stripe_subscription)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, '', 'educator', 'stripe', ?7, ?8
           WHERE NOT EXISTS (SELECT 1 FROM licenses WHERE stripe_subscription = ?8)`,
        )
        .bind(id, named, starts < day ? starts : day, day, owner, now, customer, sub.id),
      logLicense(db, "license_on", id, userId, now),
    ];
  }
  if (known.ended_at !== null) return [];
  // A cancellation never gives more days than there were.
  let ends = canceled && known.ends_on < day ? known.ends_on : day;
  if (ends < known.starts_on) ends = known.starts_on;
  if (ends === known.ends_on && !early) return [];
  return [
    logLicense(db, early ? "license_end" : "license_change", known.id, userId, now),
    db
      .prepare(
        `UPDATE licenses SET ends_on = ?2, ended_at = ?3, stripe_customer = ?4
         WHERE id = ?1 AND ended_at IS NULL`,
      )
      .bind(known.id, ends, early ? endedAt * 1000 : null, customer),
  ];
}

/**
 * Cancels the subscription now and gives back the unused part, worked out by Stripe's own proration. True if money
 * went back. Safe to run again after a failure: one payment is refunded once.
 */
export async function cancelAndRefund({ stripe }: Billing, subscriptionId: string): Promise<boolean> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice.payments"] });
  const invoice = typeof sub.latest_invoice === "string" ? null : sub.latest_invoice;
  const payment =
    invoice?.status === "paid"
      ? invoice.payments?.data.find((p) => p.status === "paid" && p.payment.payment_intent)
      : undefined;
  let refunded = false;
  if (invoice && payment) {
    const intent = idOf(payment.payment.payment_intent!);
    const earlier = await stripe.refunds.list({ payment_intent: intent, limit: 1 });
    refunded = earlier.data.length > 0;
    if (!refunded) {
      const preview = await stripe.invoices.createPreview({
        customer: idOf(sub.customer),
        subscription: sub.id,
        subscription_details: { cancel_now: true, proration_behavior: "create_prorations" },
      });
      const amount = Math.min(-preview.total, invoice.amount_paid);
      if (amount > 0) {
        await stripe.refunds.create(
          { payment_intent: intent, amount },
          { idempotencyKey: `refund-${invoice.id ?? intent}` },
        );
        refunded = true;
      }
    }
  }
  await stripe.subscriptions.cancel(sub.id);
  return refunded;
}

/**
 * Stops the charging for spaces that are gone or that nobody runs any more (an account deleted by its owner or by the
 * daily run). One that fails is tried again the next day.
 */
export async function cancelLeftSubscriptions(env: Env, limit = 20): Promise<void> {
  const billing = billingOf(env);
  if (!billing) return;
  const { results } = await env.DB.prepare(
    `SELECT b.organization_id, b.customer FROM billing_customers b WHERE NOT EXISTS
       (SELECT 1 FROM organization_members m WHERE m.organization_id = b.organization_id AND m.is_admin = 1
         AND m.removed_at IS NULL) LIMIT ?1`,
  )
    .bind(limit)
    .all<{ organization_id: string; customer: string }>();
  for (const row of results) {
    try {
      for (const sub of await subscriptionsOf(billing, row.customer)) await billing.stripe.subscriptions.cancel(sub.id);
      await env.DB.prepare("DELETE FROM billing_customers WHERE organization_id = ?1").bind(row.organization_id).run();
    } catch (error) {
      console.log({ event: "billing_cancel_failed", error: error instanceof Error ? error.constructor.name : "other" });
    }
  }
}
