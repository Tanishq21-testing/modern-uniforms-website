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
- [x] Order-submission function code with validation, pricing check, file checks, retry safety and emails (not deployed)
- [ ] Orders table and private `design-orders` storage — blocked: must be created from the main project, not a draft
- [ ] Deploy the order-submission function — blocked: not possible from a draft
- [ ] Two-column checkout, customization CSV with Size, four-view PDF — blocked: waiting for the owner's answer (upload newer lab or build here) and which page
- [ ] Connect checkout to the function with loading, success (order number) and retry states — blocked on the item above
