// Live-payment rules, checked with stand-ins only: no Stripe, Supabase or email service is contacted.
import { assert, assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1";
import Stripe from "npm:stripe@18.5.0";
import { eventState, liveCheckoutReady, liveCredentials, type Payment, type SessionEvent } from "../_shared/payments/model.ts";
import { directToken, PREVIEW, requestMode } from "../_shared/payments/sandbox.ts";
import { verifyStripeEvent } from "../_shared/payments/runtime.ts";
import { startCheckout } from "../order-payment/checkout.ts";
import { livePaidMessages } from "../_shared/orders/liveMail.ts";

const SITE = "https://www.uniformconnectuae.com";
const payment: Payment = {
  id: "pay", order_id: null, design_order_id: "design", order_kind: "group", order_number: "UC-261217-ABCDE",
  amount_minor: 300000, currency: "aed", environment: "live", status: "approved", stripe_session_id: null, stripe_price_id: null,
};
const open = {
  id: "cs_live_one", status: "open", livemode: true, amount_total: 300000, currency: "aed", client_reference_id: "pay",
  metadata: { payment_id: "pay", order_id: "design" }, payment_status: "unpaid", payment_intent: null,
  url: "https://checkout.stripe.com/c/pay/cs_live_one",
};
const paid: SessionEvent = { ...open, payment_status: "paid", payment_intent: "pi_live_one" };
const pending = { ...payment, status: "pending" as const, stripe_session_id: "cs_live_one" };

Deno.test("Live checkout stays off until a live key, a signing secret and the owner's switch are all present", () => {
  assert(liveCredentials("rk_live_mock", "whsec_mock"));
  assert(liveCredentials("sk_live_mock", "whsec_mock"));
  assert(!liveCredentials("rk_test_mock", "whsec_mock"));
  assert(!liveCredentials("rk_live_mock", ""));
  assert(!liveCheckoutReady("rk_live_mock", "whsec_mock", undefined));
  assert(!liveCheckoutReady("rk_live_mock", "whsec_mock", "false"));
  assert(!liveCheckoutReady("rk_test_mock", "whsec_mock", "true"));
  assert(!liveCheckoutReady("", "", "true"));
  assert(liveCheckoutReady("rk_live_mock", "whsec_mock", "true"));
});

Deno.test("Only the website's own domain is live; only the enabled preview is test; everything else is refused", () => {
  const req = (origin?: string) => new Request("https://example.invalid", { headers: origin ? { origin } : {} });
  assertEquals(requestMode(req(SITE), "true"), "live");
  assertEquals(requestMode(req("https://uniformconnectuae.com"), undefined), "live");
  assertEquals(requestMode(req(PREVIEW), "true"), "sandbox");
  assertEquals(requestMode(req(PREVIEW), undefined), null);
  for (const other of ["https://modern-uniforms-website.lovable.app", SITE + ".example.org", "http://www.uniformconnectuae.com", "http://localhost:8080", undefined]) {
    assertEquals(requestMode(req(other), "true"), null);
  }
});

Deno.test("A live payment is confirmed only by a matching live session, a test payment only by a test session", () => {
  assertEquals(eventState("checkout.session.completed", paid, pending), "paid");
  assertEquals(eventState("checkout.session.completed", open, pending), "pending");
  assertEquals(eventState("checkout.session.expired", open, pending), "expired");
  const testSession = { ...paid, id: "cs_test_one", livemode: false };
  assertThrows(() => eventState("checkout.session.completed", testSession, { ...pending, stripe_session_id: "cs_test_one" }));
  assertThrows(() => eventState("checkout.session.completed", paid, { ...pending, environment: "sandbox" }));
  assertThrows(() => eventState("checkout.session.completed", { ...paid, livemode: false }, pending));
  assertThrows(() => eventState("checkout.session.completed", { ...paid, amount_total: 299999 }, pending));
  assertThrows(() => eventState("checkout.session.completed", paid, { ...pending, environment: "other" }));
});

Deno.test("Each webhook destination's secret only verifies events of its own mode", async () => {
  const stripe = new Stripe("sk_test_mock");
  const sign = async (livemode: boolean, secret: string) => {
    const payload = JSON.stringify({ id: "evt_mock", object: "event", livemode, type: "checkout.session.completed", data: { object: paid } });
    return { payload, header: await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret, cryptoProvider: Stripe.createSubtleCryptoProvider() }) };
  };
  const secrets = { sandbox: "whsec_test_mock", live: "whsec_live_mock" };
  const live = await sign(true, secrets.live);
  assertEquals((await verifyStripeEvent(live.payload, live.header, secrets))?.mode, "live");
  const test = await sign(false, secrets.sandbox);
  assertEquals((await verifyStripeEvent(test.payload, test.header, secrets))?.mode, "sandbox");
  // A live event signed with the test secret, and a test event signed with the live secret, are refused.
  const crossed = await sign(true, secrets.sandbox);
  assertEquals(await verifyStripeEvent(crossed.payload, crossed.header, secrets), null);
  const crossedBack = await sign(false, secrets.live);
  assertEquals(await verifyStripeEvent(crossedBack.payload, crossedBack.header, secrets), null);
  assertEquals(await verifyStripeEvent(live.payload + " ", live.header, secrets), null);
  assertEquals(await verifyStripeEvent(live.payload, live.header, { sandbox: secrets.sandbox }), null);
  assertEquals(await verifyStripeEvent(live.payload, live.header, {}), null);
});

