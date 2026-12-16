import { z } from 'npm:zod@3.23.8';
import { adminClient, corsHeaders, json, testStripe } from '../_shared/payments/runtime.ts';
import { checkoutConfigured, hashToken, type Payment } from '../_shared/payments/model.ts';
const schema = z.object({ action: z.enum(['status', 'checkout']), token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const SITE = 'https://www.uniformconnectuae.com';
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const input = schema.safeParse(await req.json());
    if (!input.success) return json({ error: 'Invalid payment link.' }, 400);
    const ready = checkoutConfigured(Deno.env.get('STRIPE_SECRET_KEY') ?? '', Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '');
    if (input.data.action === 'checkout' && !ready) return json({ error: 'Test checkout is disabled until its payment key and webhook signing secret are configured.' }, 503);
    const admin = adminClient();
    const found = await admin.from('order_payments').select('*').eq('token_hash', await hashToken(input.data.token)).maybeSingle();
    if (found.error) throw found.error;
    const payment = found.data as Payment | null;
    if (!payment || payment.status === 'revoked') return json({ error: 'Payment link is unavailable.' }, 404);
    if (input.data.action === 'status') return json({ payment: {
      order_number: payment.order_number, order_kind: payment.order_kind,
      amount_minor: Number(payment.amount_minor), currency: payment.currency, status: payment.status, environment: 'sandbox', checkout_ready: ready,
    } });
    if (!['approved', 'pending'].includes(payment.status)) return json({ error: payment.status === 'paid' ? 'This order is already paid.' : 'Ask the team for a new payment link.' }, 409);
    if (!Deno.env.get('STRIPE_WEBHOOK_SECRET')) return json({ error: 'Test payments are not ready: webhook configuration is required.' }, 503);
    const stripe = testStripe();
    let session;
    if (payment.stripe_session_id) {
      session = await stripe.checkout.sessions.retrieve(payment.stripe_session_id);
      if (session.status !== 'open') return json({ error: 'Checkout is completed or expired. Refresh payment status or contact the team.' }, 409);
    } else {
      // Price and Checkout idempotency keys ensure concurrent clicks/retries cannot create a second charge session.
      const price = await stripe.prices.create({ currency: 'aed', unit_amount: Number(payment.amount_minor), product_data: { name: `UniformConnect order ${payment.order_number}` }, metadata: { payment_id: payment.id } }, { idempotencyKey: `uc-price-${payment.id}` });
      const returnUrl = `${SITE}/pay#${input.data.token}`;
      session = await stripe.checkout.sessions.create({
        mode: 'payment', line_items: [{ price: price.id, quantity: 1 }],
        client_reference_id: payment.id,
        metadata: { payment_id: payment.id, order_id: payment.order_id ?? payment.design_order_id!, environment: 'sandbox' },
        payment_intent_data: { metadata: { payment_id: payment.id, order_id: payment.order_id ?? payment.design_order_id! } },
        success_url: returnUrl, cancel_url: returnUrl,
        adaptive_pricing: { enabled: false },
      }, { idempotencyKey: `uc-checkout-${payment.id}` });
      if (session.livemode) throw new Error('Live checkout is disabled.');
      const saved = await admin.from('order_payments').update({ stripe_session_id: session.id, stripe_price_id: price.id, status: 'pending' }).eq('id', payment.id).in('status', ['approved', 'pending']);
      if (saved.error) throw saved.error;
    }
    if (session.livemode || !session.url || !session.url.startsWith('https://checkout.stripe.com/')) throw new Error('Invalid checkout URL.');
    return json({ url: session.url });
  } catch {
    return json({ error: 'Test checkout is unavailable. Nothing has been charged; please try again or contact the team.' }, 503);
  }
});
