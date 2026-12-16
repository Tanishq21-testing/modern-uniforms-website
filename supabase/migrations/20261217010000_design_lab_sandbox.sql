-- Existing production orders remain outside this workflow. Only the service role
-- can insert a sandbox order. Its test state can never become a production state.
alter table public.design_orders
  add column is_test boolean not null default false,
  add column test_owner uuid,
  add column test_fingerprint text,
  add column direct_token_hash text,
  add constraint design_test_isolation check (
    (not is_test and test_owner is null and test_fingerprint is null and direct_token_hash is null
     and status not like 'test\_%' and order_number not like 'TEST-%')
    or (is_test and test_owner is not null and test_fingerprint is not null
      and order_number like 'TEST-%' and status in
      ('test_review','test_awaiting_payment','test_paid','test_expired','test_failed')
      and (direct_token_hash is null or direct_token_hash ~ '^[0-9a-f]{64}$'))
  );

alter table public.order_payments
  alter column approved_by drop not null,
  add column approval_source text not null default 'operator',
  add constraint payment_approval_source check (
    (approval_source='operator' and approved_by is not null) or
    (approval_source='direct' and approved_by is null and design_order_id is not null)
  );
create unique index payment_intent_once on public.order_payments(stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

create table public.design_test_mail (
  design_order_id uuid not null references public.design_orders(id),
  kind text not null check (kind in ('received','internal','paid')),
  payment_id uuid references public.order_payments(id),
  first_attempt timestamptz,
  sent_at timestamptz,
  -- Persist the first rendered body, including any time-limited links, across retries.
  body jsonb,
  primary key (design_order_id,kind),
  check ((kind='paid') = (payment_id is not null))
);
alter table public.design_test_mail enable row level security;
revoke all on public.design_test_mail, public.payment_operators,
  public.order_payments, public.stripe_payment_events from public, anon, authenticated;
grant select,insert,update on public.design_test_mail to service_role;
create policy "Service manages sandbox mail" on public.design_test_mail
  for all to service_role using (true) with check (true);

create function public.enqueue_test_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select from public.payment_operators where user_id = new.test_owner)
     or new.status <> (case when new.direct_token_hash is null then 'test_review' else 'test_awaiting_payment' end)
     or new.total_amount <> new.unit_price * new.quantity or new.pdf_path is null then
    raise exception 'Invalid sandbox submission';
  end if;
  insert into public.design_test_mail(design_order_id,kind)
    values (new.id,'received'),(new.id,'internal');
  if new.direct_token_hash is not null then
    insert into public.order_payments(design_order_id, order_number, order_kind, amount_minor,
                                     approval_source, token_hash)
      values (new.id, new.order_number, 'group', new.total_amount * 100,
              'direct', new.direct_token_hash);
  end if;
  return new;
end $$;
create trigger enqueue_test_order after insert on public.design_orders
  for each row when (new.is_test) execute function public.enqueue_test_order();

-- Runs in the same transaction as the existing locked webhook RPC. A paid
-- receipt can only be queued on the first transition to paid.
create function public.sync_test_payment() returns trigger
language plpgsql set search_path = '' as $$
declare
  d public.design_orders;
begin
  select * into d from public.design_orders where id = new.design_order_id for update;
  if not d.is_test then
    if new.approval_source='direct' then raise exception 'Requires a test order'; end if;
    return new; -- Never change a real order in response to a sandbox payment.
  end if;
  if new.environment <> 'sandbox' or new.currency <> 'aed'
    or new.order_number <> d.order_number or d.total_amount * 100 <> new.amount_minor
    or (tg_op='INSERT' and (new.status <> 'approved' or d.status='test_paid'))
    or (new.approval_source='direct' and new.token_hash is distinct from d.direct_token_hash)
    or (tg_op='INSERT' and new.approval_source='operator' and d.status not in ('test_review','test_expired','test_failed'))
    then raise exception 'Test payment mismatch'; end if;
  if tg_op='UPDATE' and old.status=new.status then return new; end if;
  if tg_op='UPDATE' and old.status in ('paid','revoked','expired','failed') then
    raise exception 'Terminal test payment';
  end if;
  if new.status='paid' then
    if new.paid_at is null or new.stripe_payment_intent_id is null
      or not exists (select from public.stripe_payment_events
        where payment_id=new.id and event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded'))
      then raise exception 'Missing payment evidence'; end if;
    insert into public.design_test_mail(design_order_id,kind,payment_id)
      values (d.id,'paid',new.id);
  end if;
  update public.design_orders set status = case new.status
    when 'paid' then 'test_paid'
    when 'expired' then 'test_expired'
    when 'failed' then 'test_failed'
    when 'revoked' then 'test_review'
    else 'test_awaiting_payment' end
    where id=d.id and status <> 'test_paid';
  return new;
end $$;
create trigger sync_test_payment after insert or update of status on public.order_payments
  for each row when (new.design_order_id is not null) execute function public.sync_test_payment();
revoke all on function public.enqueue_test_order(), public.sync_test_payment() from public,anon,authenticated;
