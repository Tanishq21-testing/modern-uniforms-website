-- Live-payment rules. Only on a disposable empty PostgreSQL database, with psql from the repository root.
begin;
create role service_role;
create role anon;
create role authenticated;
create table public.orders (id uuid primary key);
\i supabase/migrations/20261205211236_3b340eb7-5b47-4ce6-ae6d-81ae941f741f.sql
\i supabase/migrations/20261216200136_0564246e-a850-4d87-b0d7-bd8037868a10.sql
\i supabase/migrations/20261216200152_8f629f6c-7073-46fd-8ff5-3c54ab870e22.sql
\i supabase/migrations/20261217010000_design_lab_sandbox.sql
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema storage;
create table storage.buckets(id text primary key,public boolean);
create table storage.objects(bucket_id text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant select on storage.objects to authenticated;
create policy mock_storage_read on storage.objects for select to authenticated using(true);
insert into storage.objects values('design-orders'),('unrelated');

create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz,
  banned_until timestamptz, raw_user_meta_data jsonb, phone text, created_at timestamptz default now());
create table public.companies(id uuid primary key,name text);
create table public.profiles(id uuid primary key,company_id uuid);
grant select on public.profiles to authenticated;
create policy mock_profile_read on public.profiles for select to authenticated using(true);
create table public.schools(id uuid primary key,name text,created_at timestamptz);
\i supabase/migrations/20261217130000_order_portal.sql
\i supabase/migrations/20261217104251_f5295f43-7bd0-494b-8dd1-e938091dfe7b.sql
\i supabase/migrations/20261217111135_df90def9-8b50-4c34-88b0-cd80f1959455.sql
do $$
declare
  u uuid := gen_random_uuid();
  d uuid := gen_random_uuid();   -- real standard order
  c uuid := gen_random_uuid();   -- real order with a customization list
  g uuid := gen_random_uuid();   -- real guest order
  t uuid := gen_random_uuid();   -- sandbox order
  p uuid; q uuid;
  refused boolean;
