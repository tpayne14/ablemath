/**
 * Paying for Individual Educator. The one place a checkout, the payment portal and a refund start from. These are
 * stand-ins that open an email until card payment (docs/tiers-plan.md, step T4) takes their place.
 */

export const SUPPORT_EMAIL = "support@ablemath.app";

export type Plan = "yearly" | "monthly";

const write = (subject: string) =>
  window.location.assign(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);

export async function startCheckout(plan: Plan, confirmAdult?: boolean): Promise<void> {
  void plan;
  void confirmAdult;
  write("Subscribe");
}

export async function openBillingPortal(): Promise<void> {
  write("Manage payment");
}

export async function refundUnused(): Promise<{ refunded: unknown }> {
  write("Refund the unused part");
  return { refunded: false };
}

export const SCHOOL_LICENSE_MAILTO = `mailto:${SUPPORT_EMAIL}?subject=School%20license`;
