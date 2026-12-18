export type PortalUser = {
  email_confirmed_at?: string | null;
  is_anonymous?: boolean;
};

/** Keep session failures distinct from real account-verification and authorization failures. */
export function portalAuthFailure(authError: unknown, user: PortalUser | null | undefined) {
  if (authError || !user) return { status: 401, error: 'Your sign-in session could not be verified. Refresh and try again.' };
  if (!user.email_confirmed_at) return { status: 403, error: 'Verify your email address before opening the portal.' };
  if (user.is_anonymous) return { status: 403, error: 'Sign in with a registered account to open the portal.' };
  return null;
}
