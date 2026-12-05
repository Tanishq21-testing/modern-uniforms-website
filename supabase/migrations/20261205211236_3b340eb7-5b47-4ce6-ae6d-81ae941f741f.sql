CREATE TABLE public.design_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'new',
  school_or_company_name text NOT NULL,
  contact_email text NOT NULL,
  phone text NOT NULL,
  delivery_area text NOT NULL,
  product_code text NOT NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 25),
  unit_price numeric NOT NULL CHECK (unit_price >= 0),
  total_amount numeric NOT NULL CHECK (total_amount >= 0),
  design_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  customization_row_count integer NOT NULL DEFAULT 0 CHECK (customization_row_count >= 0),
  csv_path text,
  pdf_path text,
  artwork_paths jsonb NOT NULL DEFAULT '[]'::jsonb,
  notification_status text NOT NULL DEFAULT 'pending'
    CHECK (notification_status IN ('pending','sent','admin_failed','customer_failed','failed')),
  notification_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.design_orders IS 'Design Lab orders. id is the checkout submission id (idempotency key). Written only by the submit-design-order edge function with the service role.';

-- Service role only: no anon/authenticated privileges and no policies.
REVOKE ALL ON public.design_orders FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.design_orders TO service_role;

ALTER TABLE public.design_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.design_orders FORCE ROW LEVEL SECURITY;

CREATE INDEX design_orders_created_at_idx ON public.design_orders (created_at DESC);
CREATE INDEX design_orders_status_idx ON public.design_orders (status);
CREATE INDEX design_orders_contact_email_idx ON public.design_orders (contact_email);
CREATE INDEX design_orders_notification_status_idx ON public.design_orders (notification_status) WHERE notification_status <> 'sent';

CREATE OR REPLACE FUNCTION public.set_design_orders_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_design_orders_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER design_orders_set_updated_at
BEFORE UPDATE ON public.design_orders
FOR EACH ROW EXECUTE FUNCTION public.set_design_orders_updated_at();