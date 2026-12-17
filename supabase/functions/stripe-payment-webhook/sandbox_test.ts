import { assert, assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1";
import { canRetry, directToken, isPreview, PREVIEW, routeTestOrder, testInbox } from "../_shared/payments/sandbox.ts";
import { eventState, type Payment } from "../_shared/payments/model.ts";
import { startCheckout } from "../order-payment/checkout.ts";
import { sendEmail, type EmailDeps } from "../submit-design-order/email.ts";

const base: Payment = {
  id: "pay", order_id: null, design_order_id: "design", order_kind: "group",
  order_number: "TEST-UC-1", amount_minor: 300000, currency: "aed", environment: "sandbox",
  status: "approved", stripe_session_id: null, stripe_price_id: null,
};
const session = {
  id: "cs_test_one", status: "open", livemode: false, amount_total: base.amount_minor,
  currency: "aed", client_reference_id: "pay", metadata: { payment_id: "pay", order_id: "design" },
  payment_status: "unpaid", payment_intent: null, url: "https://checkout.stripe.com/c/pay/cs_test_one",
};

function fakeStripe(overrides = {}) {
  const keys = new Set<string>();
  const pages: string[] = [];
  let retrieves = 0;
  const stripe = {
    prices: { create: (price: {unit_amount:number;currency:string}, opts: {idempotencyKey:string}) => {
      assertEquals([price.currency, price.unit_amount], ["aed", 300000]);
      keys.add(opts.idempotencyKey);
      return { id: "price" };
    } },
    checkout: { sessions: {
      create: (options: {success_url:string;cancel_url:string;customer_email:string}, opts: {idempotencyKey:string}) => {
        assertEquals(options.customer_email, "test@example.invalid");
        pages.push(options.success_url, options.cancel_url);
        keys.add(opts.idempotencyKey);
        return { ...session, ...overrides };
      },
      retrieve: () => { retrieves++; return { ...session, ...overrides }; },
    } },
  } as unknown as Parameters<typeof startCheckout>[0];
  return { stripe, keys, pages, retrieves: () => retrieves };
}

Deno.test("Only the exact enabled preview origin passes the environment gate", () => {
  const req = (origin: string) => new Request("https://example.invalid", { headers: { origin } });
  assert(isPreview(req(PREVIEW), "true"));
  assert(!isPreview(req(PREVIEW), undefined));
  for (const host of [PREVIEW + ".example.org", "https://www.uniformconnectuae.com", "null"]) {
    assert(!isPreview(req(host), "true"));
  }
});
Deno.test("Missing and unauthorized mail sinks fail closed", async () => {
  await assertRejects(() => testInbox(undefined));
  await assertRejects(() => testInbox("unapproved@example.invalid"));
});
Deno.test("Same submission recovers one token bound to its verified owner", async () => {
  const token = await directToken("a", "design", "mock");
  assertEquals(await directToken("a", "design", "mock"), token);
  assert(token !== await directToken("b", "design", "mock"));
  assert(token !== await directToken("a", "other", "mock"));
});
Deno.test("Routing preserves uploads and requires review for a customization list", () => {
  const design = { order_type: "standard", decorations: [{ kind: "upload", placement: "left-chest" }] };
  assertEquals(routeTestOrder(design, 0, 1, 25, 3000), "direct");
  assertEquals(routeTestOrder({ ...design, order_type: "customized" }, 25, 1, 25, 3000), "review");
  assertEquals(routeTestOrder(design, 0, 1, 10000, 1200000), "review");
  assertThrows(() => routeTestOrder(design, 0, 0, 25, 3000));
  assertThrows(() => routeTestOrder(design, 25, 1, 25, 3000));
  assertThrows(() => routeTestOrder({ ...design, order_type: "customized" }, 1, 1, 25, 3000));
  assertThrows(() => routeTestOrder({ ...design, decorations: [{kind:"other"}] }, 0, 0, 25, 3000));
});
Deno.test("Concurrent attempts share price and session keys, and only the recorded session is returned", async () => {
  const fake = fakeStripe();
  let saved = false;
  const remember = (id: string) => {
    assertEquals(id, session.id);
    const won = !saved;
    saved = true;
    return Promise.resolve(won);
  };
  const attempts = await Promise.allSettled([1,2].map(() => startCheckout(fake.stripe, base, "token", "test@example.invalid", remember)));
  assertEquals(attempts.filter(a => a.status === "fulfilled").length, 1);
  assertEquals([...fake.keys], ["uc-price-pay", "uc-checkout-pay"]);
  assertEquals(fake.pages.slice(0,2), [PREVIEW + "/pay/success#token", PREVIEW + "/pay/cancel#token"]);
});
Deno.test("Cancel or card decline leaves the open checkout reusable without a new session", async () => {
  const fake = fakeStripe();
  const pending = { ...base, status: "pending" as const, stripe_session_id: session.id };
  for (let i=0; i<2; i++) {
    assertEquals(await startCheckout(fake.stripe, pending, "token", "test@example.invalid", () => Promise.resolve(false)), session.url);
  }
  assertEquals(fake.retrieves(), 2);
  assertEquals(fake.keys.size, 0);
  assertEquals(eventState("checkout.session.completed", session, pending), "pending");
  assertEquals(eventState("checkout.session.completed", { ...session, payment_status: "paid", payment_intent: "pi_mock" }, pending), "paid");
});
Deno.test("Reject live, wrong amount, invalid URL, closed sessions and already-paid orders", async () => {
  const save = () => Promise.resolve(true);
  for (const bad of [{livemode:true},{amount_total:1},{currency:"usd"},{url:"https://example.org/"},{status:"complete"}]) {
    await assertRejects(() => startCheckout(fakeStripe(bad).stripe, base, "token", "test@example.invalid", save));
  }
  await assertRejects(() => startCheckout(fakeStripe().stripe, {...base,status:"paid"}, "token", "test@example.invalid", save));
});
Deno.test("Lost Resend response retries under the same key, distinct from order acknowledgement", async () => {
  const sent = new Set<string>();
  const deps: EmailDeps = {
    env: key => key === "RESEND_API_KEY" ? "mock" : undefined,
    fetch: (_, init) => {
      const key = new Headers(init?.headers).get("Idempotency-Key");
      assert(key);
      const retry = sent.has(key);
      sent.add(key);
      return !retry && key.endsWith("/paid") ? Promise.reject(new Error("Response lost")) : Promise.resolve(new Response("{}"));
    },
  };
  const mail = (kind: string) => sendEmail({ to:["test@example.invalid"], subject:"TEST", html:"test",
    idempotencyKey: "uc-test/design/" + kind }, deps);
  assertEquals(await mail("received"), null);
  assert(await mail("paid"));
  assertEquals(await mail("paid"), null);
  assertEquals(sent.size, 2);
  const first = new Date().toISOString();
  assert(canRetry(first));
  assert(!canRetry(first, Date.parse(first) + 24 * 3600000));
});