begin
  insert into auth.users(id,email,email_confirmed_at) values (u,'operator@example.invalid',now());
  insert into public.payment_operators(user_id) values (u);
  insert into public.design_orders(id,order_number,customer_id,school_or_company_name,contact_email,phone,delivery_area,
    product_code,product_name,quantity,unit_price,total_amount,pdf_path,customization_row_count,csv_path) values
    (d,'UC-1',u,'School','buyer@example.invalid','1','Dubai','H2001','Hoodie',25,120,3000,'d/production.pdf',0,null),
    (c,'UC-2',u,'School','buyer@example.invalid','1','Dubai','H2001','Hoodie',25,120,3000,'c/production.pdf',25,'c/customization.csv'),
    (g,'UC-3',null,'School','buyer@example.invalid','1','Dubai','H2001','Hoodie',25,120,3000,'g/production.pdf',0,null);
  insert into public.design_orders(id,order_number,is_test,test_owner,test_fingerprint,status,school_or_company_name,contact_email,phone,
    delivery_area,product_code,product_name,quantity,unit_price,total_amount,pdf_path) values
    (t,'TEST-1',true,u,'f','test_review','School','buyer@example.invalid','1','Dubai','H2001','Hoodie',25,120,3000,'test/t/production.pdf');

  -- A real order never takes a test payment, and a test order never takes a live payment.
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash)
    values (d,'UC-1','group',300000,u,'sandbox-on-real');
  exception when others then refused := true; end;
  assert refused, 'sandbox payment on a real order';
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
    values (t,'TEST-1','group',300000,u,'live-on-test','live');
  exception when others then refused := true; end;
  assert refused, 'live payment on a test order';

  -- The amount is the order's own total; a customization list or a guest order cannot skip approval.
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approval_source,token_hash,environment)
    values (d,'UC-1','group',299900,'direct','wrong-amount','live');
  exception when others then refused := true; end;
  assert refused, 'wrong amount';
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approval_source,token_hash,environment)
    values (c,'UC-2','group',300000,'direct','direct-custom','live');
  exception when others then refused := true; end;
  assert refused, 'direct payment for a customized order';
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approval_source,token_hash,environment)
    values (g,'UC-3','group',300000,'direct','direct-guest','live');
  exception when others then refused := true; end;
  assert refused, 'direct payment for a guest order';

  -- Standard order: one live payment, confirmed only by a stored Stripe event.
  insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approval_source,token_hash,environment)
    values (d,'UC-1','group',300000,'direct','direct-ok','live') returning id into p;
  assert (select status from public.design_orders where id=d)='awaiting_payment';
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
    values (d,'UC-1','group',300000,u,'second','live');
  exception when unique_violation then refused := true; end;
  assert refused, 'second active payment for one order';
  update public.order_payments set stripe_session_id='cs_live_1', status='pending' where id=p;
  refused := false;
  begin update public.order_payments set status='paid', paid_at=now(), stripe_payment_intent_id='pi_1' where id=p;
  exception when others then refused := true; end;
  assert refused, 'paid without a Stripe event';
  refused := false;
  begin perform public.apply_stripe_payment_event('evt_bad',p,'checkout.session.completed','cs_live_1',1,'aed','pi_1','paid');
  exception when others then refused := true; end;
  assert refused, 'event with a different amount';
  perform public.apply_stripe_payment_event('evt_1',p,'checkout.session.completed','cs_live_1',300000,'aed','pi_1','paid');
  assert (select status='paid' and paid_at is not null and stripe_payment_intent_id='pi_1' from public.order_payments where id=p);
  assert (select status from public.design_orders where id=d)='paid';
  -- A repeated delivery and a late expiry change nothing.
  perform public.apply_stripe_payment_event('evt_1',p,'checkout.session.completed','cs_live_1',300000,'aed','pi_1','paid');
  perform public.apply_stripe_payment_event('evt_2',p,'checkout.session.expired','cs_live_1',300000,'aed',null,'expired');
  assert (select status from public.order_payments where id=p)='paid';
  assert (select count(*) from public.stripe_payment_events where payment_id=p and event_id='evt_1')=1;
  assert (select payment='paid' and paid_at is not null and reference='pi_1' from public.portal_orders where id=d);
  refused := false;
  begin insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
    values (d,'UC-1','group',300000,u,'after-paid','live');
  exception when others then refused := true; end;
  assert refused, 'new payment for a paid order';

  -- Customized order: operator approval, an expired session frees it for a new approval.
  insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
    values (c,'UC-2','group',300000,u,'operator-1','live') returning id into q;
  update public.order_payments set stripe_session_id='cs_live_2', status='pending' where id=q;
  perform public.apply_stripe_payment_event('evt_3',q,'checkout.session.expired','cs_live_2',300000,'aed',null,'expired');
  assert (select status from public.order_payments where id=q)='expired';
  assert (select status from public.design_orders where id=c)='new';
  insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
    values (c,'UC-2','group',300000,u,'operator-2','live');
  assert (select status from public.design_orders where id=c)='awaiting_payment';
  -- The sandbox order is untouched by all of the above.
  assert (select status from public.design_orders where id=t)='test_review';

  -- Internal AED 5 live test: a live payment of exactly AED 5.00 by a payment operator, never a uniform order.
  declare
    x uuid := gen_random_uuid(); stranger uuid := gen_random_uuid(); tp uuid; orders_before bigint;
  begin
    select count(*) into orders_before from public.design_orders;
    insert into public.payment_live_tests(id,order_number,operator,contact_email) values (x,'UC-INTERNAL-TEST-ABC234',u,'owner@example.invalid');
    refused := false;
    begin insert into public.payment_live_tests(order_number,operator,contact_email,amount_minor) values ('UC-INTERNAL-TEST-ABC235',u,'o@example.invalid',300000);
    exception when others then refused := true; end;
    assert refused, 'internal test with another amount';
    refused := false;
    begin insert into public.order_payments(live_test_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
      values (x,'UC-INTERNAL-TEST-ABC234','individual',300000,u,'t-amount','live');
    exception when others then refused := true; end;
    assert refused, 'internal test payment with another amount';
    refused := false;
    begin insert into public.order_payments(live_test_id,order_number,order_kind,amount_minor,approved_by,token_hash)
      values (x,'UC-INTERNAL-TEST-ABC234','individual',500,u,'t-sandbox');
    exception when others then refused := true; end;
    assert refused, 'internal test as a sandbox payment';
    refused := false;
    begin insert into public.order_payments(live_test_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
      values (x,'UC-INTERNAL-TEST-ABC234','individual',500,stranger,'t-stranger','live');
    exception when others then refused := true; end;
    assert refused, 'internal test approved by someone else';
    refused := false;
    begin insert into public.order_payments(live_test_id,design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
      values (x,c,'UC-INTERNAL-TEST-ABC234','individual',500,u,'t-both','live');
    exception when others then refused := true; end;
    assert refused, 'internal test attached to a uniform order';
    insert into public.order_payments(live_test_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
      values (x,'UC-INTERNAL-TEST-ABC234','individual',500,u,'t-ok','live') returning id into tp;
    refused := false;
    begin insert into public.order_payments(live_test_id,order_number,order_kind,amount_minor,approved_by,token_hash,environment)
      values (x,'UC-INTERNAL-TEST-ABC234','individual',500,u,'t-second','live');
    exception when unique_violation then refused := true; end;
    assert refused, 'second payment for one internal test';
    update public.order_payments set stripe_session_id='cs_live_t', status='pending' where id=tp;
    refused := false;
    begin update public.order_payments set status='paid', paid_at=now(), stripe_payment_intent_id='pi_t' where id=tp;
    exception when others then refused := true; end;
    assert refused, 'internal test paid without a Stripe event';
    refused := false;
    begin update public.order_payments set amount_minor=100 where id=tp;
    exception when others then refused := true; end;
    assert refused, 'internal test amount changed';
    perform public.apply_stripe_payment_event('evt_t',tp,'checkout.session.completed','cs_live_t',500,'aed','pi_t','paid');
    assert (select status='paid' and paid_at is not null from public.order_payments where id=tp);
    -- Nothing reached the uniform orders or the production desk.
    assert (select count(*) from public.design_orders)=orders_before;
    assert not exists(select from public.portal_orders where order_number like 'UC-INTERNAL-TEST-%');
    assert not exists(select from public.order_journal where order_id=x);
  end;
  raise notice 'live payment rules: all checks passed';
end $$;
\i supabase/migrations/20261219010000_student_payments.sql
do $$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); g uuid:=gen_random_uuid();
 student record; n integer:=0; blocked boolean:=false;
begin
 insert into auth.users(id,email,email_confirmed_at) values(a,'admin@example.invalid',now()),(b,'s1@example.invalid',now());
 insert into public.portal_admins(user_id) values(a);
 insert into public.design_orders(id,order_number,customer_id,school_or_company_name,contact_email,phone,delivery_area,
   product_code,product_name,quantity,unit_price,total_amount,pdf_path,customization_row_count,csv_path,student_roster)
 values(g,'UC-GROUP',a,'School','admin@example.invalid','1','Dubai','H2001','Hoodie',50,120,6000,'a.pdf',50,'a.csv',
   (select jsonb_agg(jsonb_build_object('size','M','email','s'||i||'@example.invalid')) from generate_series(1,50) i));
 assert not public.student_open(g);
 assert not has_table_privilege('authenticated','public.student_dues','select');
 perform public.order_portal(a,true,g,'approved');
 assert public.student_open(g);
 assert jsonb_array_length(public.order_portal(b,false)->'dues')=1;
 assert jsonb_array_length(public.order_portal(b,false)->'orders')=0;
 update public.student_dues set session_id='cs_live_'||id where order_id=g;
 for student in select * from public.student_dues where order_id=g loop
   if n=49 then
     begin
       perform public.order_portal(a,true,g,'production');
     exception when others then blocked:=true; end;
     assert blocked;
     assert (public.order_portal(a,true,g)->>'paid_count')::int=49;
   end if;
   perform public.settle_student(student.id,student.session_id,12000,true,'pi_'||n,'evt_'||n);
   perform public.settle_student(student.id,student.session_id,12000,true,'pi_'||n,'evt_'||n);
   n:=n+1;
 end loop;
 assert n=50;
 assert public.order_portal(a,true,g)->>'payment'='paid';
 perform public.order_portal(a,true,g,'production');
end $$;
rollback;
