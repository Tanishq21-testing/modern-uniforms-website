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
- [ ] Deploy `submit-design-order` — stopped: credits ran out
- [ ] Checkout form on /designlab (details, standard/customized choice, CSV with Size, four-view PDF, artwork, loading, order number, safe retry) wired to the function — stopped: credits ran out
- [ ] Redirect /design-lab to /designlab — stopped: credits ran out
- [ ] Tests: function unit tests, lint, build, invalid-payload call, privacy checks on table and bucket — stopped: credits ran out
