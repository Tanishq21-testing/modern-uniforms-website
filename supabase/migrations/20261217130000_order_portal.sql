-- Restrict existing permissive policies too, without granting new browser privileges.
alter table public.profiles enable row level security;
create policy portal_profile_owner on public.profiles as restrictive for all to anon,authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));
create policy portal_files_private on storage.objects as restrictive for all to anon,authenticated
  using (bucket_id is distinct from 'design-orders') with check (bucket_id is distinct from 'design-orders');
do $$
begin
  if exists(select from storage.buckets where id='design-orders' and public) then
    raise exception 'design-orders must be private before enabling the portal';
  end if;
end $$;

-- Private service-only portal. Existing guest orders need explicit ownership review.
alter table public.design_orders add column customer_id uuid references auth.users(id) on delete set null;
create index design_orders_customer on public.design_orders(customer_id);
create table public.portal_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
create table public.order_journal (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.design_orders(id),
  actor uuid references auth.users(id) on delete set null,
  stage text check(stage in ('approved','production','quality','dispatched','delivered','cancelled')),
  note text check(length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(stage,note)=1),
  unique(order_id,stage)
);
alter table public.portal_admins enable row level security;
alter table public.order_journal enable row level security;
revoke all on public.portal_admins,public.order_journal from public,anon,authenticated,service_role;
-- Pin the single confirmed operator by email digest, then authorize by immutable UID.
insert into public.portal_admins(user_id)
select u.id from auth.users u join public.payment_operators p on p.user_id=u.id
where u.email_confirmed_at is not null and u.deleted_at is null
and encode(sha256(convert_to(lower(u.email),'UTF8')),'hex') =
'f885b8bdfd8747b006110b8c84a2ef348578d789e115627a7e5e609a97cdcb1d';

-- A cancelled order cannot acquire a payment request via the old approval screen.
create function public.guard_cancelled_design() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.design_orders where id=new.design_order_id for update;
  if exists(select from public.order_journal where order_id=new.design_order_id and stage='cancelled')
  then raise exception 'Order cancelled'; end if;
  return new;
end $$;
revoke all on function public.guard_cancelled_design() from public,anon,authenticated;
create trigger guard_cancelled_design before insert on public.order_payments
for each row when(new.design_order_id is not null) execute function public.guard_cancelled_design();

-- Payment proof comes exclusively from the existing signed-event workflow.
create view public.portal_orders with (security_invoker=true) as
select d.id,d.order_number,d.created_at,d.school_or_company_name as company,d.phone,d.contact_email as email,
  d.delivery_area,d.product_name as product,d.product_code,d.quantity,d.unit_price,d.total_amount as amount,
  d.is_test,case when d.is_test then d.test_owner else d.customer_id end as owner_id,
  d.customization_row_count as rows_count,d.pdf_path is not null as has_pdf,
  d.customization_row_count>0 or d.csv_path is not null or (d.is_test and d.direct_token_hash is null) as review,
  case when p.status='paid' and not p.verified then 'unverified' else coalesce(p.status,'unpaid') end as payment,
  case when p.verified then p.paid_at end as paid_at,
  case when p.verified then p.stripe_payment_intent_id end as reference,
  case when p.approval_source='operator' then p.approved_at end as reviewed_at,
  p.approved_at as requested_at,
  coalesce(j.stages,'{}'::jsonb) as stages
