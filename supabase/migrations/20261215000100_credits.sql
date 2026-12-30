-- Extra credits: one-off top-ups bought on top of the monthly plan.
-- They sit in their own wallet (never mixed into the plan's allowance), carry over until spent, and are
-- only spent after the plan's allowance for the period is used up. Two kinds: full scans and AI articles.
-- Every change goes through the three functions below, which lock the wallet row so two requests at the
-- same moment can never spend the same credit twice.

create table public.credit_balances (
  user_id    uuid not null references auth.users on delete cascade,
  kind       text not null check (kind in ('scan_full', 'article')),
  balance    integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.credit_balances enable row level security;
-- The account id is the owner's user id, so owners and team members can read it. Only the server writes.
create policy "read own credits"    on public.credit_balances for select using ((select auth.uid()) = user_id);
create policy "members read credits" on public.credit_balances for select using (public.is_account_member(user_id));

-- Append-only record of every purchase, spend and refund. Only the server reads and writes it.
create table public.credit_ledger (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users on delete cascade,
  kind         text not null check (kind in ('scan_full', 'article')),
  delta        integer not null check (delta <> 0),
  reason       text not null check (reason in ('purchase', 'spend', 'refund')),
  -- The scan or article the credit was spent on.
  ref          text,
  amount_cents integer not null default 0,
  created_at   timestamptz not null default now()
);
create index credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);
-- A thing can be paid for once and refunded once, however many times the code retries.
create unique index credit_ledger_once_idx on public.credit_ledger (user_id, kind, reason, ref)
  where ref is not null and reason in ('spend', 'refund');
alter table public.credit_ledger enable row level security;

-- Which allowance paid for a scan or article. Credit-paid ones are not counted against the plan's allowance.
alter table public.scans    add column paid_with text not null default 'plan' check (paid_with in ('plan', 'credit'));
alter table public.articles add column paid_with text not null default 'plan' check (paid_with in ('plan', 'credit'));

-- What was bought, for billing history ("3 full scans").
alter table public.billing_events add column detail text;
alter table public.billing_events drop constraint billing_events_type_check;
alter table public.billing_events add constraint billing_events_type_check
  check (type in ('trial_started', 'subscribed', 'renewed', 'payment_failed', 'card_updated', 'canceled', 'expired', 'plan_changed', 'credit_purchased'));

-- Adds credits after a payment. Returns the new balance, or -1 (and changes nothing) when it would go over `p_max`.
create function public.grant_credits(p_user uuid, p_kind text, p_qty integer, p_max integer, p_amount_cents integer)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_balance integer;
begin
  if p_qty <= 0 then raise exception 'quantity must be positive'; end if;
  insert into public.credit_balances (user_id, kind) values (p_user, p_kind) on conflict do nothing;
  select balance into v_balance from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if v_balance + p_qty > p_max then return -1; end if;
  update public.credit_balances set balance = balance + p_qty, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, amount_cents) values (p_user, p_kind, p_qty, 'purchase', p_amount_cents);
  return v_balance + p_qty;
end $$;

-- Takes one credit for `p_ref` (a scan or article id). Returns false when there is none left.
create function public.spend_credit(p_user uuid, p_kind text, p_ref text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.credit_balances set balance = balance - 1, updated_at = now()
    where user_id = p_user and kind = p_kind and balance > 0;
  if not found then return false; end if;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref) values (p_user, p_kind, -1, 'spend', p_ref);
  return true;
end $$;

-- Gives back the credit spent on `p_ref`. Does nothing (returns false) if it was never spent or is already refunded.
create function public.refund_credit(p_user uuid, p_kind text, p_ref text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if not exists (select 1 from public.credit_ledger where user_id = p_user and kind = p_kind and reason = 'spend' and ref = p_ref) then return false; end if;
  if exists (select 1 from public.credit_ledger where user_id = p_user and kind = p_kind and reason = 'refund' and ref = p_ref) then return false; end if;
  update public.credit_balances set balance = balance + 1, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref) values (p_user, p_kind, 1, 'refund', p_ref);
  return true;
end $$;

revoke all on function public.grant_credits(uuid, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.spend_credit(uuid, text, text) from public, anon, authenticated;
revoke all on function public.refund_credit(uuid, text, text) from public, anon, authenticated;
