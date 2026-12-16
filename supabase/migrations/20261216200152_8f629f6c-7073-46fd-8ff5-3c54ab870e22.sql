CREATE POLICY "Service manages payment approvals" ON public.order_payments FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE POLICY "Service manages payment operators" ON public.payment_operators FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE POLICY "Service manages webhook receipts" ON public.stripe_payment_events FOR ALL TO service_role USING(true) WITH CHECK(true);