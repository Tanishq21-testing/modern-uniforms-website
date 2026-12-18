# Live payments

Real card payments in AED run only on `https://uniformconnectuae.com` and `https://www.uniformconnectuae.com`. The authorized preview stays test only (see [Design Lab sandbox](design-lab-sandbox.md)). Any other address is refused.

| | Test (preview) | Live (website) |
| --- | --- | --- |
| Stripe key | `STRIPE_SECRET_KEY` (`rk_test_`/`sk_test_`) | `STRIPE_LIVE_SECRET_KEY` (`rk_live_`/`sk_live_`) |
| Webhook signing secret | `STRIPE_WEBHOOK_SECRET` | `STRIPE_LIVE_WEBHOOK_SECRET` |
| Switch | `UC_TEST_CHECKOUT=true` | `UC_LIVE_CHECKOUT=true` |
| Who can pay | signed-in payment operator | the customer holding the private payment link |

Both Stripe destinations point at the same address, `https://hpwyafqbadlkschxnple.supabase.co/functions/v1/stripe-payment-webhook`, API version `2025-08-27.basil`, with the four `checkout.session.*` events. An event counts only when the secret that verifies it belongs to the event's own mode.

The live restricted key needs Write on Checkout Sessions and Prices, and Read on PaymentIntents and Charges.

## How a live order is paid

- **Standard order, signed-in customer:** the order is saved and the usual emails are sent, then the customer continues to Stripe. Only a website version that asks for online payment gets this; the previously published version keeps the manual flow.
- **Order with a customization list, a very large total, or a guest order:** saved as before. A payment operator signs in on the website, opens `/payments`, reviews the total and approves it. The private link shown once is sent to the customer, who pays at `/pay`.
- Payment is confirmed only by Stripe's signed event. The order then becomes `paid`, the customer gets the payment letter and the two team inboxes get a payment notice, once each.
- While `UC_LIVE_CHECKOUT` is not `true`, no live payment link can be created or opened and the website behaves exactly as before.

## Turning it on

1. Publish the website.
2. Set `UC_LIVE_CHECKOUT=true`.
3. Place one small real order and pay it; check the order shows as paid, both emails arrive, and the event shows as delivered in Stripe. Refund it in Stripe if wanted.

To stop new live payments, remove the switch. Already-open Stripe pages can still be paid and are still recorded.

Checks without real money: `deno test supabase/functions/{submit-design-order,stripe-payment-webhook}` and `supabase/tests/live.sql` on a disposable database.

## Internal AED 5 live test (temporary)

A real AED 5.00 card payment that proves the live key, Stripe page, signed webhook and both payment emails before customers can pay.

- Only the owner's verified payment operator account can start it and pay it, signed in on the live website at `/payments`. The link alone opens nothing for anyone else.
- It works only while both live credentials are saved and `UC_LIVE_CHECKOUT` is not `true`; once customer payments are on, it is closed. At most five can be started in 24 hours.
- It is stored in `payment_live_tests` with a `UC-INTERNAL-TEST-…` reference and linked from `order_payments.live_test_id`. It is never a row in `design_orders`, so it cannot appear for production, delivery or in the order portal.
- Stripe shows it as `[INTERNAL TEST]` with `internal_test=true` metadata. The tester gets the normal payment letter under an INTERNAL TEST banner; the two team inboxes get `[INTERNAL TEST · DO NOT PRODUCE]`.
- Customer live checkout stays off throughout. Refund the AED 5 in Stripe afterwards if wanted.
