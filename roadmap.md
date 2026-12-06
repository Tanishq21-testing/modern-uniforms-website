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
- [ ] Checkout form on /designlab is built and wired, build OK — browser run-through (validation, CSV Size, PDF, retry with same id, success, mobile) not finished: credits ran out. Script ready at /tmp/browser/checkout/check.py (may need recreating)
- [ ] Run project lint (`eslint .`) — not run: credits ran out
