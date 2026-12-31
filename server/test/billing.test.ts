// Payment through Stripe (docs/tiers-plan.md, step T4), on the deployed bundle. Stripe is made up here: nothing reaches
// the real service, and webhooks are signed with the library's own test helper. Every id and name is made up.
import Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { APPROVAL_VERSION } from "../../shared/classes";
import { parseErrorBody } from "../../shared/api";
import { todayFor } from "../src/access/dates";
import { deleteExpired } from "../src/cleanup";
import { Browser, SITE, sessionFor, type Reply } from "./client";
import { makeClass, startSchool, type School } from "./school";

const DAY = 86_400_000;
const SECRET = "whsec_made_up";
const BINDINGS = {
  STRIPE_SECRET_KEY: "sk_test_made_up",
  STRIPE_WEBHOOK_SECRET: SECRET,
  STRIPE_PRICE_YEARLY: "price_year",
  STRIPE_PRICE_MONTHLY: "price_month",
};

interface Sub {
  id: string;
  customer: string;
  status: string;
  metadata: Record<string, string>;
  start: number;
  periodStart: number;
  periodEnd: number;
  endedAt: number | null;
}

/** What Stripe holds, and what it was asked. */
const stripe = {
  subs: new Map<string, Sub>(),
  calls: [] as { method: string; path: string; form: Record<string, string> }[],
  customers: 0,
  refunds: [] as { payment_intent: string; amount: number }[],
};

const seconds = (ms: number) => Math.floor(ms / 1000);
const day = (s: number) => todayFor(s * 1000);

const subscription = (s: Sub, expanded: boolean) => ({
  id: s.id,
  object: "subscription",
  customer: s.customer,
  status: s.status,
  metadata: s.metadata,
  start_date: s.start,
  ended_at: s.endedAt,
  canceled_at: s.endedAt,
  items: { data: [{ current_period_start: s.periodStart, current_period_end: s.periodEnd }] },
  latest_invoice: expanded
    ? {
        id: `in_${s.id}`,
        status: "paid",
        amount_paid: 6000,
        payments: { data: [{ status: "paid", payment: { type: "payment_intent", payment_intent: `pi_${s.id}` } }] },
      }
    : `in_${s.id}`,
});

async function fakeStripe(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname !== "api.stripe.com") return new Response(null, { status: 502 });
  const form = Object.fromEntries(new URLSearchParams(request.method === "POST" ? await request.text() : url.search));
  const path = url.pathname.replace("/v1/", "");
  stripe.calls.push({ method: request.method, path, form });
  const answer = (body: unknown) => Response.json(body);
  const list = (data: unknown[]) => answer({ object: "list", data, has_more: false });
  if (path === "customers") return answer({ id: `cus_${++stripe.customers}`, object: "customer" });
  if (path === "checkout/sessions") return answer({ id: "cs_1", url: "https://checkout.stripe.test/pay" });
  if (path === "billing_portal/sessions") return answer({ id: "bps_1", url: "https://billing.stripe.test/portal" });
  if (path === "invoices/create_preview") return answer({ total: -4100 });
  if (path === "refunds") {
    if (request.method === "GET") return list(stripe.refunds.filter((r) => r.payment_intent === form.payment_intent));
    stripe.refunds.push({ payment_intent: form.payment_intent!, amount: Number(form.amount) });
    return answer({ id: "re_1" });
  }
  if (path === "subscriptions")
    return list(
      [...stripe.subs.values()].filter((s) => s.customer === form.customer).map((s) => subscription(s, false)),
    );
  const found = stripe.subs.get(path.replace("subscriptions/", ""));
  if (!found) return Response.json({ error: { type: "invalid_request_error", message: "no" } }, { status: 404 });
  if (request.method === "DELETE") {
    found.status = "canceled";
    found.endedAt = seconds(Date.now());
  }
  return answer(subscription(found, Object.values(form).includes("latest_invoice.payments")));
}

let on: School;
let off: School;

beforeAll(async () => {
  on = await startSchool(BINDINGS, "server/src/index.ts", fakeStripe);
  // Three of the four: still off.
  const partly = { ...BINDINGS, STRIPE_PRICE_MONTHLY: "" };
  off = await startSchool(partly, "server/src/index.ts", fakeStripe);
});
afterAll(async () => {
  await on?.mf.dispose();
  await off?.mf.dispose();
});
beforeEach(async () => {
  await on.reset();
  await off.reset();
  await on.db.batch(["billing_customers", "stripe_events"].map((t) => on.db.prepare(`DELETE FROM ${t}`)));
  stripe.subs.clear();
  stripe.refunds = [];
  stripe.calls = [];
});

