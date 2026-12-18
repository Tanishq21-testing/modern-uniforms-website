import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { portalAuthFailure } from './auth.ts';

Deno.test('confirmed registered accounts pass the portal session guard', () => {
  assertEquals(portalAuthFailure(null, { email_confirmed_at: '2025-04-10T21:58:39Z', is_anonymous: false }), null);
});

Deno.test('session validation failures request a refresh instead of claiming the email is unverified', () => {
  assertEquals(portalAuthFailure(new Error('session unavailable'), null), {
    status: 401,
    error: 'Your sign-in session could not be verified. Refresh and try again.',
  });
  assertEquals(portalAuthFailure(null, null)?.status, 401);
});

Deno.test('unconfirmed email addresses remain blocked', () => {
  assertEquals(portalAuthFailure(null, { email_confirmed_at: null, is_anonymous: false })?.status, 403);
});

Deno.test('anonymous sessions remain blocked', () => {
  assertEquals(portalAuthFailure(null, { email_confirmed_at: '2025-04-10T21:58:39Z', is_anonymous: true })?.status, 403);
});
