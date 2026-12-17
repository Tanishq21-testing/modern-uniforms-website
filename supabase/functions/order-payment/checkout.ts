import type Stripe from 'npm:stripe@18.5.0';
import { type Payment, subjectId } from '../_shared/payments/model.ts';
import { PREVIEW } from '../_shared/payments/sandbox.ts';

// Return the hosted URL only after recording this exact Stripe session.
export async function startCheckout(
  stripe: Stripe, payment: Payment, token: string, inbox: string | undefined,
  remember: (session: string, price: string) => Promise<boolean>,
  site: { live: boolean; base: string; internal?: boolean } = { live: false, base: PREVIEW },
): Promise<string> {
  const mode = site.live ? 'live' : 'sandbox';
  if (payment.environment !== mode || payment.currency !== 'aed' ||
      !['approved', 'pending'].includes(payment.status)) throw new Error('Unavailable payment');
  // An internal test is labelled in Stripe too, so it is never mistaken for a customer payment.
  if (!!payment.live_test_id !== !!site.internal) throw new Error('Unavailable payment');
  const marked: Record<string, string> = site.internal ? { internal_test: 'true' } : {};
  let session: Stripe.Checkout.Session;
  let priceId: string | undefined;
  if (payment.stripe_session_id) {
    session = await stripe.checkout.sessions.retrieve(payment.stripe_session_id);
    if (session.id !== payment.stripe_session_id) throw new Error('Session mismatch');
  } else {
    if (payment.status !== 'approved') throw new Error('Missing session');
    const price = await stripe.prices.create({ currency: 'aed', unit_amount: Number(payment.amount_minor), product_data: { name: `${site.internal ? '[INTERNAL TEST] ' : site.live ? '' : '[TEST] '}UniformConnect order ${payment.order_number}` }, metadata: { payment_id: payment.id } }, { idempotencyKey: `uc-price-${payment.id}` });
    session = await stripe.checkout.sessions.create({
      customer_email: inbox,
      mode: 'payment', line_items: [{ price: price.id, quantity: 1 }],
      client_reference_id: payment.id,
      metadata: { payment_id: payment.id, order_id: subjectId(payment)!, environment: mode, ...marked },
      payment_intent_data: { metadata: { payment_id: payment.id, order_id: subjectId(payment)!, ...marked } },
      success_url: `${site.base}/pay/success#${token}`,
      cancel_url: `${site.base}/pay/cancel#${token}`,
      payment_method_types: ['card'],
      adaptive_pricing: { enabled: false },
    }, { idempotencyKey: `uc-checkout-${payment.id}` });
    priceId = price.id;
  }
  if (session.status !== 'open' || session.livemode !== site.live || !session.id.startsWith(site.live ? 'cs_live_' : 'cs_test_') ||
      session.client_reference_id !== payment.id || session.amount_total !== Number(payment.amount_minor) ||
      session.currency !== 'aed' || !session.url || !session.url.startsWith('https://checkout.stripe.com/')) {
    throw new Error('No open matching session');
  }
  if (priceId && !await remember(session.id, priceId)) throw new Error('Refresh to resume existing session');
  return session.url;
}
