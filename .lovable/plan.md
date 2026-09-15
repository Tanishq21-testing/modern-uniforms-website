# Read-only production data inspection: 2026-09-14 Dubai calendar day

## Goal
Inspect the connected external Supabase database for rows created during `2026-09-13T20:00:00Z` to `2026-09-14T20:00:00Z` (the full 2026-09-14 Dubai calendar day).

## Tables to check
- `contact_page_leads`
- `consultation_leads`
- `graduation_leads`
- `referral_leads`
- `orders` (real orders) + associated `order_items`
- `fairgreen_demo_orders` (demo/test data, reported separately)

## Output
- Exact row counts per table.
- Full JSON row for every matching lead so contact details, school/company, request, `page_source`, referrer, campaign, and UTM fields can be summarized.
- For orders: timestamp, customer identity/contact, amount/status/items when available.
- Explicit zero counts when no rows exist.

## Constraints
- Read-only SELECT queries only.
- No code edits, no inserts/updates/deletes, no test data creation.
