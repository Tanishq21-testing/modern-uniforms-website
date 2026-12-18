alter table public.design_orders add column checkout_draft boolean not null default false,
 add column student_roster jsonb;
create table public.student_dues(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.design_orders(id),
 email text not null, size text not null, amount integer not null check(amount>0),
 invited_at timestamptz, attempt integer not null default 0,
 session_id text unique, intent text unique, event_id text unique,
 paid_at timestamptz, receipt_at timestamptz,
 unique(order_id,email),
 check ((paid_at is null and intent is null and event_id is null) or
   (paid_at is not null and intent is not null and event_id is not null and session_id is not null))
);
create index student_email on public.student_dues(email);
alter table public.student_dues enable row level security;
revoke all on public.student_dues from public,anon,authenticated;
grant select,update on public.student_dues to service_role;

create function public.seed_dues() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.csv_path is null or new.customer_id is null or new.quantity<>jsonb_array_length(new.student_roster)
   or new.total_amount<>new.unit_price*new.quantity or new.unit_price*100<>round(new.unit_price*100)
   or new.checkout_draft then raise exception 'Invalid group'; end if;
 insert into public.student_dues(order_id,email,size,amount)
 select new.id,x.email,x.size,new.unit_price*100 from jsonb_to_recordset(new.student_roster) x(email text,size text);
 return new;
end $$;
create trigger seed_dues after insert on public.design_orders for each row
 when(new.student_roster is not null) execute function public.seed_dues();

-- Keep the payment lock and the fulfillment lock on the same parent.
create function public.guard_group() returns trigger language plpgsql security definer set search_path='' as $$
declare d public.design_orders;
begin
 if tg_table_name='order_payments' then
   if exists(select from public.design_orders where id=new.design_order_id and student_roster is not null)
     then raise exception 'Student payments only'; end if;
   return new;
 end if;
 select * into strict d from public.design_orders where id=new.order_id for update;
 if d.student_roster is not null then
   if new.stage='cancelled' and exists(select from public.order_journal where order_id=d.id and stage='approved')
     then raise exception 'Reconcile open collections first'; end if;
   if new.stage='production' and (select count(*) from public.student_dues where order_id=d.id and paid_at is not null)<>d.quantity
     then raise exception 'Outstanding payments'; end if;
 end if;
 return new;
end $$;
create trigger prevent_group_invoice before insert on public.order_payments for each row
 when(new.design_order_id is not null) execute function public.guard_group();
create trigger guard_group_stage before insert on public.order_journal for each row
 when(new.stage is not null) execute function public.guard_group();

create function public.settle_student(due uuid, sid text, amount_paid integer, live boolean, pi text, evt text)
returns void language plpgsql security definer set search_path='' as $$
declare d public.design_orders; s public.student_dues;
begin
 select * into strict d from public.design_orders where id=(select order_id from public.student_dues where id=due) for update;
 select * into strict s from public.student_dues where id=due for update;
 if d.is_test is distinct from (not live) or s.session_id is distinct from sid or sid is null
    or s.amount is distinct from amount_paid or (s.paid_at is not null and s.intent is distinct from pi)
    or not exists(select from public.order_journal where order_id=d.id and stage='approved')
    or exists(select from public.order_journal where order_id=d.id and stage='cancelled')
    then raise exception 'Invalid settlement'; end if;
 if s.paid_at is not null then return; end if;
 update public.student_dues set paid_at=clock_timestamp(),intent=pi,event_id=evt where id=due;
 if (select count(*) from public.student_dues where order_id=d.id and paid_at is not null)=d.quantity then
   update public.design_orders set status=case when d.is_test then 'test_paid' else 'paid' end where id=d.id;
 end if;
end $$;
revoke all on function public.seed_dues(),public.guard_group(),public.settle_student(uuid,text,integer,boolean,text,text) from public,anon,authenticated;
grant execute on function public.settle_student(uuid,text,integer,boolean,text,text) to service_role;
create or replace view public.portal_orders with (security_invoker=true) as
select d.id,d.order_number,d.created_at,d.school_or_company_name as company,d.phone,d.contact_email as email,
  d.delivery_area,d.product_name as product,d.product_code,d.quantity,d.unit_price,d.total_amount as amount,
  d.is_test,case when d.is_test then d.test_owner else d.customer_id end as owner_id,
  d.customization_row_count as rows_count,d.pdf_path is not null as has_pdf,
  d.customization_row_count>0 or d.csv_path is not null or (d.is_test and d.direct_token_hash is null) as review,
  case when d.student_roster is not null then case when g.n=d.quantity then 'paid' else 'collecting' end when p.status='paid' and not p.verified then 'unverified' else coalesce(p.status,'unpaid') end as payment,
  case when g.n=d.quantity then g.last_paid when p.verified then p.paid_at end as paid_at,
  case when p.verified then p.stripe_payment_intent_id end as reference,
  case when p.approval_source='operator' then p.approved_at end as reviewed_at,
  p.approved_at as requested_at,
  coalesce(j.stages,'{}'::jsonb) as stages,
 case when d.student_roster is not null then g.n end as paid_count, g.times as student_payments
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
) j on true
left join lateral (select count(*) n,max(paid_at) last_paid,jsonb_agg(paid_at) times from public.student_dues
 where order_id=d.id and paid_at is not null) g on true
where not d.checkout_draft or p.verified;
revoke all on public.portal_orders from public,anon,authenticated,service_role;

-- Only the Edge Function can call this. p_actor comes from Auth.getUser, never request JSON.
create or replace function public.order_portal(p_actor uuid,p_admin boolean,p_order uuid default null,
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
          then case when not r.is_test or r.paid_count is not null then 'approved' end
        when r.paid_at is not null or (not r.is_test and r.paid_count is null) then 'production'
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
    select to_jsonb(o) || jsonb_build_object('design',d.design_config,
      'roster',(select jsonb_agg(jsonb_build_object('email',email,'size',size,'paid',paid_at,'invited',invited_at,
        'reference',case when p_admin then intent end) order by email) from public.student_dues where order_id=d.id),'pdf',d.pdf_path,
      'csv',case when p_admin then d.csv_path end,'artwork',case when p_admin then d.artwork_paths end,
      'notes',case when p_admin then (select jsonb_agg(jsonb_build_object('body',note,'at',created_at) order by id desc)
        from public.order_journal where order_id=d.id and note is not null) end)
    into result from public.portal_orders o join public.design_orders d on d.id=o.id
    where o.id=p_order and (p_admin or o.owner_id=p_actor);
    if result is null then raise insufficient_privilege; end if;
    return result;
  end if;
  select jsonb_build_object('admin',privileged,
    'dues',case when not p_admin then (select jsonb_agg(jsonb_build_object('id',s.id,'number',o.order_number,
      'product',o.product,'size',s.size,'amount',s.amount,'paid',s.paid_at,'test',o.is_test,'stages',o.stages)
      order by o.created_at desc) from public.student_dues s join public.portal_orders o on o.id=s.order_id
      join auth.users u on u.id=p_actor and lower(u.email)=s.email
      where o.stages ? 'approved' and not (o.stages ? 'cancelled')) end,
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


create function public.student_open(target uuid) returns boolean language sql security definer set search_path='' as $$
 select exists(select from public.order_journal where order_id=target and stage='approved')
 and not exists(select from public.order_journal where order_id=target and stage='cancelled');
$$;
revoke all on function public.student_open(uuid) from public,anon,authenticated;
grant execute on function public.student_open(uuid) to service_role;