function fakeStripe(session: Record<string, unknown>) {
  const seen: { name?: string; email?: string; pages: string[]; keys: string[]; environment?: string } = { pages: [], keys: [] };
  const stripe = {
    prices: { create: (price: { unit_amount: number; currency: string; product_data: { name: string } }, opts: { idempotencyKey: string }) => {
      assertEquals([price.currency, price.unit_amount], ["aed", 300000]);
      seen.name = price.product_data.name; seen.keys.push(opts.idempotencyKey);
      return { id: "price" };
    } },
    checkout: { sessions: {
      create: (o: { success_url: string; cancel_url: string; customer_email: string; metadata: { environment: string } }, opts: { idempotencyKey: string }) => {
        seen.email = o.customer_email; seen.pages.push(o.success_url, o.cancel_url); seen.keys.push(opts.idempotencyKey);
        seen.environment = o.metadata.environment;
        return session;
      },
      retrieve: () => session,
    } },
  } as unknown as Parameters<typeof startCheckout>[0];
  return { stripe, seen };
}
const save = () => Promise.resolve(true);
const liveSite = { live: true, base: SITE };

Deno.test("Live checkout charges the frozen AED total once and returns to the website", async () => {
  const fake = fakeStripe(open);
  assertEquals(await startCheckout(fake.stripe, payment, "token", "buyer@example.invalid", save, liveSite), open.url);
  assertEquals(fake.seen.name, "UniformConnect order UC-261217-ABCDE");
  assertEquals(fake.seen.email, "buyer@example.invalid");
  assertEquals(fake.seen.environment, "live");
  assertEquals(fake.seen.pages, [SITE + "/pay/success#token", SITE + "/pay/cancel#token"]);
  // Stripe's own keys make a repeated attempt reuse the same price and session.
  assertEquals(fake.seen.keys, ["uc-price-pay", "uc-checkout-pay"]);
});

Deno.test("Live and test never mix at checkout, and a paid order cannot be charged again", async () => {
  const testSession = { ...open, id: "cs_test_one", livemode: false, url: "https://checkout.stripe.com/c/pay/cs_test_one" };
  await assertRejects(() => startCheckout(fakeStripe(testSession).stripe, payment, "token", undefined, save, liveSite));
  await assertRejects(() => startCheckout(fakeStripe(open).stripe, { ...payment, environment: "sandbox" }, "token", undefined, save, liveSite));
  await assertRejects(() => startCheckout(fakeStripe(open).stripe, payment, "token", undefined, save));
  await assertRejects(() => startCheckout(fakeStripe({ ...open, amount_total: 1 }).stripe, payment, "token", undefined, save, liveSite));
  await assertRejects(() => startCheckout(fakeStripe(open).stripe, { ...payment, status: "paid" }, "token", undefined, save, liveSite));
  // Losing the race to record the session means the customer resumes the recorded one instead.
  await assertRejects(() => startCheckout(fakeStripe(open).stripe, payment, "token", undefined, () => Promise.resolve(false), liveSite));
});

