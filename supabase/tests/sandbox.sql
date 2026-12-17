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
do $$
declare
  a uuid := gen_random_uuid();
  other_user uuid := gen_random_uuid();
  snapshot jsonb;
  u uuid := gen_random_uuid();
  d uuid := gen_random_uuid();
  m uuid := gen_random_uuid();
  p uuid;
begin
  insert into auth.users(id,email,email_confirmed_at) values
    (a,'admin@example.invalid',now()),(u,'owner@example.invalid',now()),(other_user,'test@example.invalid',now());
  insert into public.portal_admins(user_id) values(a);
  assert not has_function_privilege('authenticated','public.order_portal(uuid,boolean,uuid,text,text)','execute');
  assert not has_table_privilege('authenticated','public.portal_orders','select');
  assert not has_table_privilege('anon','public.portal_admins','insert');
  assert not has_table_privilege('authenticated','public.order_journal','insert');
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
  assert jsonb_array_length(public.order_portal(other_user,false)->'orders')=0;
  assert jsonb_array_length(public.order_portal(u,false)->'orders')=2;
  assert jsonb_array_length(public.order_portal(a,true)->'people')=3;
  assert jsonb_array_length(public.order_portal(u,false)->'people')=1;
  begin
    perform public.order_portal(other_user,false,d);
    raise exception 'Contact email matched someone else’s order';
  exception when insufficient_privilege then null; end;
  begin
    perform public.order_portal(u,true);
    raise exception 'Operator gained admin';
  exception when insufficient_privilege then null; end;
  begin
    perform public.order_portal(u,false,d,'production');
    raise exception 'Customer wrote status';
  exception when insufficient_privilege then null; end;
  begin
    perform public.order_portal(a,true,d,'paid');
    raise exception 'Admin forged payment';
  exception when raise_exception then if sqlerrm <> 'Invalid stage' then raise; end if; end;
  perform public.order_portal(a,true,d,null,'Internal only');
  assert public.order_portal(u,false,d)->>'notes' is null;
  assert public.order_portal(a,true,d)#>>'{notes,0,body}'='Internal only';
  assert public.order_portal(u,false,d)->>'paid_at' is null;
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
  snapshot := public.order_portal(u,false,d);
  assert snapshot->>'paid_at' is not null and snapshot->>'reference'='pi_1';
  assert (snapshot->>'review')::boolean=false;
  perform public.order_portal(a,true,d,'production');
  begin
    perform public.order_portal(a,true,d,'delivered');
    raise exception 'Skipped quality check';
  exception when raise_exception then if sqlerrm <> 'Invalid stage' then raise; end if; end;
  perform public.order_portal(a,true,d,'quality');
  perform public.order_portal(a,true,d,'dispatched');
  perform public.order_portal(a,true,d,'delivered');
  assert public.order_portal(u,false,d)#>>'{stages,delivered}' is not null;
  assert (select status='test_paid' from public.design_orders where id=d);
  update auth.users set email_confirmed_at=null where id=a;
  begin
    perform public.order_portal(a,true);
    raise exception 'Unverified admin';
  exception when insufficient_privilege then null; end;
  update auth.users set email_confirmed_at=now() where id=a;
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
  assert public.order_portal(u,false,m)->>'reviewed_at' is not null;
  assert public.order_portal(u,false,m)->>'paid_at' is null;
  perform public.order_portal(a,true,m,'cancelled');
  assert public.order_portal(u,false,m)#>>'{stages,cancelled}' is not null;
  begin
    insert into public.order_payments(design_order_id,order_number,order_kind,amount_minor,approved_by,token_hash)
    values(m,'TEST-2','group',300000,u,repeat('c',64));
    raise exception 'Cancelled payment reopened';
  exception when raise_exception then if sqlerrm <> 'Order cancelled' then raise; end if; end;
  assert not exists (select from public.design_test_mail where design_order_id=m and kind='paid');
end $$;
insert into public.profiles(id) values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
do $$
begin
  assert (select count(*)=1 and bool_and(id=auth.uid()) from public.profiles);
  assert (select count(*)=1 and bool_and(bucket_id='unrelated') from storage.objects);
end $$;
rollback;
