/**
 * Paying for Individual Educator: the one place a checkout, the payment portal and a refund start from. Where card
 * payment is on (GET /api/auth/providers, `billing`), they go to Stripe (./checkout.ts); where it is off, the screens
 * offer `askToSubscribe`, an email, instead.
 */
import { openBillingPortal as portal, openCheckout, refundUnused as refund } from "./checkout";

export const SUPPORT_EMAIL = "support@ablemath.app";

export type Plan = "yearly" | "monthly";

const write = (subject: string) =>
  window.location.assign(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);

/** Where card payment is off: an email to subscribe. */
export async function askToSubscribe(): Promise<void> {
  write("Subscribe");
}

export async function startCheckout(plan: Plan, confirmAdult?: boolean): Promise<void> {
  await openCheckout(plan, { confirmAdult: confirmAdult ?? false });
}

export async function openBillingPortal(): Promise<void> {
  await portal();
}

export async function refundUnused(): Promise<{ refunded: unknown }> {
  return refund();
}

export const SCHOOL_LICENSE_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=School%20license`;
