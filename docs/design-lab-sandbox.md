# Design Lab sandbox

This branch has no deployment job. Only enable it after review. The published site keeps its existing manual order flow on uniformconnectuae.com and www.uniformconnectuae.com. The preview requires both a verified payment operator and the exact project origin. Sign in on the website, separately from Lovable. Private payment links in this test also require that login.

## Before switching the preview

1. Check that the GitHub PR still targets `feature/design-lab-v2`. Confirm the current Lovable version is synced and there are no unsaved edits or divergence. Stop if Lovable offers to replace or reconcile changes. Do not publish.
2. In the external [Supabase SQL Editor](https://supabase.com/dashboard/project/hpwyafqbadlkschxnple/sql/new), run the owner's private operator SQL once. It checks the explicitly named addresses against verified active Auth users and grants no public database access. Review each result. The website has no role-assignment endpoint.
3. Apply only [20261217010000_design_lab_sandbox.sql](../supabase/migrations/20261217010000_design_lab_sandbox.sql) after the existing December 5 and December 16 migrations. Use the project's normal migration process or run that file as an owner in a transaction and record it in migration history. Never run the disposable database test against the project. Verify any external fulfillment integrations exclude `is_test=true` and the `test/` file prefix. The repository sends no manufacturing instructions for these orders.
4. In Supabase Edge Function Secrets set `UC_TEST_INBOX` to the single owner-approved address. The server checks its digest. Keep `UC_TEST_CHECKOUT` disabled until the functions and preview are ready. Reuse the existing Stripe test key, signing secret and Resend credentials. Never put them in frontend variables, logs or chat.
5. From a checkout of the reviewed branch deploy the four functions to the **external Supabase project**. This is a shared backend change, independent of publishing a Lovable site. Keep the function authentication settings in [config.toml](../supabase/config.toml). Browser functions authorize test operators in code. Stripe authenticates with the raw-body webhook signature.

```sh
for fn in stripe-payment-webhook manage-order-payments order-payment submit-design-order
do
  supabase functions deploy "$fn" --project-ref hpwyafqbadlkschxnple || exit 1
done
```

6. Verify the existing Stripe **sandbox** destination points to `https://hpwyafqbadlkschxnple.supabase.co/functions/v1/stripe-payment-webhook` using API version `2025-08-27.basil` and the four events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`. Do not create a second destination if already configured.
7. In [Lovable](https://lovable.dev/projects/f5aceac0-3c9a-4a62-b9f5-1e0b1647c6e0) open project settings → GitHub → branch picker. Select `codex/design-lab-sandbox-f800e4f` after approval. Open Preview in a separate tab at [the authorized preview](https://id-preview--f5aceac0-3c9a-4a62-b9f5-1e0b1647c6e0.lovable.app/auth). Avoid the embedded iframe and numbered draft URLs. If branch switching is unavailable, wait for approval to merge into the synced feature branch. Never sync an outdated branch. Confirm the checkout says **TEST ONLY** before submitting any data.
8. Set `UC_TEST_CHECKOUT=true` in Supabase. Use synthetic details, the approved inbox and Stripe test cards only. Do not enter a real card.

## Test in the preview

1. Sign in at `/auth`, then open `/payments` to check access. A normal user must be denied. Go to `/designlab` and select **Start an Order**. The unmodified hoodie starts at 25 × AED 120 = AED 3,000.
2. Choose a standard design and fill in the form. Select **Continue to Stripe Test**. Expect one saved TEST order, an acknowledgement and a separate internal test copy, both sent only to the approved inbox. The internal copy contains private file links. Inspect all four PDF views and the test label. Uploaded art is retained.
3. Use Stripe’s back link. On `/pay/cancel` choose **Retry Stripe checkout**. The same session should open. A failed card attempt with `4000 0000 0000 0002` must not confirm payment. Use `4242 4242 4242 4242` with any future expiry and any three-digit CVC to simulate success. Stripe checkout is prefilled with the approved inbox. Keep that address for every test. Check the AED total.
4. On `/pay/success` a pending payment remains unconfirmed until a matching signed paid event is stored. Refresh after confirmation. In Stripe sandbox → Workbench → Webhooks, resend the **same** completed event. Expect one customer payment confirmation and one payment reference. Including the internal copy there are three messages in the test inbox.
5. For manual review use a different design and a CSV with one Size row per garment. Expect `test_review` and no automatic redirect. In `/payments`, enter the saved review UUID, review the total, approve the group payment and open the link privately in the same signed-in preview. Totals above AED 999,999.99 require review and cannot be charged through a single session.
6. For a fresh standard submission, simulate losing the response and retry unchanged. Expect the same UUID, payment and message keys. Tampering with unit price or total should be rejected before storage. CI also checks these cases without external services.

Run this read-only query in Supabase to reconcile the latest tests with Stripe and Resend.

```sql
select d.id, d.order_number, d.status as order_state, d.total_amount,
       p.status as payment_state, p.amount_minor, p.currency, p.stripe_session_id,
       p.stripe_payment_intent_id, p.paid_at,
       (select count(*) from public.stripe_payment_events e where e.payment_id=p.id) as event_count,
       (select jsonb_object_agg(m.kind,m.sent_at) from public.design_test_mail m
        where m.design_order_id=d.id) as mail_accepted_at
from public.design_orders d left join public.order_payments p on p.design_order_id=d.id
where d.is_test order by d.created_at desc limit 20;
```

| Scenario | Order | Payment |
| --- | --- | --- |
| Waiting for approval | test_review | No row |
| Ready for Stripe | test_awaiting_payment | approved |
| Open, card declined or user returned without paying | test_awaiting_payment | pending |
| Signed paid event | test_paid | paid |
| Signed expiry or asynchronous failure | test_expired or test_failed | expired or failed |

`sent_at` records Resend acceptance. Check the inbox to verify actual delivery. A failed payment email returns an error to Stripe so delivery can retry. In `/payments` use **Retry pending test emails** with the test order UUID to retry outstanding jobs. A frozen payload and stable provider key protect against lost responses. After 23 hours from the first attempt the sender stops automatic retries. Reconcile the key and provider history manually before any further action. Never clear a sent marker to test a retry.

Disable `UC_TEST_CHECKOUT` when done and restore the previously synced feature branch after checking for divergence. Keep the signed event endpoint available for outstanding sessions. Disabling the flag prevents new app checkout requests but does not invalidate an already-open Stripe URL. Expire leftover test sessions in Stripe.

## Security review

The Lovable automatic report showed two warnings. Neither lists payment tables. No scanner fixes were applied to unrelated production functions or forms.

- Unrestricted inserts cover referral_leads, fairgreen_demo_orders, hospitality_leads, school_uniform_leads, graduation_leads, design_lab_leads, consultation_submissions, consultation_leads and contact_page_leads. Review each form's required columns, add server validation and rate limits, then retire permissive policies after verifying each submission path.
- Inspect the deployed definition of `public.handle_new_user()` and schema-qualify references before pinning a safe search path. Test signup in isolation before rolling out any change to this privileged function.
- Lovable separately flags public listing in the design-lab asset bucket as informational. Order files use the distinct private design-orders bucket.

## Reproduce checks

The existing npm lockfile omits dependencies listed in package.json. The isolated check runner uses `npm install --legacy-peer-deps` before type checking and building. No dependency changes are included in this PR. See the [workflow](../.github/workflows/design-lab-sandbox.yml) for exact Deno, browser and disposable PostgreSQL commands. The browser test intercepts all external services. It cannot verify delivered email or the hosted Stripe account.

[Stripe testing](https://docs.stripe.com/testing) · [Resend retry keys](https://resend.com/docs/dashboard/emails/idempotency-keys) · [Lovable GitHub sync](https://docs.lovable.dev/integrations/github)
