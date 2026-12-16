import { assertEquals, assertThrows, assertRejects, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import Stripe from 'npm:stripe@18.5.0';
import { amountMinor, requireTestKey, checkoutConfigured, hashToken, newPaymentToken, eventState, nextState, type Payment, type SessionEvent } from '../_shared/payments/model.ts';
const payment: Payment = { id: 'p1', order_id: 'o1', design_order_id: null, order_number: 'UC-1', order_kind: 'individual', amount_minor: 1200000, currency: 'aed', environment: 'sandbox', status: 'pending', stripe_session_id: 'cs_test_1', stripe_price_id: 'price_1' };
const session: SessionEvent = { id: 'cs_test_1', livemode: false, currency: 'aed', amount_total: 1200000, payment_status: 'paid', client_reference_id: 'p1', metadata: { payment_id: 'p1', order_id: 'o1' }, payment_intent: 'pi_test_1' };
Deno.test('AED minor units are exact: 100 hoodies at AED 120', () => assertEquals(amountMinor(100 * 120), 1200000));
Deno.test('Individual AED 75 has correct minor units', () => assertEquals(amountMinor('75.00'), 7500));
for (const value of [0, -10, NaN, 'bad', 1.001, 1000000]) Deno.test(`Reject invalid order amount ${value}`, () => { assertThrows(() => amountMinor(value)); });
Deno.test('Only test standard and restricted keys accepted', () => { requireTestKey('sk_test_mock'); requireTestKey('rk_test_mock'); assertThrows(() => requireTestKey('sk_live_mock')); assertThrows(() => requireTestKey('rk_live_mock')); assertThrows(() => requireTestKey('')); });
Deno.test('Checkout disabled without both test credentials', () => {
  assertEquals(checkoutConfigured('rk_test_mock', ''), false);
  assertEquals(checkoutConfigured('', 'whsec_mock'), false);
  assertEquals(checkoutConfigured('rk_live_mock', 'whsec_mock'), false);
  assertEquals(checkoutConfigured('rk_test_mock', 'invalid'), false);
  assertEquals(checkoutConfigured('rk_test_mock', 'whsec_mock'), true);
});
Deno.test('Private payment tokens have 256 bits and are stored as hashes', async () => { const token = newPaymentToken(); assertMatch(token, /^[a-f0-9]{64}$/); const hash = await hashToken(token); assertMatch(hash, /^[a-f0-9]{64}$/); assertEquals(hash === token, false); assertEquals(await hashToken(token), hash); });
Deno.test('Paid completed Checkout confirms payment', () => assertEquals(eventState('checkout.session.completed', session, payment), 'paid'));
Deno.test('Redirect/completed event without paid status stays pending', () => assertEquals(eventState('checkout.session.completed', { ...session, payment_status: 'unpaid' }, payment), 'pending'));
Deno.test('Group organizer total uses same trusted contract', () => assertEquals(eventState('checkout.session.completed', session, { ...payment, order_kind: 'group' }), 'paid'));
Deno.test('Design Lab reference uses its order id', () => assertEquals(eventState('checkout.session.completed', session, { ...payment, order_id: null, design_order_id: 'o1' }), 'paid'));
Deno.test('Async success confirms paid', () => assertEquals(eventState('checkout.session.async_payment_succeeded', session, payment), 'paid'));
Deno.test('Async failure recorded', () => assertEquals(eventState('checkout.session.async_payment_failed', { ...session, payment_status: 'unpaid' }, payment), 'failed'));
Deno.test('Expired checkout recorded', () => assertEquals(eventState('checkout.session.expired', { ...session, payment_status: 'unpaid' }, payment), 'expired'));
for (const [name, patch] of Object.entries({ live: { livemode: true }, currency: { currency: 'usd' }, amount: { amount_total: 1 }, session: { id: 'cs_other' }, reference: { client_reference_id: 'other' }, order: { metadata: { payment_id: 'p1', order_id: 'wrong' } }, payment: { metadata: { payment_id: 'wrong', order_id: 'o1' } } })) {
  Deno.test(`Reject mismatched ${name}`, () => { assertThrows(() => eventState('checkout.session.completed', { ...session, ...patch }, payment)); });
}
Deno.test('Paid cannot regress on delayed failures/expiry', () => { for (const state of ['pending', 'expired', 'failed'] as const) assertEquals(nextState('paid', state), 'paid'); });
Deno.test('Unsupported events cannot confirm payment', () => { assertThrows(() => eventState('charge.succeeded', session, payment)); });
Deno.test('Verify signed raw-body test webhook using Stripe SDK; tampering rejected', async () => {
  // Mock signing secret: never sent to Stripe or the deployed endpoint.
  const secret = 'whsec_mock_only';
  const stripe = new Stripe('sk_test_mock');
  const payload = JSON.stringify({ id: 'evt_mock', object: 'event', livemode: false, type: 'checkout.session.completed', data: { object: session } });
  const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret, cryptoProvider: Stripe.createSubtleCryptoProvider() });
  const verified = await stripe.webhooks.constructEventAsync(payload, header, secret, undefined, Stripe.createSubtleCryptoProvider());
  assertEquals(verified.id, 'evt_mock');
  await assertRejects(() => stripe.webhooks.constructEventAsync(payload + ' ', header, secret, undefined, Stripe.createSubtleCryptoProvider()));
  await assertRejects(() => stripe.webhooks.constructEventAsync(payload, header, 'whsec_wrong', undefined, Stripe.createSubtleCryptoProvider()));
});
