import { flushTestMail } from '../_shared/orders/notifications.ts';
import { z } from 'npm:zod@3.23.8';
import { corsHeaders, json, liveReady, liveTestOpen, operatorFor } from '../_shared/payments/runtime.ts';
import { amountMinor, hashToken, LIVE_TEST_MINOR, newPaymentToken } from '../_shared/payments/model.ts';
import { internalTester } from '../_shared/payments/sandbox.ts';
const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('retry_mail'), order_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('live_test') }).strict(),
  z.object({ action: z.literal('review'), source: z.enum(['orders', 'design_orders']), order_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal('approve'), source: z.enum(['orders', 'design_orders']), order_id: z.string().uuid(), order_kind: z.enum(['individual', 'group']), expected_amount_minor: z.number().int().positive() }).strict(),
]);
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    // Operators work in test mode from the authorized preview and in live mode from the website itself.
    const operator = await operatorFor(req);
    if (!operator) return json({ error: 'Sign in with an authorized payment operator account.' }, 403);
    const body = bodySchema.safeParse(await req.json());
    if (!body.success) return json({ error: 'Invalid payment approval request.' }, 400);
    const { admin, user, mode } = operator;
    if (body.data.action === 'retry_mail') {
      await flushTestMail(admin, body.data.order_id);
      return json({ success: true });
    }
    if (body.data.action === 'list') {
      const result = await admin.from('order_payments').select('id,live_test_id,order_number,order_kind,amount_minor,currency,status,stripe_session_id,stripe_payment_intent_id,paid_at,created_at').eq('environment', mode).order('created_at', { ascending: false }).limit(100);
      if (result.error) throw result.error;
      return json({ payments: result.data, environment: mode, checkout_ready: mode === 'live' ? liveReady() : true,
        internal_test_available: mode === 'live' && liveTestOpen() && await internalTester(user) });
    }
    if (body.data.action === 'live_test') {
      // A real AED 5.00 card payment for the owner's own account, kept apart from every uniform order.
      if (mode !== 'live' || !await internalTester(user)) return json({ error: "The internal live test is only for the owner's payment operator account on the live website." }, 403);
      if (!liveTestOpen()) return json({ error: liveReady() ? 'Customer payments are already switched on, so the internal test is closed.' : 'Live payment credentials are not saved yet.' }, 503);
      const recent = await admin.from('payment_live_tests').select('id', { count: 'exact', head: true })
        .gte('created_at', new Date(Date.now() - 86400000).toISOString());
      if (recent.error) throw recent.error;
      if ((recent.count ?? 0) >= 5) return json({ error: 'Five internal tests were started in the last 24 hours. Try again later.' }, 429);
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const number = 'UC-INTERNAL-TEST-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => letters[b % letters.length]).join('');
      const test = await admin.from('payment_live_tests').insert({ order_number: number, operator: user.id, contact_email: user.email }).select('id').single();
      if (test.error) throw test.error;
      const token = newPaymentToken();
      const insert = await admin.from('order_payments').insert({
        live_test_id: test.data.id, order_number: number, environment: 'live', order_kind: 'individual',
        amount_minor: LIVE_TEST_MINOR, approved_by: user.id, token_hash: await hashToken(token),
      }).select('id').single();
      if (insert.error) throw insert.error;
      return json({ payment_id: insert.data.id, token, order_number: number });
    }
    const { source, order_id } = body.data;
    const columns: string = source === 'design_orders' ? 'id,order_number,total_amount,status,is_test' : 'id,order_number,total_amount,status';
    const result = await admin.from(source).select(columns).eq('id', order_id).maybeSingle();
    if (result.error) throw result.error;
    const row = result.data as unknown as null | { id: string; order_number: string; total_amount: number; status: string; is_test?: boolean };
    if (!row || ['cancelled', 'canceled', 'paid', 'rejected', 'test_paid', 'test_awaiting_payment'].includes(row.status)) return json({ error: 'Order is unavailable for payment approval.' }, 400);
    // Real orders are only ever approved for live payment, and test orders for test payment.
    if (source === 'design_orders' && row.is_test !== (mode === 'sandbox')) {
      return json({ error: mode === 'live' ? 'Test orders cannot be approved for live payment.' : 'Real orders can only be approved from the live website.' }, 400);
    }
    const minor = amountMinor(row.total_amount);
    if (body.data.action === 'review') return json({ order: { id: row.id, order_number: row.order_number, total_amount: row.total_amount, status: row.status }, amount_minor: minor, environment: mode });
    if (body.data.expected_amount_minor !== minor) return json({ error: 'Order amount changed. Review the order again.' }, 409);
    if (mode === 'live' && !liveReady()) return json({ error: 'Live payments are not switched on yet. No payment link was created.' }, 503);
    // This explicit, authenticated approval freezes the existing order total; no customer amount is accepted.
    const token = newPaymentToken();
    const insert = await admin.from('order_payments').insert({
      order_id: source === 'orders' ? order_id : null,
      design_order_id: source === 'design_orders' ? order_id : null,
      order_number: row.order_number, environment: mode, order_kind: body.data.order_kind,
      amount_minor: minor, approved_by: user.id, token_hash: await hashToken(token),
    }).select('id').single();
    if (insert.error?.code === '23505') return json({ error: 'This order already has an active or completed payment request.' }, 409);
    if (insert.error) throw insert.error;
    return json({ payment_id: insert.data.id, token });
  } catch {
    return json({ error: 'Payment approval could not be completed. No payment was taken.' }, 500);
  }
});
