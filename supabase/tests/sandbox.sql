-- Only on a disposable empty PostgreSQL database, with psql from the repository root.
begin;
create role service_role;
create role anon;
create role authenticated;
create table public.orders (id uuid primary key);
\i supabase/migrations/20261205211236_3b340eb7-5b47-4ce6-ae6d-81ae941f741f.sql
\i supabase/migrations/20261216200136_0564246e-a850-4d87-b0d7-bd8037868a10.sql
\i supabase/migrations/20261216200152_8f629f6c-7073-46fd-8ff5-3c54ab870e22.sql
\i supabase/migrations/20261217010000_design_lab_sandbox.sql
do $$
declare
  u uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  m uuid := gen_random_uuid();
  p uuid;
begin
  assert not has_table_privilege('authenticated','public.payment_operators','INSERT');
  assert not has_table_privilege('anon','public.design_test_mail','SELECT');
  insert into public.payment_operators(user_id) values(u);
  insert into public.design_orders(id,order_number,status,school_or_company_name,contact_email,
    phone,delivery_area,product_code,product_name,quantity,unit_price,total_amount,design_config,
    pdf_path,is_test,test_owner,test_fingerprint,direct_token_hash) values
    (d,'TEST-1','test_awaiting_payment','Test','test@example.invalid','0000000','Dubai',
    'H2001','Hoodie',25,120,3000,'{}','test.pdf',true,u,'one',repeat('a',64)),
    (m,'TEST-2','test_review','Test','test@example.invalid','0000000','Dubai',
    'H2001','Hoodie',25,120,3000,'{}','test.pdf',true,u,'two',null);
  insert into public.design_orders select * from public.design_orders where id=d on conflict do nothing;
  assert (select count(*)=1 from public.order_payments);
  assert (select count(*)=4 from public.design_test_mail);
  select id into strict p from public.order_payments where design_order_id=d and amount_minor=300000;
  update public.order_payments set status='pending', stripe_session_id='cs_test_1' where id=p;
  -- A cancellation or card decline has no success webhook.
  assert (select status='test_awaiting_payment' from public.design_orders where id=d);
  begin
    perform public.apply_stripe_payment_event('bad',p,'checkout.session.completed','cs_test_1',1,'aed','pi_1','paid');
    raise exception 'Accepted tampered amount';
  exception when raise_exception then if sqlerrm <> 'Payment event mismatch' then raise; end if; end;
  perform public.apply_stripe_payment_event('ok',p,'checkout.session.completed','cs_test_1',300000,'aed','pi_1','paid');
  perform public.apply_stripe_payment_event('ok',p,'checkout.session.completed','cs_test_1',300000,'aed','pi_1','paid');
  perform public.apply_stripe_payment_event('late',p,'checkout.session.expired','cs_test_1',300000,'aed',null,'expired');
  assert (select status='paid' from public.order_payments where id=p);
  assert (select status='test_paid' from public.design_orders where id=d);
  assert (select count(*)=1 from public.design_test_mail where kind='paid');
  assert (select count(*)=2 from public.stripe_payment_events);
  begin
    update public.design_orders set status='new' where id=d;
    raise exception 'Test order entered fulfillment';
  exception when check_violation then null; end;
  insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash)
    values(m,'TEST-2','group',300000,u,repeat('b',64)) returning id into p;
  assert (select status='test_awaiting_payment' from public.design_orders where id=m);
  update public.order_payments set status='pending', stripe_session_id='cs_test_2' where id=p;
  perform public.apply_stripe_payment_event('fail',p,'checkout.session.async_payment_failed','cs_test_2',300000,'aed','pi_2','failed');
  assert (select status='test_failed' from public.design_orders where id=m);
  assert not exists (select from public.design_test_mail where design_order_id=m and kind='paid');
end $$;
rollback;
