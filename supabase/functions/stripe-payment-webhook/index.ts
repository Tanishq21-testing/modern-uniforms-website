import { studentWebhook } from './student.ts';
import { flushTestMail } from '../_shared/orders/notifications.ts';
import { sendLivePaidMail } from '../_shared/orders/liveMail.ts';
import { adminClient, corsHeaders, json, stripeFor, verifyStripeEvent } from '../_shared/payments/runtime.ts';
import { eventState, type Payment, type SessionEvent } from '../_shared/payments/model.ts';
const SUPPORTED = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired']);
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const signature = req.headers.get('stripe-signature');
  if (!signature) return json({ error: 'Stripe signature required.' }, 400);
  const secrets = { sandbox: Deno.env.get('STRIPE_WEBHOOK_SECRET'), live: Deno.env.get('STRIPE_LIVE_WEBHOOK_SECRET') };
  if (!secrets.sandbox && !secrets.live) return json({ error: 'Webhook is not configured.' }, 503);
  // Read the original body, not reserialized JSON. The test and live destinations each sign with
  // their own secret; an event counts only when the secret that verified it matches its own mode.
  const verified = await verifyStripeEvent(await req.text(), signature, secrets);
  if (!verified) return json({ error: 'Invalid Stripe signature or configuration.' }, 400);
  const { event, mode } = verified;
  if (!SUPPORTED.has(event.type)) return json({ received: true });
  try {
    const session = event.data.object as unknown as SessionEvent;
    if (session.metadata?.student_due) return await studentWebhook(event.type,event.id,mode==='live',session);
    const paymentId = session.metadata?.payment_id;
    if (!paymentId || !/^[0-9a-f-]{36}$/i.test(paymentId)) return json({ error: 'Payment reference required.' }, 400);
    const admin = adminClient();
    const found = await admin.from('order_payments').select('*').eq('id', paymentId).maybeSingle();
    if (found.error || !found.data) return json({ error: 'Payment reference not ready. Retry delivery.' }, 500);
    if (!found.data.stripe_session_id) return json({ error: 'Session not yet stored. Retry delivery.' }, 503);
    let state;
    try {
      if (found.data.environment !== mode) throw new Error('Wrong environment');
      state = eventState(event.type, session, found.data as Payment);
    } catch { return json({ error: 'Payment event does not match the approved order.' }, 400); }
    const result = await admin.rpc('apply_stripe_payment_event', {
      p_event_id: event.id, p_payment_id: paymentId, p_event_type: event.type,
      p_session_id: session.id, p_amount: session.amount_total, p_currency: session.currency,
      p_payment_intent: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null,
      p_state: state,
    });
    if (result.error) return json({ error: 'Payment confirmation could not be saved. Retry delivery.' }, 500);
    // Repeat deliveries retry unsent mail even when the RPC has already seen the event.
    if (state === 'paid' && mode === 'live' && (found.data.design_order_id || found.data.live_test_id)) {
      await sendLivePaidMail(admin, stripeFor('live'), event, paymentId);
    } else if (state === 'paid' && found.data.design_order_id) {
      await flushTestMail(admin, found.data.design_order_id);
    }
    return json({ received: true });
  } catch (error) {
    console.error('stripe-payment-webhook:', error instanceof Error ? error.message : 'unexpected error');
    return json({ error: 'Payment confirmation is temporarily unavailable.' }, 500);
  }
});

