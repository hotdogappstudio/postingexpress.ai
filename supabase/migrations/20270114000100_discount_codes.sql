-- Discount codes for plans. Staff create them in the admin area (/admin/discounts); a customer types one when starting
-- a plan. One code per checkout, and one discount per customer for life.
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies.

-- Adding columns to `subscriptions` needs the table to itself for a moment. If it cannot have it within 5 seconds,
-- this migration stops without changing anything, instead of making every page wait behind it.
set local lock_timeout = '5s';

-- ---------- The codes ----------
-- `kind` 'percent' takes `percent_off` percent off a payment; 'amount' takes `amount_off_cents` (US dollars in cents) off.
-- `duration` says how many payments get it: 'once' the first payment only, 'repeating' the payments in the first
-- `duration_months` months, 'forever' every payment.
-- `expires_at` is the last moment a customer can start a plan with the code (empty: it never expires). `active`
-- false switches it off. A plan already started with the code keeps its discount either way.
-- What a code gives is never changed after it is made, so there is no delete and no edit of these columns.
create table public.discount_codes (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 1 and 80),
  code             text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,23}$'),
  kind             text not null check (kind in ('percent', 'amount')),
  percent_off      integer check (percent_off between 1 and 100),
  amount_off_cents integer check (amount_off_cents between 1 and 1000000),
  duration         text not null check (duration in ('once', 'repeating', 'forever')),
  duration_months  integer check (duration_months between 1 and 36),
  expires_at       timestamptz,
  active           boolean not null default true,
  created_by       text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check ((kind = 'percent') = (percent_off is not null)),
  check ((kind = 'amount') = (amount_off_cents is not null)),
  check ((duration = 'repeating') = (duration_months is not null))
);
alter table public.discount_codes enable row level security;

-- ---------- Who used a code ----------
-- One row per customer, ever: the database itself refuses a second discount for the same account, and for the same
-- email address (so deleting an account and signing up again with that email does not give another one).
-- `user_id` is the account (its owner). It does not point at auth.users on purpose: the row must stay when the
-- account is deleted. `email` is the owner's, lower case, '' when the account has none.
-- `ref` is the payment the code was used on (the Stripe Checkout session), so recording it twice does nothing.
create table public.discount_redemptions (
  id         bigint generated always as identity primary key,
  code_id    uuid not null references public.discount_codes,
  user_id    uuid not null unique,
  email      text not null default '' check (email = lower(email)),
  ref        text not null unique,
  created_at timestamptz not null default now()
);
create unique index discount_redemptions_email_idx on public.discount_redemptions (email) where email <> '';
create index discount_redemptions_code_idx on public.discount_redemptions (code_id);
alter table public.discount_redemptions enable row level security;

-- ---------- The discount a running plan has ----------
-- `discount_code_id` is set while the plan's coming payments still get a discount. `discount_ends_at` is when it
-- stops: a payment taken at or after that moment is full price. Empty means no end date ('forever', or 'once' in
-- test mode, where the code is taken off after the first payment).
alter table public.subscriptions
  add column discount_code_id uuid references public.discount_codes,
  add column discount_ends_at timestamptz;

-- What a payment of `p_price` cents comes to at the moment `p_at` for a plan with the code `p_code` that ends at
-- `p_ends`. The same sum as discountedCents in shared/utils/discounts.ts.
create function public.discounted_cents(p_price integer, p_code uuid, p_ends timestamptz, p_at timestamptz) returns integer
language sql stable set search_path = '' as $$
  select case
    when c.id is null or (p_ends is not null and p_at >= p_ends) then p_price
    when c.kind = 'percent' then p_price - round(p_price * c.percent_off / 100.0)::integer
    else greatest(0, p_price - c.amount_off_cents)
  end
  from (select p_code as id) x
  left join public.discount_codes c on c.id = x.id
$$;
revoke all on function public.discounted_cents(integer, uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------- Test mode renewals charge the discounted price ----------
-- The same as before for a plan without a code. With one, the payment is the discounted amount and the billing
-- history says which code took how much off. After a payment the code is taken off the plan when it was for the
-- first payment only, or when the next payment falls after its end. A failed payment keeps it.
create or replace function public.process_billing_renewals() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  changed integer := 0;
  v_price integer;
  v_due integer;
  v_next timestamptz;
  v_code text;
  v_duration text;
  v_keep boolean;
begin
  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status in ('trialing', 'active') and current_period_end <= now()
    for update
  loop
    if r.cancel_at_period_end then
      update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, billing_cycle) values (r.user_id, 'canceled', r.plan, r.billing_cycle);
    else
      v_price := public.plan_price_cents(r.plan, r.billing_cycle);
      v_due := public.discounted_cents(v_price, r.discount_code_id, r.discount_ends_at, r.current_period_end);
      if r.sim_card_ok then
        v_next := r.current_period_end + case r.billing_cycle when 'yearly' then interval '1 year' else interval '1 month' end;
        -- Both stay empty when the plan has no code.
        select c.code, c.duration into v_code, v_duration from public.discount_codes c where c.id = r.discount_code_id;
        v_keep := coalesce(v_duration <> 'once' and (r.discount_ends_at is null or v_next < r.discount_ends_at), false);
        update public.subscriptions
          set status = 'active', grace_until = null, updated_at = now(), current_period_end = v_next,
              discount_code_id = case when v_keep then discount_code_id end,
              discount_ends_at = case when v_keep then discount_ends_at end
          where user_id = r.user_id;
        insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4, detail)
          values (r.user_id, 'renewed', r.plan, r.billing_cycle, v_due, r.card_last4,
            case when v_due < v_price then 'Code ' || v_code || ' (-$' || to_char((v_price - v_due) / 100.0, 'FM999999990.00') || ')' end);
      else
        update public.subscriptions set status = 'past_due', grace_until = now() + interval '3 days', updated_at = now()
          where user_id = r.user_id;
        insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4)
          values (r.user_id, 'payment_failed', r.plan, r.billing_cycle, v_due, r.card_last4);
      end if;
    end if;
    changed := changed + 1;
  end loop;

  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status = 'past_due' and grace_until <= now()
    for update
  loop
    update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
    insert into public.billing_events (user_id, type, plan, billing_cycle) values (r.user_id, 'expired', r.plan, r.billing_cycle);
    changed := changed + 1;
  end loop;

  return changed;
end $$;
revoke all on function public.process_billing_renewals() from public, anon, authenticated;
