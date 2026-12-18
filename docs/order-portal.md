# UniformConnect portal preview

This draft is based on the Design Lab sandbox branch at ff7d175. No production deployment, merge, Lovable prompt or publication is part of the change.

## Preview setup

1. Check out `codex/uniformconnect-portal-mvp`. Use an isolated Supabase preview with the existing project schema including Auth, profiles, companies, schools, orders, private design-orders bucket and the four prior Design Lab/payment migrations through `20261217010000`. The partial historical schema in Git is insufficient for an empty project. Use synthetic accounts and orders. Do not copy customer data or live keys.
2. Sign up and confirm the owner's test account in the preview. Ensure this UID is already in payment_operators. In Auth allow the preview URL ending in /account for signup confirmation. Enable email/password signup and email confirmation. Route preview Auth mail to a test mail catcher or use the approved inbox only. This implementation adds no Resend signup or stage emails.
3. Apply [20261217130000_order_portal.sql](../supabase/migrations/20261217130000_order_portal.sql) once using the preview project's migration process. The migration grants portal access only to the confirmed, pre-authorized operator matching the owner's email digest. If that account does not exist, access stays closed. Check that the following query returns exactly the expected verified account. Never use the disposable test SQL against a shared project.

```sql
select a.user_id,u.email,u.email_confirmed_at
from public.portal_admins a join auth.users u on u.id=a.user_id;
```

4. Deploy the two changed functions from the repository root, with the preview project explicitly selected. Keep the existing sandbox functions and their settings. The portal validates the JWT with Auth.getUser before issuing a service-only request. Never expose a service key to the browser.

```sh
supabase functions deploy order-portal --project-ref "$PREVIEW_REF"
supabase functions deploy submit-design-order --project-ref "$PREVIEW_REF"
```

5. For an isolated build, regenerate the Supabase client for the preview project in the test checkout only. The repository's generated client contains a fixed project URL. Verify that the client, VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY all use the same isolated project before signing in. Do not commit local credentials. Run `npm install --legacy-peer-deps` and `npm run dev` for dashboard testing. For Lovable preview use the review branch only in a synced test workspace. Stop if prompted to replace changes. Never click Publish.
6. Stripe stays restricted to the exact existing origin and verified payment operators per [the sandbox guide](design-lab-sandbox.md). A local dashboard or another preview origin does not grant payment access. For a separate project, configure the existing sandbox backend and test inbox before checkout testing. Do not point the existing webhook at an unrelated database. Use the intercepted browser checks instead if a dedicated payment sandbox is unavailable.

## Acceptance checks

- Signed out, add styled text to a hoodie, choose Start an Order, then Sign up. Confirm in a separate tab if requested and return to the original tab. Signing in there keeps the design mounted. Contact Us opens /contact-us.
- Sign in as the verified owner. Open /admin and switch between Sandbox orders and Real orders. Opening an order shows details, the production PDF, artwork and CSV where available. For a custom sandbox order use Review & approve payment to open the existing /payments flow. A separate payment operator grant is required. No manual paid action exists.
- Simulate production, quality check, dispatch and delivery on a paid test order. Add a private note. Test stages only write journal entries and never modify the fulfillment status on the test order. Cancellation is terminal and unavailable during active payment. It does not refund a transaction. Real fulfillment tracking is independent of payment. No live payment support is enabled.
- On /account choose the same environment. Open the order, check UAE times and refresh or wait 30 seconds for updates. Notes and admin file links must be absent. Check My Profile and Start a design. A second ordinary verified account must be denied /admin and another customer's /account/orders/UUID. Use a second isolated test account with a test mail catcher. Do not give customers operator permissions.
- Test orders use their existing test_owner. New signed-in storefront orders use the Auth UID verified on submission. Legacy anonymous orders stay unassigned. For a proven historical match an owner can set customer_id in a reviewed database operation by exact order UUID and Auth UUID. Do not match by free-text order email. PDF links expire in ten minutes. The payment reference is shown when confirmed. No historical Stripe receipt URL exists in the current schema.
- Customers are all email registrations including unconfirmed records, regardless of order environment. Financial metrics use the matching order environment, amount, AED currency, paid timestamp, payment intent and success event. Completed means delivered. Charts use order creation and payment dates independently.
- School Partnerships lists existing schools and links to the existing login and Fairgreen demo, which keeps its separate login. No general school administration application was found.

## Future administrators

Only a database owner should run the following after independently verifying the new administrator's account and authorization. Replace both placeholders. This grants portal access only. It does not grant payment permissions.

```sql
insert into public.portal_admins(user_id)
select id from auth.users
where id = '<verified-uuid>'::uuid and lower(email)=lower('<verified-email>')
and email_confirmed_at is not null and deleted_at is null
on conflict do nothing;
```

## Automated checks

The pull request workflow runs TypeScript, a Vite build, Deno checks and tests, Chrome with external services intercepted, and supabase/tests/sandbox.sql inside a disposable PostgreSQL database. Use only a fresh temporary database for that script. It creates mock Auth and Storage schemas and test roles.