const code = (reply: Reply) => {
  const { error, reason } = parseErrorBody(reply.json);
  return [reply.status, reason ?? error.code];
};
const NOT_FOUND = [404, "not_found"];
const rows = async <T = Record<string, unknown>>(sql: string, ...bound: unknown[]) =>
  (
    await on.db
      .prepare(sql)
      .bind(...bound)
      .all<T>()
  ).results;
const licenses = () =>
  rows(
    `SELECT tier, source, starts_on, ends_on, ended_at, stripe_customer, stripe_subscription FROM licenses
     WHERE source = 'stripe'`,
  );
const actions = async () =>
  (await rows<{ action: string; actor_kind: string }>("SELECT action, actor_kind FROM access_log ORDER BY at, id"))
    .map((r) => `${r.action} ${r.actor_kind}`)
    .sort();

/** An invited teacher: in a school, with no space of their own yet. */
async function teacher(name = "tess") {
  const school = await on.organization("school");
  return { school, ...(await on.teacher(school, name)) };
}

const checkout = (browser: Browser, body: object = { plan: "yearly", confirmAdult: true }) =>
  browser.post("/api/billing/checkout", body);

async function ownSpace(userId: string) {
  const [found] = await rows<{ id: string }>(
    `SELECT o.id FROM organizations o JOIN organization_members m ON m.organization_id = o.id
     WHERE m.user_id = ?1 AND o.kind = 'individual'`,
    userId,
  );
  return found!.id;
}

/** As Stripe would hold it once the checkout is paid. */
function paid(space: string, more: Partial<Sub> = {}): Sub {
  const sub: Sub = {
    id: "sub_1",
    customer: `cus_${stripe.customers}`,
    status: "active",
    metadata: { organization: space },
    start: seconds(Date.now()),
    periodStart: seconds(Date.now()),
    periodEnd: seconds(Date.now() + 30 * DAY),
    endedAt: null,
    ...more,
  };
  stripe.subs.set(sub.id, sub);
  return sub;
}

let events = 0;

