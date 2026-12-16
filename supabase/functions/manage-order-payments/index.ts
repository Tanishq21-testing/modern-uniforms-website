import { flushTestMail } from '../submit-design-order/notifications.ts';
import { z } from 'npm:zod@3.23.8';
import { corsHeaders, json, paymentOperator } from '../_shared/payments/runtime.ts';
import { amountMinor, hashToken, newPaymentToken } from '../_shared/payments/model.ts';
const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('retry_mail'), order_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('review'), source: z.enum(['orders', 'design_orders']), order_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('approve'), source: z.enum(['orders', 'design_orders']), order_id: z.string().uuid(), order_kind: z.enum(['individual', 'group']), expected_amount_minor: z.number().int().positive() }).strict(),
]);
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const operator = await paymentOperator(req);
    if (!operator) return json({ error: 'Sign in with an authorized payment operator account.' }, 403);
    const body = bodySchema.safeParse(await req.json());
    if (!body.success) return json({ error: 'Invalid payment approval request.' }, 400);
    const { admin, user } = operator;
    if (body.data.action === 'retry_mail') {
      await flushTestMail(admin, body.data.order_id);
      return json({ success: true });
    }
    if (body.data.action === 'list') {
      const result = await admin.from('order_payments').select('id,order_number,order_kind,amount_minor,currency,status,stripe_session_id,stripe_payment_intent_id,paid_at,created_at').order('created_at', { ascending: false }).limit(100);
      if (result.error) throw result.error;
      return json({ payments: result.data });
    }
    const { source, order_id } = body.data;
    const result = await admin.from(source).select('id,order_number,total_amount,status').eq('id', order_id).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data || ['cancelled', 'canceled', 'paid', 'rejected', 'test_paid', 'test_awaiting_payment'].includes(result.data.status)) return json({ error: 'Order is unavailable for payment approval.' }, 400);
    const minor = amountMinor(result.data.total_amount);
    if (body.data.action === 'review') return json({ order: result.data, amount_minor: minor });
    if (body.data.expected_amount_minor !== minor) return json({ error: 'Order amount changed. Review the order again.' }, 409);
    // This explicit, authenticated approval freezes the existing order total; no customer amount is accepted.
    const token = newPaymentToken();
    const insert = await admin.from('order_payments').insert({
      order_id: source === 'orders' ? order_id : null,
      design_order_id: source === 'design_orders' ? order_id : null,
      order_number: result.data.order_number, order_kind: body.data.order_kind,
      amount_minor: minor, approved_by: user.id, token_hash: await hashToken(token),
    }).select('id').single();
    if (insert.error?.code === '23505') return json({ error: 'This order already has an active or completed payment request.' }, 409);
    if (insert.error) throw insert.error;
    return json({ payment_id: insert.data.id, token });
  } catch {
    return json({ error: 'Payment approval could not be completed. No payment was taken.' }, 500);
  }
});