from public.design_orders d
left join lateral (
  select t.*, (t.status='paid' and t.paid_at is not null and t.stripe_payment_intent_id is not null
    and exists(select from public.stripe_payment_events e where e.payment_id=t.id
      and e.event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded'))) as verified
  from public.order_payments t where t.design_order_id=d.id and t.order_number=d.order_number
    and t.environment=case when d.is_test then 'sandbox' else 'live' end
    and t.currency='aed' and t.amount_minor=d.total_amount*100
  order by (t.status='paid') desc, (t.status in ('pending','approved')) desc,t.created_at desc limit 1
) p on true
left join lateral (
  select jsonb_object_agg(stage,created_at) stages from public.order_journal where order_id=d.id and stage is not null
) j on true;
revoke all on public.portal_orders from public,anon,authenticated,service_role;

-- Only the Edge Function can call this. p_actor comes from Auth.getUser, never request JSON.
create function public.order_portal(p_actor uuid,p_admin boolean,p_order uuid default null,
  p_stage text default null,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  privileged boolean;
  r public.portal_orders;
  expected text;
  result jsonb;
begin
  if not exists(select from auth.users where id=p_actor and email_confirmed_at is not null
    and deleted_at is null and (banned_until is null or banned_until<=now())) then
    raise insufficient_privilege; end if;
  privileged := exists(select from public.portal_admins where user_id=p_actor);
  if p_admin is null or (p_admin and not privileged) then raise insufficient_privilege; end if;
  if p_stage is not null or p_note is not null then
    if not p_admin or p_order is null or num_nonnulls(p_stage,p_note)<>1 then raise insufficient_privilege; end if;
    perform 1 from public.design_orders where id=p_order for update;
    select * into strict r from public.portal_orders where id=p_order;
    if p_stage is not null then
      if r.stages ?| array['cancelled','delivered'] then raise exception 'Closed'; end if;
      expected := case
        when r.stages ? 'dispatched' then 'delivered'
        when r.stages ? 'quality' then 'dispatched'
        when r.stages ? 'production' then 'quality'
        when r.review and r.reviewed_at is null and not (r.stages ? 'approved')
          then case when not r.is_test then 'approved' end
        when r.paid_at is not null or not r.is_test then 'production'
      end;
      if p_stage='cancelled' then
        if exists(select from public.order_payments where design_order_id=p_order and status in ('approved','pending'))
          then raise exception 'Payment still active'; end if;
      elsif p_stage is distinct from expected then raise exception 'Invalid stage'; end if;
    end if;
    insert into public.order_journal(order_id,actor,stage,note) values(p_order,p_actor,p_stage,p_note);
    return '{"ok":true}';
  end if;
  if p_order is not null then
    -- Explicit fields only. Never expose notification contents, payment tokens or private notes to customers.
    select to_jsonb(o) || jsonb_build_object('design',d.design_config,'pdf',d.pdf_path,
      'csv',case when p_admin then d.csv_path end,'artwork',case when p_admin then d.artwork_paths end,
      'notes',case when p_admin then (select jsonb_agg(jsonb_build_object('body',note,'at',created_at) order by id desc)
        from public.order_journal where order_id=d.id and note is not null) end)
    into result from public.portal_orders o join public.design_orders d on d.id=o.id
    where o.id=p_order and (p_admin or o.owner_id=p_actor);
    if result is null then raise insufficient_privilege; end if;
    return result;
  end if;
  select jsonb_build_object('admin',privileged,
    'orders',coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from public.portal_orders o
      where p_admin or o.owner_id=p_actor),'[]'),
    'people',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'created_at',u.created_at,
      'verified',u.email_confirmed_at is not null,'name',coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name'),
      'company',c.name,'phone',coalesce(nullif(u.phone,''),u.raw_user_meta_data->>'phone')) order by u.created_at desc)
      from auth.users u left join public.profiles f on f.id=u.id left join public.companies c on c.id=f.company_id
      where u.deleted_at is null and u.email is not null and (p_admin or u.id=p_actor)),'[]'),
    'schools',case when p_admin then coalesce((select jsonb_agg(jsonb_build_object('name',s.name,'created_at',s.created_at)
      order by s.name) from public.schools s),'[]') end) into result;
  return result;
end $$;
revoke all on function public.order_portal(uuid,boolean,uuid,text,text) from public,anon,authenticated;
grant execute on function public.order_portal(uuid,boolean,uuid,text,text) to service_role;