async function webhook(type: string, object: unknown, { id = `evt_${++events}`, secret = SECRET, tamper = "" } = {}) {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const signature = new Stripe("sk_test_made_up").webhooks.generateTestHeaderString({ payload, secret });
  // As Stripe's servers send it: no Origin, no cookie.
  const reply = await on.mf.dispatchFetch(`${SITE}/api/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", "Stripe-Signature": signature },
    body: payload + tamper,
  });
  return reply.status;
}

const updated = (sub: Sub, id?: string) => webhook("customer.subscription.updated", { id: sub.id }, { id });

async function subscribed() {
  const tess = await teacher();
  expect((await checkout(tess.browser)).status).toBe(200);
  const space = await ownSpace(tess.id);
  const sub = paid(space);
  expect(await webhook("checkout.session.completed", { id: "cs_1", subscription: sub.id })).toBe(200);
  return { tess, space, sub };
}

describe("while billing is off", () => {
  it("answers 404 and says nothing of paying", async () => {
    const tess = await off.teacher(await off.organization(), "tess");
    for (const [path, body] of [
      ["/api/billing/checkout", { plan: "yearly", confirmAdult: true }],
      ["/api/billing/portal", {}],
      ["/api/billing/refund-unused", { confirm: true }],
      ["/api/stripe/webhook", {}],
    ] as const)
      expect(code(await tess.browser.post(path, body)), path).toEqual(NOT_FOUND);
    expect((await tess.browser.get("/api/auth/providers")).json).not.toHaveProperty("billing");
    const there = await new Browser(on.mf).get("/api/auth/providers");
    expect(there.json).toMatchObject({ billing: true });
    expect(stripe.calls).toEqual([]);
  });
});

describe("checkout and the portal", () => {
  it("is for a signed-in adult, and only ever their own space", async () => {
    expect(code(await checkout(new Browser(on.mf)))).toEqual([401, "signed_out"]);
    const tess = await teacher();
    expect(code(await checkout(tess.browser, { plan: "weekly", confirmAdult: true }))).toEqual([400, "bad_request"]);
    expect(code(await checkout(tess.browser, { plan: "yearly" }))).toEqual([400, "confirm-adult"]);
    expect(await rows("SELECT 1 FROM organizations WHERE kind = 'individual'")).toEqual([]);

    // An account that was never asked its age and belongs nowhere, as a student's may.
    await on.db
      .prepare(
        "INSERT INTO users (id, provider, subject, email, name, created_at) VALUES ('kidkidkidkidkidkidkid1', 'google', 'k', 'k@example.test', 'Kit', 0)",
      )
      .run();
    expect(code(await checkout(await sessionFor(on.mf, on.db, { userId: "kidkidkidkidkidkidkid1" })))).toEqual(
      NOT_FOUND,
    );
    expect(stripe.calls).toEqual([]);

    const reply = await checkout(tess.browser);
    expect(reply.json).toEqual({ url: "https://checkout.stripe.test/pay" });
    const space = await ownSpace(tess.id);
    expect(stripe.calls.at(-1)!.form).toMatchObject({
      mode: "subscription",
      client_reference_id: space,
      customer: `cus_${stripe.customers}`,
      "line_items[0][price]": "price_year",
      "subscription_data[metadata][organization]": space,
      success_url: `${SITE}/class?billing=done`,
    });
    // Neither a name nor an address goes to Stripe from us.
    expect(JSON.stringify(stripe.calls)).not.toContain(tess.email);
    // The trial isn't used up by looking at the price, and the confirmation is remembered.
    expect(await rows("SELECT 1 FROM trials")).toEqual([]);
    const made = stripe.customers;
    expect((await checkout(tess.browser, { plan: "monthly" })).status).toBe(200);
    expect(stripe.customers).toBe(made);
    expect(stripe.calls.at(-1)!.form["line_items[0][price]"]).toBe("price_month");

    // A school's admin is not the owner of her space: their own portal has nothing in it.
    const ada = await on.teacher(tess.school, "ada", { admin: true });
    expect(code(await ada.browser.post("/api/billing/portal"))).toEqual(NOT_FOUND);
    expect((await tess.browser.post("/api/billing/portal")).json).toEqual({
      url: "https://billing.stripe.test/portal",
    });
    expect(stripe.calls.at(-1)!.form.customer).toBe(`cus_${stripe.customers}`);
  });

  it("never starts a second subscription beside the first", async () => {
    const { tess } = await subscribed();
    expect(code(await checkout(tess.browser))).toEqual([409, "conflict"]);
  });
});

describe("the webhook", () => {
  it("refuses what Stripe didn't sign", async () => {
    const object = { id: "sub_1" };
    expect(await webhook("customer.subscription.updated", object, { secret: "whsec_other" })).toBe(400);
    expect(await webhook("customer.subscription.updated", object, { tamper: " " })).toBe(400);
    const unsigned = await on.mf.dispatchFetch(`${SITE}/api/stripe/webhook`, { method: "POST", body: "{}" });
    expect(unsigned.status).toBe(400);
    expect(await rows("SELECT 1 FROM stripe_events")).toEqual([]);
    expect(stripe.calls).toEqual([]);
  });

  it("starts, extends and ends the license, once for each event", async () => {
    const { space, sub } = await subscribed();
    const license = {
      tier: "educator",
      source: "stripe",
      starts_on: day(sub.start),
      ends_on: day(sub.periodEnd),
      ended_at: null,
      stripe_customer: sub.customer,
      stripe_subscription: sub.id,
    };
    expect(await licenses()).toEqual([license]);
    // The same news under other names changes nothing and logs nothing.
    expect(await webhook("invoice.paid", { parent: { subscription_details: { subscription: sub.id } } })).toBe(200);
    expect(await webhook("invoice.paid", { subscription: sub.id })).toBe(200);
    expect(await licenses()).toEqual([license]);
    expect(await actions()).toEqual(["license_on system"]);

    // Renewed. The same event sent again is not acted on: Stripe isn't even asked.
    sub.periodStart = sub.periodEnd;
    sub.periodEnd += 30 * 86_400;
    expect(await updated(sub, "evt_renewed")).toBe(200);
    expect(await licenses()).toEqual([{ ...license, ends_on: day(sub.periodEnd) }]);
    const asked = stripe.calls.length;
    expect(await updated(sub, "evt_renewed")).toBe(200);
    expect(stripe.calls.length).toBe(asked);
    expect(await actions()).toEqual(["license_change system", "license_on system"]);

    // The renewal's card fails: a week's grace from the start of the unpaid period.
    sub.status = "past_due";
    expect(await updated(sub)).toBe(200);
    expect(await licenses()).toEqual([{ ...license, ends_on: day(sub.periodStart + 7 * 86_400) }]);

    // Given up on, weeks later: no days come back.
    sub.status = "canceled";
    sub.endedAt = sub.periodStart + 21 * 86_400;
    expect(await webhook("customer.subscription.deleted", { id: sub.id })).toBe(200);
    const [ended] = await licenses();
    expect(ended).toMatchObject({ ends_on: day(sub.periodStart + 7 * 86_400), ended_at: sub.endedAt * 1000 });
    expect(await rows("SELECT 1 FROM licenses WHERE organization_id = ?1", space)).toHaveLength(1);

    await deleteExpired(on.db, Date.now() + 31 * DAY);
    expect(await rows("SELECT 1 FROM stripe_events")).toEqual([]);
  });

  it("lets a cancellation run to the end of the period", async () => {
    const { sub } = await subscribed();
    sub.status = "canceled";
    sub.endedAt = sub.periodEnd;
    expect(await webhook("customer.subscription.deleted", { id: sub.id })).toBe(200);
    expect(await licenses()).toMatchObject([{ ends_on: day(sub.periodEnd), ended_at: null }]);
  });

  it("ignores what wasn't bought here, and what was never paid", async () => {
    const tess = await teacher();
    await checkout(tess.browser);
    const space = await ownSpace(tess.id);
    paid(space, { id: "sub_other", metadata: {} });
    paid(space, { id: "sub_unpaid", status: "incomplete" });
    for (const id of ["sub_other", "sub_unpaid"])
      expect(await webhook("customer.subscription.updated", { id })).toBe(200);
    expect(await webhook("customer.created", { id: "cus_x" })).toBe(200);
    expect(await licenses()).toEqual([]);
  });
});

describe("a refund", () => {
  it("is for a teacher whose classes have moved into a school, and no one else", async () => {
    const { tess, space, sub } = await subscribed();
    const refund = (body: object = { confirm: true }) => tess.browser.post("/api/billing/refund-unused", body);
    expect(code(await refund({}))).toEqual([400, "bad_request"]);
    // No class was ever moved.
    expect(code(await refund())).toEqual([409, "conflict"]);
    expect(
      (await tess.browser.post(`/api/organizations/${space}/approval`, { version: APPROVAL_VERSION })).status,
    ).toBe(200);
    const first = await makeClass(tess.browser, space, "Algebra");
    const second = await makeClass(tess.browser, space, "Geometry");
    const move = async (classId: string) =>
      (await tess.browser.post(`/api/classes/${classId}/move`, { organizationId: tess.school })).status;
    expect(await move(first.id)).toBe(200);
    // One is still their own.
    expect(code(await refund())).toEqual([409, "conflict"]);
    expect(await move(second.id)).toBe(200);
    expect(stripe.refunds).toEqual([]);

    expect((await refund()).json).toEqual({ refunded: true });
    expect(stripe.refunds).toEqual([{ payment_intent: `pi_${sub.id}`, amount: 4100 }]);
    expect(sub.status).toBe("canceled");
    const [license] = await licenses();
    expect(license!.ended_at).not.toBeNull();
    expect(await actions()).toContain("license_end staff");
    expect(code(await refund())).toEqual(NOT_FOUND);
    expect(stripe.refunds).toHaveLength(1);
  });
});

describe("an account that goes", () => {
  it("stops being charged", async () => {
    const tess = await on.teacher(await on.organization("individual"), "tess", { admin: true });
    await on.db.prepare("UPDATE users SET age13_confirmed_at = 1").run();
    expect((await checkout(tess.browser)).status).toBe(200);
    const sub = paid(await ownSpace(tess.id));
    expect((await tess.browser.send("DELETE", "/api/me")).status).toBe(200);
    expect(sub.status).toBe("canceled");
    expect(await rows("SELECT 1 FROM billing_customers")).toEqual([]);
  });
});
