alter table public.order_payments
  drop constraint order_payments_environment_check,
  add constraint order_payments_environment_check check (environment in ('sandbox','live')),
  add column receipt_sent_at timestamptz,
  add column team_notified_at timestamptz;

-- Same trigger as before. Real orders now accept live payments only; test orders stay sandbox only.
create or replace function public.sync_test_payment() returns trigger
language plpgsql set search_path = '' as $$
declare
  d public.design_orders;
begin
  select * into d from public.design_orders where id = new.design_order_id for update;
  if not d.is_test then
    if new.environment <> 'live' or new.currency <> 'aed'
      or new.order_number <> d.order_number or d.total_amount * 100 <> new.amount_minor
      or (tg_op='INSERT' and (new.status <> 'approved' or d.status='paid'))
      -- An order with a customization list always needs an operator's approval.
      or (tg_op='INSERT' and new.approval_source='direct'
          and (d.customer_id is null or d.customization_row_count <> 0 or d.csv_path is not null))
      then raise exception 'Live payment mismatch'; end if;
    if tg_op='UPDATE' and old.status=new.status then return new; end if;
    if tg_op='UPDATE' and old.status in ('paid','revoked','expired','failed') then
      raise exception 'Terminal live payment';
    end if;
    if new.status='paid' and (new.paid_at is null or new.stripe_payment_intent_id is null
      or not exists (select from public.stripe_payment_events
        where payment_id=new.id and event_type in ('checkout.session.completed','checkout.session.async_payment_succeeded')))
      then raise exception 'Missing payment evidence'; end if;
    update public.design_orders set status = case
      when new.status='paid' then 'paid'
      when new.status in ('approved','pending') then 'awaiting_payment'
      else 'new' end
      where id=d.id and status <> 'paid' and (new.status='paid' or status in ('new','awaiting_payment'));
    return new;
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
revoke all on function public.sync_test_payment() from public,anon,authenticated;