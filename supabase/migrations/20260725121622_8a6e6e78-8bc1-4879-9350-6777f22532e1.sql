DO $$
DECLARE pol record;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename='fairgreen_demo_orders' LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.fairgreen_demo_orders', pol.policyname);
  END LOOP;
END $$;

REVOKE SELECT ON public.fairgreen_demo_orders FROM anon;
REVOKE ALL ON public.fairgreen_demo_orders FROM authenticated;
GRANT INSERT ON public.fairgreen_demo_orders TO anon;
GRANT ALL ON public.fairgreen_demo_orders TO service_role;

ALTER TABLE public.fairgreen_demo_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can submit demo orders"
  ON public.fairgreen_demo_orders FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Only service role can read demo orders"
  ON public.fairgreen_demo_orders FOR SELECT
  TO service_role
  USING (true);