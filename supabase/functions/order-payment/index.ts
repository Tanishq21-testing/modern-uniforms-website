import { z } from 'npm:zod@3.23.8';
import { paymentOperator, corsHeaders, json, testStripe } from '../_shared/payments/runtime.ts';
import { checkoutConfigured, hashToken, type Payment } from '../_shared/payments/model.ts';
import { testInbox } from '../_shared/payments/sandbox.ts';
import { startCheckout } from './checkout.ts';
const schema = z.object({ action: z.enum(['status', 'checkout']), token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const operator = await paymentOperator(req);
    if (!operator) return json({ error: 'Authorized test preview required.' }, 403);
    const input = schema.safeParse(await req.json());
    if (!input.success) return json({ error: 'Invalid payment link.' }, 400);
    const ready = checkoutConfigured(Deno.env.get('STRIPE_SECRET_KEY') ?? '', Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '');
    if (input.data.action === 'checkout' && !ready) return json({ error: 'Test checkout is disabled until its payment key and webhook signing secret are configured.' }, 503);
    const { admin } = operator;
    const inbox = await testInbox(Deno.env.get('UC_TEST_INBOX'));
    const found = await admin.from('order_payments').select('*').eq('token_hash', await hashToken(input.data.token)).maybeSingle();
    if (found.error) throw found.error;
    const payment = found.data as Payment | null;
    if (!payment || payment.environment !== 'sandbox' || payment.currency !== 'aed' || payment.status === 'revoked') return json({ error: 'Payment link is unavailable.' }, 404);
    if (input.data.action === 'status') return json({ payment: {
      order_number: payment.order_number, order_kind: payment.order_kind,
      amount_minor: Number(payment.amount_minor), currency: payment.currency, status: payment.status, environment: 'sandbox', checkout_ready: ready,
    } });
    if (!['approved', 'pending'].includes(payment.status)) return json({ error: payment.status === 'paid' ? 'This order is already paid.' : 'Ask the team for a new payment link.' }, 409);
    if (payment.design_order_id) {
      const order = await admin.from('design_orders').select('is_test,status,total_amount,notification_status')
        .eq('id', payment.design_order_id).single();
      if (order.error || Number(order.data?.total_amount) * 100 !== Number(payment.amount_minor) ||
        (order.data?.is_test && (order.data.status !== 'test_awaiting_payment' || order.data.notification_status !== 'sent'))) {
        return json({ error: 'Order requires review.' }, 409);
      }
    }
    const url = await startCheckout(testStripe(), payment, input.data.token, inbox, async (session, price) => {
      const saved = await admin.from('order_payments')
        .update({ stripe_session_id: session, stripe_price_id: price, status: 'pending' })
        .eq('id', payment.id).eq('status', 'approved').is('stripe_session_id', null).select('id').maybeSingle();
      return !saved.error && !!saved.data;
    });
    return json({ url });
  } catch {
    return json({ error: 'Test checkout is unavailable. Refresh payment status before retrying.' }, 503);
  }
});