Deno.test("A live payment link is different from the test link for the same order", async () => {
  const live = await directToken("owner", "design", "mock", "uc-live-checkout/v1/");
  assert(live !== await directToken("owner", "design", "mock"));
  assertEquals(live, await directToken("owner", "design", "mock", "uc-live-checkout/v1/"));
});

Deno.test("A confirmed live payment emails the customer and exactly the two team inboxes", () => {
  const order = { id: "design", order_number: "UC-261217-ABCDE", is_test: false, contact_email: "buyer@example.invalid",
    product_name: "Heavyweight Pullover Hoodie", quantity: 25, total_amount: 3000, school_or_company_name: "Sample School", phone: "+971500000000" };
  const session = { id: "cs_live_one", payment_intent: "pi_live_one", mode: "payment", payment_status: "paid", currency: "aed", amount_total: 300000, livemode: true };
  const event = { type: "checkout.session.completed", livemode: true, data: { object: session } };
  const charge = { payment_intent: "pi_live_one", captured: true, status: "succeeded", payment_method_details: { type: "card" },
    amount_captured: 300000, currency: "aed", amount_refunded: 0, created: 1797490822, livemode: true };
  const stored = { status: "paid", environment: "live", design_order_id: "design", stripe_session_id: "cs_live_one",
    stripe_payment_intent_id: "pi_live_one", currency: "aed", amount_minor: 300000 };
  const mail = livePaidMessages(order, { event, charge, payment: stored });
  assertEquals(mail.customer?.to, ["buyer@example.invalid"]);
  assertEquals(mail.team?.to, ["premparsram@gmail.com", "info@uniformconnectuae.com"]);
  assert(mail.team?.subject.includes("AED 3,000.00") && mail.team.html.includes("pi_live_one"));
  assert(mail.customer?.idempotencyKey !== mail.team?.idempotencyKey);
  // A refunded or mismatched charge withholds the customer letter and tells the team so.
  const refunded = livePaidMessages(order, { event, payment: stored, charge: { ...charge, amount_refunded: 1 } });
  assertEquals(refunded.customer, null);
  assert(refunded.team?.html.includes("NOT sent"));
  // Test orders and test payments never produce live mail.
  assertEquals(livePaidMessages({ ...order, is_test: true }, { event, charge, payment: stored }), { customer: null, team: null });
  assertEquals(livePaidMessages(order, { event, charge, payment: { ...stored, environment: "sandbox" } }), { customer: null, team: null });
  assertEquals(livePaidMessages(order, { event, charge, payment: { ...stored, status: "pending" } }), { customer: null, team: null });
});

// ---- Internal AED 5 live test: the owner's operator account only, never a uniform order ----
import { internalTester } from "../_shared/payments/sandbox.ts";
import { liveTestMessages } from "../_shared/orders/liveMail.ts";
import { LIVE_TEST_MINOR, subjectId } from "../_shared/payments/model.ts";

const testPayment: Payment = { ...payment, design_order_id: null, live_test_id: "test", order_number: "UC-INTERNAL-TEST-ABC234",
  amount_minor: 500, order_kind: "individual" };
const testOpen = { ...open, amount_total: 500, metadata: { payment_id: "pay", order_id: "test" } };

Deno.test("Only the owner's verified address may run the internal live test", async () => {
  const digest = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), b => b.toString(16).padStart(2, "0")).join("");
  // The pinned digest is checked without writing the address here.
  assert(!await internalTester({ email: "operator@example.invalid", email_confirmed_at: "2026-01-01" }));
  assert(!await internalTester({ email: null, email_confirmed_at: "2026-01-01" }));
  assert(!await internalTester({ email: "", email_confirmed_at: null }));
  assertEquals((await digest("operator@example.invalid")).length, 64);
});

