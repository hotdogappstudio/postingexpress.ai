-- The Christmas promotion of 2026 (shared/utils/xmas.ts): the code XMAS50, 50% off the first month of a plan, until
-- the end of 3 January 2027 in Hong Kong.
--
-- "The first month" is new. Until now a "first payment only" code took its percentage off the whole first payment,
-- which for a yearly plan is twelve months at once: 50% would have been half a year's price. A code with
-- `first_month` takes its percentage off one month's price instead. On a monthly plan that is the first payment, as
-- before. On a yearly plan it is a twelfth of the first payment: 50% off Explore yearly ($468) is $19.50 off.
-- Every code made before this has `first_month` false and gives exactly what it gave.

-- Adding a column needs the table to itself for a moment. If it cannot have it within 5 seconds, this migration stops
-- without changing anything, instead of making every page wait behind it.
set local lock_timeout = '5s';

alter table public.discount_codes
  add column first_month boolean not null default false,
  add constraint discount_codes_first_month_check check (not first_month or (kind = 'percent' and duration = 'once'));

-- ---------- The sum ----------
-- What a payment of `p_price` cents comes to at the moment `p_at` for a plan on the billing cycle `p_cycle` with the
-- code `p_code` that ends at `p_ends`. The same sum as discountedCents in shared/utils/discounts.ts.
-- The cycle is new, so the old function (without it) goes: two functions that differ only by a value that can be left
-- out cannot be told apart when it is left out.
drop function public.discounted_cents(integer, uuid, timestamptz, timestamptz);
create function public.discounted_cents(p_price integer, p_code uuid, p_ends timestamptz, p_at timestamptz, p_cycle text default 'monthly') returns integer
language sql stable set search_path = '' as $$
  select case
    when c.id is null or (p_ends is not null and p_at >= p_ends) then p_price
    when c.kind = 'percent' and c.first_month and p_cycle = 'yearly' then p_price - round(p_price / 12.0 * c.percent_off / 100.0)::integer
    when c.kind = 'percent' then p_price - round(p_price * c.percent_off / 100.0)::integer
    else greatest(0, p_price - c.amount_off_cents)
  end
  from (select p_code as id) x
  left join public.discount_codes c on c.id = x.id
$$;
revoke all on function public.discounted_cents(integer, uuid, timestamptz, timestamptz, text) from public, anon, authenticated;

-- ---------- Test mode renewals ----------
-- As in 20270114000100_discount_codes.sql, with one change: the sum is told the plan's billing cycle.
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
      v_due := public.discounted_cents(v_price, r.discount_code_id, r.discount_ends_at, r.current_period_end, r.billing_cycle);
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

-- ---------- The code ----------
-- Switched off as it is made. The website that knows "the first month" has to be live first: the website before it
-- would take 50% off a whole year. Staff switch it on in the admin area (Discount codes) once the new website is live.
-- Its last moment is the end of 3 January 2027 in Hong Kong (UTC+8), the same moment as XMAS_ENDS_AT in
-- shared/utils/xmas.ts.
insert into public.discount_codes (name, code, kind, percent_off, amount_off_cents, duration, duration_months, first_month, expires_at, active, created_by)
select 'X''mas 2026: 50% off the first month', 'XMAS50', 'percent', 50, null, 'once', null, true, '2027-01-03T16:00:00Z', false, 'migration'
where not exists (select 1 from public.discount_codes where code = 'XMAS50');
