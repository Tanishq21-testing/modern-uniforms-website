# submit-design-order

For preview tests use [the sandbox guide](../../../docs/design-lab-sandbox.md). Test orders require a verified operator, use `sandbox_payload` instead of `payload` and have a separate file prefix and email queue.

Public storefront endpoint for Design Lab orders. It accepts `multipart/form-data`:

| Field | Required | Notes |
|---|---|---|
| `payload` | yes | JSON: `submission_id` (UUID, reused on every retry of one checkout), `customer` (`school_or_company_name`, `contact_email`, `phone`, `delivery_area`), `product` (`hoodie`, `varsity`, `sweater` or `tshirt`), `quantity`, `unit_price`, `total_amount`, `design_config` |
| `pdf` | yes | Production PDF showing exactly Front, Left, Right and Back, up to 20 MB; an order without it is rejected |
| `csv` | no | Customization sheet with a `Size` column, up to 1 MB and 5000 rows |
| `artwork` | no | Up to 10 files (JPG, PNG, HEIC, PDF), 15 MB each |

Files are stored at `design-orders/<order id>/<attempt id>/…`. The order row is saved before any email is sent.

## Backend it needs (create from the main project, not from a draft)

Both already exist in the connected project.

1. A **private** storage bucket named `design-orders` with no policies on `storage.objects` for it, so only the service role can read, write or list.
2. This table:

```sql
create table public.design_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  status text not null default 'new',
  school_or_company_name text not null,
  contact_email text not null,
  phone text not null,
  delivery_area text not null,
  product_code text not null,
  product_name text not null,
  quantity integer not null,
  unit_price numeric not null,
  total_amount numeric not null,
  design_config jsonb not null default '{}'::jsonb,
  customization_row_count integer not null default 0,
  csv_path text,
  pdf_path text,
  artwork_paths jsonb not null default '[]'::jsonb,
  notification_status text not null default 'pending',
  notification_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Service role only: no anon or authenticated grants and no policies, so public visitors cannot read or change orders.
grant all on public.design_orders to service_role;
alter table public.design_orders enable row level security;

create index design_orders_created_at_idx on public.design_orders (created_at desc);
create index design_orders_status_idx on public.design_orders (status);
create index design_orders_contact_email_idx on public.design_orders (contact_email);
create index design_orders_notification_status_idx on public.design_orders (notification_status) where notification_status <> 'sent';
```

## Email

Order emails are sent from the verified `uniformconnectuae.com` domain. `RESEND_FROM_EMAIL` is used only when it is an address on that domain; otherwise `no-reply@uniformconnectuae.com` is used.
