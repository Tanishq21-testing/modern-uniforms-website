import Stripe from 'npm:stripe@18.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { liveCheckoutReady, liveCredentials, requireTestKey } from './model.ts';
import { isPreview, requestMode } from './sandbox.ts';
export { Stripe, corsHeaders };
export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
export function adminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Payment database connection is unavailable.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function testStripe() {
  const key = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
  requireTestKey(key);
  return new Stripe(key, { apiVersion: '2025-08-27.basil', httpClient: Stripe.createFetchHttpClient() });
}
export type Mode = 'sandbox' | 'live';
const liveKey = () => Deno.env.get('STRIPE_LIVE_SECRET_KEY') ?? '';
const liveSecret = () => Deno.env.get('STRIPE_LIVE_WEBHOOK_SECRET') ?? '';
/** Both live credentials are saved. Says nothing about whether live checkout is switched on. */
export const liveConfigured = () => liveCredentials(liveKey(), liveSecret());
/** Live checkout may start: both live credentials are saved and the owner's switch is on. */
export const liveReady = () => liveCheckoutReady(liveKey(), liveSecret(), Deno.env.get('UC_LIVE_CHECKOUT'));
/** The internal AED 5 live test runs only before customer checkout is switched on, and retires itself after. */
export const liveTestOpen = () => liveConfigured() && !liveReady();
// Test and live never share a key: the live client refuses a test key and the test client a live key.
export function stripeFor(mode: Mode) {
  if (mode === 'sandbox') return testStripe();
  if (!/^(sk|rk)_live_\S+$/.test(liveKey())) throw new Error('Stripe live key required.');
  return new Stripe(liveKey(), { apiVersion: '2025-08-27.basil', httpClient: Stripe.createFetchHttpClient() });
}
export const modeOf = (req: Request): Mode | null => requestMode(req, Deno.env.get('UC_TEST_CHECKOUT'));
async function verifiedOperator(req: Request) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  if (!token) return null;
  const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '');
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user?.email_confirmed_at || data.user.is_anonymous) return null;
  const admin = adminClient();
  const role = await admin.from('payment_operators').select('user_id').eq('user_id', data.user.id).maybeSingle();
  if (role.error || !role.data) return null;
  return { admin, user: data.user };
}
export async function paymentOperator(req: Request) {
  if (!isPreview(req, Deno.env.get('UC_TEST_CHECKOUT'))) return null;
  return await verifiedOperator(req);
}
/** A verified payment operator, working in test mode from the preview or in live mode from the website. */
export async function operatorFor(req: Request) {
  const mode = modeOf(req);
  if (!mode) return null;
  const operator = await verifiedOperator(req);
  return operator && { ...operator, mode };
}
/**
 * Verifies a Stripe event against the test and live destinations' signing secrets.
 * Returns null unless one secret verifies it and that destination matches the event's own mode.
 */
export async function verifyStripeEvent(body: string, signature: string, secrets: { sandbox?: string; live?: string }) {
  // Signature checks make no Stripe API call, so this client never needs a real key.
  const verifier = new Stripe('sk_test_signature_check_only');
  for (const mode of ['sandbox', 'live'] as const) {
    const secret = secrets[mode];
    if (!secret) continue;
    try {
      const event = await verifier.webhooks.constructEventAsync(body, signature, secret, undefined, Stripe.createSubtleCryptoProvider());
      return event.livemode === (mode === 'live') ? { event, mode } : null;
    } catch { /* Not signed by this destination. */ }
  }
  return null;
}
