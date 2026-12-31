/**
 * Paying for Individual Educator (server/README.md, "Payment"): the server makes one of Stripe's pages and the browser
 * goes there. Only where the server says billing is on (GET /api/auth/providers, `billing`).
 */
import { parseRedirect, parseRefunded, type BillingPlan } from "../../../shared/billing";
import { call } from "./api";

/** `confirmAdult`: needed from someone who never started the free trial. */
export async function openCheckout(plan: BillingPlan, { confirmAdult = false } = {}): Promise<void> {
  const { url } = await call("POST", "billing/checkout", parseRedirect, { plan, confirmAdult });
  window.location.assign(url);
}

/** Stripe's page to cancel, change the card or get receipts. */
export async function openBillingPortal(): Promise<void> {
  const { url } = await call("POST", "billing/portal", parseRedirect);
  window.location.assign(url);
}

/**
 * Cancels the subscription now and refunds the unused part, once the teacher has confirmed it and their classes have
 * moved into a school.
 */
export function refundUnused(): Promise<{ refunded: boolean }> {
  return call("POST", "billing/refund-unused", parseRefunded, { confirm: true });
}
