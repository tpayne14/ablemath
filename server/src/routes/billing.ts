/**
 * Paying for Individual Educator (billing.ts). All of it answers 404 while billing is off. Nothing in a request says
 * whose space it is: it is always the signed-in user's own, which only they run.
 */
import Stripe from "stripe";
import { parseCheckoutRequest, parseRefundRequest } from "../../../shared/billing";
import { todayFor } from "../access/dates";
import { ApiError, json, type Route, type RouteContext } from "../app";
import {
  billingOf,
  cancelAndRefund,
  subscriptionOf,
  subscriptionsOf,
  syncSubscription,
  type Billing,
} from "../billing";
import { requireUser } from "../http";
import { ownSpace } from "./classes";

/** Stripe's events are small, but larger than our own requests can be. */
const EVENT_MAX_BYTES = 256 * 1024;

function on({ env }: RouteContext): Billing {
  const billing = billingOf(env);
  if (!billing) throw new ApiError("not_found");
  return billing;
}

/** The signed-in user's own space and its Stripe customer, if it has them. */
function mine(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT o.id, b.customer FROM organizations o JOIN organization_members m ON m.organization_id = o.id
         AND m.user_id = ?1 AND m.is_admin = 1 AND m.removed_at IS NULL
       LEFT JOIN billing_customers b ON b.organization_id = o.id
       WHERE o.kind = 'individual' ORDER BY b.customer IS NULL, o.created_at, o.id LIMIT 1`,
    )
    .bind(userId)
    .first<{ id: string; customer: string | null }>();
}

async function user(context: RouteContext): Promise<string> {
  const userId = await requireUser(context);
  const { success } = await context.env.SIGN_IN_LIMIT.limit({ key: `billing:${userId}` });
  if (!success) throw new ApiError("rate_limited");
  return userId;
}

export const billingRoutes: readonly Route[] = [
  {
    // Stripe's Checkout page for a new subscription of one's own space, made now if there is none.
    method: "POST",
    path: "/api/billing/checkout",
    worksUnlicensed: true,
    async handler(context) {
      const billing = on(context);
      const userId = await user(context);
      const { plan, confirmAdult } = parseCheckoutRequest(context.body);
      const { env, now, url } = context;
      const db = env.DB;
      const said = await db
        .prepare(
          `SELECT 1 AS found FROM users u WHERE u.id = ?1 AND (u.adult_confirmed_at IS NOT NULL
             OR EXISTS (SELECT 1 FROM trials t WHERE t.user_id = u.id))`,
        )
        .bind(userId)
        .first();
      if (!said && !confirmAdult) throw new ApiError("bad_request", "confirm-adult");
      // Refused (not_found) for an account that may not have a space: a student's, under 13 for all we know.
      await ownSpace(context, userId, true);
      if (!said) {
        await db.prepare("UPDATE users SET adult_confirmed_at = ?2 WHERE id = ?1").bind(userId, now).run();
      }
      const space = (await mine(db, userId))!;
      let customer = space.customer;
      if (!customer) {
        const made = await billing.stripe.customers.create(
          { metadata: { organization: space.id } },
          { idempotencyKey: `customer-${space.id}` },
        );
        await db
          .prepare("INSERT OR IGNORE INTO billing_customers (organization_id, customer) VALUES (?1, ?2)")
          .bind(space.id, made.id)
          .run();
        customer = (await mine(db, userId))!.customer!;
      }
      // Never a second one beside the first: the portal is where that one is changed.
      if ((await subscriptionsOf(billing, customer)).some((s) => s.status !== "incomplete"))
        throw new ApiError("conflict");
      const session = await billing.stripe.checkout.sessions.create({
        mode: "subscription",
        customer,
        client_reference_id: space.id,
        line_items: [{ price: billing.prices[plan], quantity: 1 }],
        subscription_data: { metadata: { organization: space.id } },
        success_url: `${url.origin}/class?billing=done`,
        cancel_url: `${url.origin}/class`,
      });
      return json({ url: session.url });
    },
  },
  {
    // Stripe's customer portal: cancel, card, receipts.
    method: "POST",
    path: "/api/billing/portal",
    worksUnlicensed: true,
    async handler(context) {
      const billing = on(context);
      const userId = await user(context);
      const space = await mine(context.env.DB, userId);
      if (!space?.customer) throw new ApiError("not_found");
      const session = await billing.stripe.billingPortal.sessions.create({
        customer: space.customer,
        return_url: `${context.url.origin}/class`,
      });
      return json({ url: session.url });
    },
  },
  {
    // After one's classes have moved into a school: cancel now, and the unused part goes back.
    method: "POST",
    path: "/api/billing/refund-unused",
    worksUnlicensed: true,
    async handler(context) {
      const billing = on(context);
      const userId = await user(context);
      parseRefundRequest(context.body);
      const { env, now } = context;
      const db = env.DB;
      const space = await mine(db, userId);
      if (!space?.customer) throw new ApiError("not_found");
      // A class was moved out, and none of one's own is still open.
      const allowed = await db
        .prepare(
          `SELECT 1 AS found WHERE EXISTS (SELECT 1 FROM access_log WHERE organization_id = ?1
               AND action = 'class_move')
             AND NOT EXISTS (SELECT 1 FROM classes WHERE organization_id = ?1 AND status = 'active'
               AND delete_on >= ?2 AND (ends_on IS NULL OR ends_on >= ?2))`,
        )
        .bind(space.id, todayFor(now))
        .first();
      if (!allowed) throw new ApiError("conflict");
      const subscriptions = await subscriptionsOf(billing, space.customer);
      if (subscriptions.length === 0) throw new ApiError("not_found");
      let refunded = false;
      for (const { id } of subscriptions) {
        refunded = (await cancelAndRefund(billing, id)) || refunded;
        const changes = await syncSubscription(db, billing, id, userId, now);
        if (changes.length) await db.batch(changes);
      }
      return json({ refunded });
    },
  },
  {
    // From Stripe's servers: no Origin and no session. Only its signature says who sent it.
    method: "POST",
    path: "/api/stripe/webhook",
    worksUnlicensed: true,
    webhook: true,
    maxBodyBytes: EVENT_MAX_BYTES,
    async handler(context) {
      const billing = on(context);
      const { env, now, request } = context;
      let event: Stripe.Event;
      try {
        event = await billing.stripe.webhooks.constructEventAsync(
          new TextDecoder().decode(context.body as Uint8Array),
          request.headers.get("Stripe-Signature") ?? "",
          billing.webhookSecret,
          undefined,
          Stripe.createSubtleCryptoProvider(),
        );
      } catch {
        throw new ApiError("bad_request");
      }
      const subscription = subscriptionOf(event);
      if (!subscription) return json({ status: "ok" });
      const db = env.DB;
      const seen = await db.prepare("SELECT 1 AS found FROM stripe_events WHERE id = ?1").bind(event.id).first();
      if (seen) return json({ status: "ok" });
      // Noted in the same batch as the change, so one that failed is taken again when Stripe retries.
      await db.batch([
        ...(await syncSubscription(db, billing, subscription, null, now)),
        db.prepare("INSERT OR IGNORE INTO stripe_events (id, received_at) VALUES (?1, ?2)").bind(event.id, now),
      ]);
      return json({ status: "ok" });
    },
  },
];
