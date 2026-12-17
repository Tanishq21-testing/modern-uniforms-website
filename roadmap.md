# Roadmap

- [x] Add new Design Lab page at /designlab from attached ZIP (keep /design-lab untouched)
- [x] Copy product photo assets for the new lab
- [x] Install heic2any and pdfjs-dist if missing
- [x] Isolate lab styles under a page wrapper
- [x] Add "Design Lab" link to desktop and mobile nav pointing to /designlab
- [x] Verify /designlab on desktop and mobile in preview (no publish)
- [x] Mobile /designlab: page scrolls from preview through full quote panel at 390x844 and 360x740; bottom tool rail full width
- [x] Run build/type check and verify /designlab desktop + mobile

## Design Lab orders
- [x] Order-submission function code with validation, pricing check, file checks, retry safety and emails
- [x] `design_orders` table (service role only) and private `design-orders` storage bucket
- [x] Checkout helper code: production PDF builder and order helpers in src/pages/designlab (not yet used by the page)
- [x] Deploy `submit-design-order` (invalid-payload and CORS calls verified)
- [x] Redirect /design-lab to /designlab keeping the query string (verified in browser)
- [x] Function tests (10 passed), privacy checks on table and bucket
- [x] Checkout form on /designlab: browser run-through with the order request intercepted, desktop 1280x1800 and mobile 390x844 — 20 passed, 0 failed (validation, CSV Size rule, row count, four-view PDF + CSV + artwork sent, loading state, retry with same id, success, no overflow)
- [x] Fixed: "Please check the highlighted details" stayed on screen after the details were corrected
- [x] Project lint: order/Design Lab files clean (2 errors fixed); 29 errors + 15 warnings remain in older, unrelated files
- [x] Production build passes; function tests 10 passed; live function invalid-data and CORS checks pass; table and bucket private and empty
- [ ] Owner decision: how long staff file links in the order email should last (currently 7 days)
- [ ] Not published — waiting for the owner's go-ahead

## Design Lab order fixes (11 Dec 2026)
- [x] Cause found: order emails were rejected because the configured sender was a gmail.com address; the PDFs of both test orders were saved correctly in private storage
- [x] Emails now always sent from the verified uniformconnectuae.com address; tests with a stand-in mail provider (4 passed)
- [x] Orders without a complete Front/Left/Right/Back production PDF are rejected (function tests 15 passed; mocked browser checkout 4 checks passed)
- [x] Order function redeployed with these fixes
- [ ] Optional, owner: change the `RESEND_FROM_EMAIL` secret to an @uniformconnectuae.com address (it is ignored while it is a gmail.com address)
- [ ] The two existing test orders never got their emails; not re-sent (waiting for the owner's decision)

## Existing Stripe account payments
- [x] Connect the owner's existing Stripe account (no Cloud migration).
- [x] Add private approval/payment/reference and webhook receipt tables.
- [x] Securely replace the Stripe key at the owner's request; support restricted test keys and block checkout without both credentials.
- [x] Implement operator approval, hosted one-time AED test checkout and signed webhook confirmation; all three payment functions deployed.
- [x] Verify restricted test-key guard and disabled checkout: 28 payment tests + 26 existing order tests passed; phone/desktop lock checks 8 passed; function type-check and focused lint passed.
- [ ] End-to-end Stripe sandbox payment and corresponding webhook delivery — waits for webhook secret and authorized payment operator; no real submissions or emails during this stage.
- [ ] Authorize payment operator — waiting for the owner's existing account email.
- [ ] Configure Stripe test webhook signing secret — waiting for endpoint deployment and owner's Stripe configuration.
- [ ] Future stage (not part of current payment rollout): school sign-in and individual student shares, e.g. 100 hoodies at AED 120, each student pays AED 120.


## Preview-only Design Lab Stripe checkout
- [x] Reuse existing validation, private files, manual approval, hosted AED checkout and signed event processing.
- [x] Isolate test orders and restrict test emails to the approved inbox. See [setup and verification](docs/design-lab-sandbox.md).
- [x] Check types, build, server tests, browser flow with intercepted services and a disposable PostgreSQL database.
- [ ] Owner-side verified Auth grants and approved backend deployment.
- [ ] Confirm webhook destination, test inbox delivery and stored statuses against the connected Stripe sandbox and external Supabase project.
- Publication and live payments remain out of scope.


## Live Stripe payments on uniformconnectuae.com (17 Dec 2026)
- [x] Payment records accept live payments; real orders take live payments only, test orders test payments only (throwaway-database checks passed, existing sandbox checks still pass).
- [x] Live checkout, private payment page, operator approval and signed live webhook confirmation built on the existing functions; all four functions deployed with live checkout switched off.
- [x] Live orders keep the normal customer and team emails; a confirmed live payment sends the customer's payment letter and a team notice once each.
- [x] Checks: 72 function tests passed; 11 browser checks of the live screens passed with Stripe and the order desk replaced by stand-ins; deployed functions report live credentials saved and live checkout off.
- [x] Owner saved the live Stripe key and live webhook signing secret.
- [x] Internal AED 5 live test for the owner's payment operator account only: kept apart from uniform orders, marked INTERNAL TEST in Stripe, on screen and in both emails; functions deployed. Checks: 75 function tests, throwaway-database rules, 7 browser checks with stand-ins.
- [ ] Owner runs the AED 5 internal test on the live website and confirms it succeeded — needs the website published by the owner and a real card.
- [ ] Owner publishes the website (not done automatically).
- [ ] Switch live checkout on (`UC_LIVE_CHECKOUT=true`) — waits for the owner confirming the internal test succeeded.
- [ ] First real payment to prove the live key's permissions, webhook delivery and payment emails — waits for the switch; needs a real card.
