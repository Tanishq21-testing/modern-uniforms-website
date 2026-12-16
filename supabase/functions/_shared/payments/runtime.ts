import Stripe from 'npm:stripe@18.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireTestKey } from './model.ts';
import { isPreview } from './sandbox.ts';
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
export async function paymentOperator(req: Request) {
  if (!isPreview(req, Deno.env.get('UC_TEST_CHECKOUT'))) return null;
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