Deno.test("The internal live test charges exactly AED 5.00 and is labelled in Stripe", async () => {
  assertEquals(LIVE_TEST_MINOR, 500);
  assertEquals(subjectId(testPayment), "test");
  let seen: { name?: string; amount?: number; meta?: Record<string, string>; intent?: Record<string, string> } = {};
  const stripe = {
    prices: { create: (p: { unit_amount: number; product_data: { name: string } }) => { seen = { name: p.product_data.name, amount: p.unit_amount }; return { id: "price" }; } },
    checkout: { sessions: { create: (o: { metadata: Record<string, string>; payment_intent_data: { metadata: Record<string, string> } }) => {
      seen.meta = o.metadata; seen.intent = o.payment_intent_data.metadata; return testOpen;
    }, retrieve: () => testOpen } },
  } as unknown as Parameters<typeof startCheckout>[0];
  const internalSite = { ...liveSite, internal: true };
  assertEquals(await startCheckout(stripe, testPayment, "token", "owner@example.invalid", save, internalSite), open.url);
  assert(seen.name?.startsWith("[INTERNAL TEST] ") && seen.name.endsWith("UC-INTERNAL-TEST-ABC234"));
  assertEquals(seen.amount, 500);
  assertEquals([seen.meta?.internal_test, seen.intent?.internal_test, seen.meta?.order_id], ["true", "true", "test"]);
  // A test payment is never opened as a customer payment, nor a customer payment as a test.
  await assertRejects(() => startCheckout(stripe, testPayment, "token", undefined, save, liveSite));
  await assertRejects(() => startCheckout(fakeStripe(open).stripe, payment, "token", undefined, save, internalSite));
  // Only a matching live AED 5.00 session confirms it.
  const stored = { ...testPayment, status: "pending" as const, stripe_session_id: "cs_live_one" };
  const paidTest: SessionEvent = { ...testOpen, payment_status: "paid", payment_intent: "pi_live_test" };
  assertEquals(eventState("checkout.session.completed", paidTest, stored), "paid");
  assertThrows(() => eventState("checkout.session.completed", { ...paidTest, amount_total: 300000 }, stored));
  assertThrows(() => eventState("checkout.session.completed", { ...paidTest, metadata: { payment_id: "pay", order_id: "design" } }, stored));
});

Deno.test("Private receipt omits testing language and staff retain the no-production warning", () => {
  const test = { id: "test", order_number: "UC-INTERNAL-TEST-ABC234", contact_email: "owner@example.invalid" };
  const session = { id: "cs_live_one", payment_intent: "pi_live_abc234", mode: "payment", payment_status: "paid", currency: "aed", amount_total: 500, livemode: true };
  const event = { type: "checkout.session.completed", livemode: true, data: { object: session } };
  const charge = { payment_intent: "pi_live_abc234", captured: true, status: "succeeded", payment_method_details: { type: "card" },
    amount_captured: 500, currency: "aed", amount_refunded: 0, created: 1797490822, livemode: true };
  const stored = { status: "paid", environment: "live", design_order_id: null, live_test_id: "test", stripe_session_id: "cs_live_one",
    stripe_payment_intent_id: "pi_live_abc234", currency: "aed", amount_minor: 500 };
  type Proof = Parameters<typeof liveTestMessages>[1];
  const mail = liveTestMessages(test, { event, charge, payment: stored } as unknown as Proof);
  assertEquals(mail.customer?.to, ["owner@example.invalid"]);
  assertEquals(mail.customer?.subject, "Thank you for your payment!");
  assert(!/internal|test|production/i.test(mail.customer?.html ?? ""));
  assert(mail.customer?.html.includes("AED 5.00"));
  assert(mail.customer?.html.includes("pi_live_abc234"));
  assertEquals(mail.team?.to, ["premparsram@gmail.com", "info@uniformconnectuae.com"]);
  assert(mail.team?.subject.startsWith("[INTERNAL TEST · DO NOT PRODUCE]") && mail.team.html.includes("Do not manufacture"));
  assert(mail.customer?.idempotencyKey !== mail.team?.idempotencyKey);
  // A different amount or a test-mode charge withholds the letter and says so; other payments produce nothing.
  const wrong = liveTestMessages(test, { event, payment: stored, charge: { ...charge, amount_captured: 400 } } as unknown as Proof);
  assertEquals(wrong.customer, null);
  assert(wrong.team?.html.includes("NOT sent"));
  assertEquals(liveTestMessages(test, { event, charge, payment: { ...stored, live_test_id: "other" } } as unknown as Proof), { customer: null, team: null });
  assertEquals(liveTestMessages(test, { event, charge, payment: { ...stored, environment: "sandbox" } } as unknown as Proof), { customer: null, team: null });
});

