import { z } from 'npm:zod@3.23.8';
import { adminClient, corsHeaders, json, liveConfigured, liveReady, modeOf, operatorFor, stripeFor } from '../_shared/payments/runtime.ts';
import { checkoutConfigured, hashToken, type Payment } from '../_shared/payments/model.ts';
import { testInbox } from '../_shared/payments/sandbox.ts';
import { startCheckout } from './checkout.ts';
const token = z.string().regex(/^[a-f0-9]{64}$/);
const schema = z.union([
  z.object({ action: z.literal('config') }).strict(),
  z.object({ action: z.enum(['status', 'checkout']), token }).strict(),
]);
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  // The website's own domain is live; the authorized preview is test only. Nothing else is served.
  const mode = modeOf(req);
  const live = mode === 'live';
  try {
    // Test payments need a signed-in operator. A live customer holds only their private payment link.
    const operator = mode === 'sandbox' ? await operatorFor(req) : null;
    if (!mode || (!live && !operator)) return json({ error: 'Authorized test preview required.' }, 403);
    const input = schema.safeParse(await req.json());
    if (!input.success) return json({ error: 'Invalid payment link.' }, 400);
    const ready = live ? liveReady()
      : checkoutConfigured(Deno.env.get('STRIPE_SECRET_KEY') ?? '', Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '');
    if (input.data.action === 'config') {
      return json({ environment: mode, checkout_ready: ready, credentials_saved: live ? liveConfigured() : ready });
    }
    if (input.data.action === 'checkout' && !ready) {
      return json({ error: live ? 'Online payment is not available yet. Our team will contact you about payment.'
        : 'Test checkout is disabled until its payment key and webhook signing secret are configured.' }, 503);
    }
    const admin = operator?.admin ?? adminClient();
    let inbox = live ? undefined : await testInbox(Deno.env.get('UC_TEST_INBOX'));
    const found = await admin.from('order_payments').select('*').eq('token_hash', await hashToken(input.data.token)).maybeSingle();
    if (found.error) throw found.error;
    const payment = found.data as Payment | null;
    // A test link never works on the live site and a live link never works in the preview.
    if (!payment || payment.environment !== mode || payment.currency !== 'aed' || payment.status === 'revoked') return json({ error: 'Payment link is unavailable.' }, 404);
    if (input.data.action === 'status') return json({ payment: {
      order_number: payment.order_number, order_kind: payment.order_kind,
      amount_minor: Number(payment.amount_minor), currency: payment.currency, status: payment.status, environment: mode, checkout_ready: ready,
    } });
    if (!['approved', 'pending'].includes(payment.status)) return json({ error: payment.status === 'paid' ? 'This order is already paid.' : 'Ask the team for a new payment link.' }, 409);
    if (payment.design_order_id) {
      const order = await admin.from('design_orders').select('is_test,status,total_amount,notification_status,contact_email')
        .eq('id', payment.design_order_id).single();
      if (order.error || Number(order.data?.total_amount) * 100 !== Number(payment.amount_minor) ||
        order.data?.is_test === live ||
        (order.data?.is_test && (order.data.status !== 'test_awaiting_payment' || order.data.notification_status !== 'sent'))) {
        return json({ error: 'Order requires review.' }, 409);
      }
      if (live) inbox = order.data.contact_email;
    }
    const url = await startCheckout(stripeFor(mode), payment, input.data.token, inbox, async (session, price) => {
      const saved = await admin.from('order_payments')
        .update({ stripe_session_id: session, stripe_price_id: price, status: 'pending' })
        .eq('id', payment.id).eq('status', 'approved').is('stripe_session_id', null).select('id').maybeSingle();
      return !saved.error && !!saved.data;
    }, live ? { live: true, base: req.headers.get('origin')! } : undefined);
    return json({ url });
  } catch {
    return json({ error: (live ? 'Checkout' : 'Test checkout') + ' is unavailable. Refresh payment status before retrying.' }, 503);
  }
});
