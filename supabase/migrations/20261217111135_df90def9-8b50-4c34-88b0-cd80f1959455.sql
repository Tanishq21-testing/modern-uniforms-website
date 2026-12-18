create table public.payment_live_tests (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique check (order_number ~ '^UC-INTERNAL-TEST-[A-Z0-9]{6}$'),
  operator uuid not null,
  contact_email text not null,
  amount_minor bigint not null default 500 check (amount_minor = 500),
  created_at timestamptz not null default now()
);
grant all on public.payment_live_tests to service_role;
revoke all on public.payment_live_tests from anon, authenticated;
alter table public.payment_live_tests enable row level security;
create policy "Service role manages internal live tests" on public.payment_live_tests
  for all to service_role using (true) with check (true);

alter table public.order_payments add column live_test_id uuid references public.payment_live_tests(id);
alter table public.order_payments drop constraint order_payments_check;
alter table public.order_payments add constraint order_payments_check
  check (num_nonnulls(order_id, design_order_id, live_test_id) = 1);
create unique index order_payments_live_test on public.order_payments(live_test_id) where live_test_id is not null;

-- An internal test is a live payment of exactly AED 5.00 started by a payment operator.
-- It is never linked to a uniform order, so it cannot reach manufacturing or fulfilment.
create function public.guard_live_test_payment() returns trigger
language plpgsql set search_path to '' as $$
declare t public.payment_live_tests;
begin
  select * into t from public.payment_live_tests where id = new.live_test_id;
  if not found or new.environment <> 'live' or new.currency <> 'aed' or new.amount_minor <> 500
    or new.order_number <> t.order_number or new.approval_source <> 'operator'
    or new.approved_by is distinct from t.operator
    or not exists (select from public.payment_operators where user_id = t.operator)
    or (tg_op = 'INSERT' and new.status <> 'approved')
    or (tg_op = 'UPDATE' and old.live_test_id is distinct from new.live_test_id)
    then raise exception 'Internal test payment mismatch'; end if;
  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if old.status in ('paid','revoked','expired','failed') then
      raise exception 'Terminal internal test payment';
    end if;
    if new.status = 'paid' and (new.paid_at is null or new.stripe_payment_intent_id is null
      or not exists (select from public.stripe_payment_events
        where payment_id = new.id and event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded')))
      then raise exception 'Missing payment evidence'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_live_test_payment() from public, anon, authenticated;
create trigger guard_live_test_payment after insert or update on public.order_payments
  for each row when (new.live_test_id is not null) execute function public.guard_live_test_payment();