# Project rules

- The /designlab page (src/pages/designlab/) is a port of a standalone lab; keep every one of its CSS rules prefixed with `.uc-designlab` and never add global selectors there. Why: its reset and layout styles must not leak into the rest of the website.
- Keep the older /design-lab page and its components separate from /designlab until the owner retires it. Why: the owner is reviewing the two side by side.
- Design Lab orders are written only by the `submit-design-order` edge function with the service role; the browser never reads or writes `design_orders` or the `design-orders` bucket. Why: orders hold customer contact details and must stay private.
- The function recomputes prices from its own table in `supabase/functions/submit-design-order/validation.ts`; change prices there and in the lab together. Why: a mismatch rejects every order.
