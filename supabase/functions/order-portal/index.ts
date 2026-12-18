import { studentAction } from './students.ts';
import { z } from 'npm:zod@3.23.8';
import { adminClient, corsHeaders, json } from '../_shared/payments/runtime.ts';
import { portalAuthFailure } from './auth.ts';

const schema = z.object({
  admin: z.boolean(),
  order: z.string().uuid().optional(),
  stage: z.enum(['approved','production','quality','dispatched','delivered','cancelled']).optional(),
  note: z.string().trim().min(1).max(2000).optional(),
}).strict();

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const jwt = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!jwt) return json({ error: 'Sign in' }, 401);
  try {
    const db = adminClient();
    const { data: { user }, error: authError } = await db.auth.getUser(jwt);
    const authFailure = portalAuthFailure(authError, user);
    if (authFailure) return json({ error: authFailure.error }, authFailure.status);
    if (!user) return json({ error: 'Your sign-in session could not be verified. Refresh and try again.' }, 401);
    const body = await req.json().catch(() => null);
    const action = z.object({student:z.enum(["invite","pay"]),id:z.string().uuid()}).strict().safeParse(body);
    if (action.success && user.email) return await studentAction(req,user.email,action.data.student,action.data.id);
    const parsed = schema.safeParse(body);
    if (!parsed.success) return json({ error: 'Invalid request' }, 400);
    const { admin, order, stage, note } = parsed.data;
    const { data, error } = await db.rpc('order_portal', {
      p_actor: user.id, p_admin: admin, p_order: order ?? null, p_stage: stage ?? null, p_note: note ?? null,
    });
    if (error) return json({ error: 'Access denied or invalid transition' }, error.code === '42501' ? 403 : 409);
    if (!order || stage || note) return json(data);
    const { pdf, csv, artwork, ...detail } = data;
    const prefix = (detail.is_test ? 'test/' : '') + order + '/';
    async function sign(path: unknown) {
      if (typeof path !== 'string' || !path.startsWith(prefix) || /\.\.|[%?#\\]/.test(path)) return null;
      const { data } = await db.storage.from('design-orders').createSignedUrl(path, 600);
      return data?.signedUrl ?? null;
    }
    return json({ ...detail, pdf: await sign(pdf), csv: admin ? await sign(csv) : null,
      artwork: admin && Array.isArray(artwork) ? await Promise.all(artwork.map(sign)) : [] });
  } catch {
    return json({ error: 'Portal unavailable' }, 500);
  }
});

