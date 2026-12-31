/** Paying for Individual Educator through Stripe, as it crosses the network. No amounts: the prices are Stripe's. */
import { ApiFormatError, record } from "./api";

export const BILLING_PLANS = ["yearly", "monthly"] as const;
export type BillingPlan = (typeof BILLING_PLANS)[number];

export interface CheckoutRequest {
  plan: BillingPlan;
  /** "I'm a teacher or tutor, 18 or older", for someone who hasn't said it yet. */
  confirmAdult: boolean;
}

export function parseCheckoutRequest(value: unknown): CheckoutRequest {
  const body = record(value);
  const plan = BILLING_PLANS.find((p) => p === body.plan);
  if (!plan) throw new ApiFormatError("plan is not a plan.");
  return { plan, confirmAdult: body.confirmAdult === true };
}

export function parseRefundRequest(value: unknown): void {
  if (record(value).confirm !== true) throw new ApiFormatError("confirm should be true.");
}

/** Where to send the browser: one of Stripe's pages. */
export function parseRedirect(value: unknown): { url: string } {
  const { url } = record(value);
  if (typeof url !== "string" || !url.startsWith("https://")) throw new ApiFormatError("url is not an address.");
  return { url };
}

export function parseRefunded(value: unknown): { refunded: boolean } {
  const { refunded } = record(value);
  if (typeof refunded !== "boolean") throw new ApiFormatError("refunded should be a boolean.");
  return { refunded };
}
