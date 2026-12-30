-- Stripe payments: invoices on the billing history, webhook de-duplication, and credit purchases that can only
-- be credited once (the webhook and the thank-you page can both try) and taken back on a full refund.

-- ---------- Billing history ----------
alter table public.billing_events
  add column stripe_invoice_id text,
  add column invoice_number    text,
  -- Set once the receipt email went out. A failed send leaves it empty, so Stripe's webhook retry sends it again.
  add column receipt_sent_at   timestamptz;
-- One row per Stripe invoice, so a retried webhook can never log the same payment twice.
create unique index billing_events_invoice_idx on public.billing_events (stripe_invoice_id) where stripe_invoice_id is not null;

alter table public.billing_events drop constraint billing_events_type_check;
alter table public.billing_events add constraint billing_events_type_check
  check (type in ('trial_started', 'subscribed', 'renewed', 'payment_failed', 'card_updated', 'canceled', 'expired', 'plan_changed', 'credit_purchased', 'refunded'));

-- ---------- Webhook de-duplication ----------
-- Stripe retries events. The webhook inserts the event id first and skips the event when it is already here.
create table public.stripe_events (
  id         text primary key,
  type       text not null,
  created_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;  -- only the server (service role) touches it

create unique index subscriptions_customer_idx on public.subscriptions (provider_customer_id) where provider_customer_id is not null;
create index subscriptions_stripe_sub_idx on public.subscriptions (provider_subscription_id) where provider_subscription_id is not null;

-- ---------- Credits: once per payment, and reversible ----------
alter table public.credit_ledger drop constraint credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check check (reason in ('purchase', 'spend', 'refund', 'reversal'));

-- A purchase is tied to its Stripe Checkout session; a reversal to the refunded charge.
create unique index credit_ledger_purchase_once_idx on public.credit_ledger (user_id, kind, ref)
  where ref is not null and reason in ('purchase', 'reversal');

drop function public.grant_credits(uuid, text, integer, integer, integer);
-- Adds credits after a payment. Returns the new balance, -1 (and changes nothing) when it would go over `p_max`,
-- or -2 (and changes nothing) when `p_ref` was already credited.
create function public.grant_credits(p_user uuid, p_kind text, p_qty integer, p_max integer, p_amount_cents integer, p_ref text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_balance integer;
begin
  if p_qty <= 0 then raise exception 'quantity must be positive'; end if;
  insert into public.credit_balances (user_id, kind) values (p_user, p_kind) on conflict do nothing;
  select balance into v_balance from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if p_ref is not null and exists (
    select 1 from public.credit_ledger where user_id = p_user and kind = p_kind and reason = 'purchase' and ref = p_ref
  ) then return -2; end if;
  if v_balance + p_qty > p_max then return -1; end if;
  update public.credit_balances set balance = balance + p_qty, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref, amount_cents) values (p_user, p_kind, p_qty, 'purchase', p_ref, p_amount_cents);
  return v_balance + p_qty;
end $$;
revoke all on function public.grant_credits(uuid, text, integer, integer, integer, text) from public, anon, authenticated;

-- Takes back credits after a full refund (never below zero, since some may already be spent). Once per `p_ref`.
-- Returns how many credits were taken back.
create function public.reverse_credits(p_user uuid, p_kind text, p_qty integer, p_ref text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_balance integer;
  v_take integer;
begin
  insert into public.credit_balances (user_id, kind) values (p_user, p_kind) on conflict do nothing;
  select balance into v_balance from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if exists (select 1 from public.credit_ledger where user_id = p_user and kind = p_kind and reason = 'reversal' and ref = p_ref) then return 0; end if;
  v_take := least(v_balance, p_qty);
  if v_take <= 0 then return 0; end if;
  update public.credit_balances set balance = balance - v_take, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref) values (p_user, p_kind, -v_take, 'reversal', p_ref);
  return v_take;
end $$;
revoke all on function public.reverse_credits(uuid, text, integer, text) from public, anon, authenticated;
