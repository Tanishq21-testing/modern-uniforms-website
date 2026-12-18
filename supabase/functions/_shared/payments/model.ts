export type PaymentStatus = 'approved' | 'pending' | 'paid' | 'failed' | 'expired' | 'revoked';
export interface Payment {
  id: string; order_id: string | null; design_order_id: string | null;
  order_number: string; order_kind: 'individual' | 'group'; amount_minor: number;
  currency: string; environment: string; status: PaymentStatus;
  stripe_session_id: string | null; stripe_price_id: string | null;
  /** Set only for the owner's internal live test, which is never a uniform order. */
  live_test_id?: string | null; approved_by?: string | null;
}
/** The internal live test always charges exactly AED 5.00. */
export const LIVE_TEST_MINOR = 500;
/** What a payment pays for: a company order, a Design Lab order or an internal live test. */
export const subjectId = (p: Pick<Payment, 'order_id' | 'design_order_id' | 'live_test_id'>) =>
  p.order_id ?? p.design_order_id ?? p.live_test_id ?? null;
export function amountMinor(value: unknown): number {
  const amount = Number(value);
  const minor = Math.round(amount * 100);
  if (!Number.isFinite(amount) || minor < 1 || minor > 99999999 || Math.abs(amount * 100 - minor) > 0.000001) {
    throw new Error('Order amount must be positive AED with at most two decimal places.');
  }
  return minor;
}
export function requireTestKey(key: string): void {
  if (!/^(sk|rk)_test_\S+$/.test(key)) throw new Error('Stripe test key required. Live payments are disabled.');
}
export function checkoutConfigured(key: string, webhookSecret: string): boolean {
  try { requireTestKey(key); } catch { return false; }
  return /^whsec_\S+$/.test(webhookSecret);
}
// Live payments need a live key, the live destination's signing secret and the owner's explicit switch.
export function liveCredentials(key: string, webhookSecret: string): boolean {
  return /^(sk|rk)_live_\S+$/.test(key) && /^whsec_\S+$/.test(webhookSecret);
}
export function liveCheckoutReady(key: string, webhookSecret: string, enabled: string | undefined): boolean {
  return enabled === 'true' && liveCredentials(key, webhookSecret);
}
export async function hashToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
export function newPaymentToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
}
export interface SessionEvent {
  id: string; livemode: boolean; currency: string | null; amount_total: number | null;
  payment_status: string; client_reference_id: string | null;
  metadata: Record<string, string> | null; payment_intent: string | { id: string } | null;
}
export function eventState(type: string, session: SessionEvent, payment: Payment): PaymentStatus {
  // A live payment only ever matches a live session, and a sandbox payment a test session.
  const live = payment.environment === 'live';
  if ((!live && payment.environment !== 'sandbox') || session.livemode !== live || payment.currency !== 'aed' ||
      !session.id.startsWith(live ? 'cs_live_' : 'cs_test_') || session.id !== payment.stripe_session_id ||
      session.client_reference_id !== payment.id || session.metadata?.payment_id !== payment.id ||
      session.metadata?.order_id !== subjectId(payment) ||
      session.amount_total !== Number(payment.amount_minor) || session.currency !== 'aed') {
    throw new Error('Payment event mismatch.');
  }
  const intent = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  if (session.payment_status === 'paid' && !intent?.startsWith('pi_')) throw new Error('Missing payment reference.');
  if (type === 'checkout.session.completed') return session.payment_status === 'paid' ? 'paid' : 'pending';
  if (type === 'checkout.session.async_payment_succeeded' && session.payment_status === 'paid') return 'paid';
  if (type === 'checkout.session.async_payment_failed' && session.payment_status !== 'paid') return 'failed';
  if (type === 'checkout.session.expired' && session.payment_status !== 'paid') return 'expired';
  throw new Error('Unsupported payment event.');
}
export function nextState(current: PaymentStatus, incoming: PaymentStatus): PaymentStatus {
  return current === 'paid' ? 'paid' : incoming;
}
