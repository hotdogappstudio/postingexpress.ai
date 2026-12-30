-- Subscription analysis for the admin's Subscriptions page: what the free trials and the paying subscribers are worth
-- right now, and how people behave over a period (trials that pay or leave, subscribers that stay, leave or change
-- plan, and who buys extra scans and articles).
-- Everything here is server-only, like the rest of the admin reports. Prices live in the app (shared/utils/plans.ts),
-- so these functions only count: the app turns the counts into money.

-- ---------- What a billing event did not say yet ----------
-- billing_cycle: the cycle the plan was on when the event happened.
-- from_plan, from_cycle: on 'plan_changed', what the plan was before (the row's own plan and cycle are the new ones).
-- credit_kind, credit_qty: on 'credit_purchased' and on the refund of a pack, what was bought.
alter table public.billing_events
  add column billing_cycle text check (billing_cycle in ('monthly', 'yearly')),
  add column from_plan     public.plan_tier,
  add column from_cycle    text check (from_cycle in ('monthly', 'yearly')),
  add column credit_kind   text check (credit_kind in ('scan_full', 'article')),
  add column credit_qty    integer check (credit_qty > 0);

-- ---------- Fill in the history as far as it can be known ----------
-- Every step only fills in what is still empty, so nothing that was recorded is ever overwritten.
-- A plan payment of exactly the monthly or the yearly price says which cycle it was for.
update public.billing_events e
set billing_cycle = case
  when e.amount_cents = public.plan_price_cents(e.plan, 'yearly') then 'yearly'
  when e.amount_cents = public.plan_price_cents(e.plan, 'monthly') then 'monthly' end
where e.type in ('subscribed', 'renewed', 'payment_failed') and e.plan is not null and e.amount_cents > 0
  and e.billing_cycle is null;

-- What was bought, read back from the description ("3 full scans", "5 AI articles, refunded").
update public.billing_events e
set credit_kind = case when x.m[2] like 'full%' then 'scan_full' else 'article' end, credit_qty = x.m[1]::integer
from (
  select b.id, regexp_match(b.detail, '^(\d{1,4}) (full scans?|AI articles?)(, (partly )?refunded.*)?$') as m
  from public.billing_events b
  where b.type in ('credit_purchased', 'refunded') and b.detail is not null
) x
where x.id = e.id and x.m is not null and x.m[1]::integer > 0 and e.credit_kind is null;

-- A pack paid through Stripe was saved without the plan the buyer was on: it is the plan of the event before it.
update public.billing_events e
set plan = coalesce(
  (select b.plan from public.billing_events b
   where b.user_id = e.user_id and b.plan is not null and (b.created_at, b.id) < (e.created_at, e.id)
   order by b.created_at desc, b.id desc limit 1),
  (select s.plan from public.subscriptions s where s.user_id = e.user_id))
where e.type = 'credit_purchased' and e.plan is null;

-- The plan before a change is the plan of the event before it.
update public.billing_events e
set from_plan = x.prev
from (
  select b.id, lag(b.plan) over (partition by b.user_id order by b.created_at, b.id) as prev
  from public.billing_events b
  where b.plan is not null
) x
where x.id = e.id and e.type = 'plan_changed' and x.prev is not null and e.from_plan is null;

-- The cycle before a change is the one the last payment before it was for.
update public.billing_events e
set from_cycle = (
  select b.billing_cycle from public.billing_events b
  where b.user_id = e.user_id and b.type in ('subscribed', 'renewed') and b.billing_cycle is not null
    and (b.created_at, b.id) < (e.created_at, e.id)
  order by b.created_at desc, b.id desc limit 1)
where e.type = 'plan_changed' and e.from_cycle is null;

-- The cycle a trial or a changed plan was on: the one its next payment was for (unknown when the plan was changed
-- again first). Without a payment or a change since, it is the cycle the plan still has.
update public.billing_events e
set billing_cycle = case
  when nxt.type is null then (select s.billing_cycle from public.subscriptions s where s.user_id = e.user_id)
  when nxt.type <> 'plan_changed' then nxt.billing_cycle end
from public.billing_events e0
left join lateral (
  select b.type, b.billing_cycle from public.billing_events b
  where b.user_id = e0.user_id and b.type in ('subscribed', 'renewed', 'plan_changed') and (b.created_at, b.id) > (e0.created_at, e0.id)
  order by b.created_at, b.id limit 1
) nxt on true
where e0.id = e.id and e.type in ('trial_started', 'plan_changed') and e.billing_cycle is null;

-- A change that kept the plan was a switch between monthly and yearly.
update public.billing_events e
set from_cycle = case e.billing_cycle when 'yearly' then 'monthly' else 'yearly' end
where e.type = 'plan_changed' and e.from_cycle is null and e.from_plan = e.plan and e.billing_cycle is not null;

-- ---------- Test mode renewals also say which cycle ----------
create or replace function public.process_billing_renewals() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  changed integer := 0;
begin
  for r in
    select * from public.subscriptions
    where provider = 'simulated' and status in ('trialing', 'active') and current_period_end <= now()
    for update
  loop
    if r.cancel_at_period_end then
      update public.subscriptions set status = 'canceled', updated_at = now() where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, billing_cycle) values (r.user_id, 'canceled', r.plan, r.billing_cycle);
    elsif r.sim_card_ok then
      update public.subscriptions
        set status = 'active', grace_until = null, updated_at = now(),
            current_period_end = r.current_period_end + case r.billing_cycle when 'yearly' then interval '1 year' else interval '1 month' end
        where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4)
        values (r.user_id, 'renewed', r.plan, r.billing_cycle, public.plan_price_cents(r.plan, r.billing_cycle), r.card_last4);
    else
      update public.subscriptions set status = 'past_due', grace_until = now() + interval '3 days', updated_at = now()
        where user_id = r.user_id;
      insert into public.billing_events (user_id, type, plan, billing_cycle, amount_cents, card_last4)
        values (r.user_id, 'payment_failed', r.plan, r.billing_cycle, public.plan_price_cents(r.plan, r.billing_cycle), r.card_last4);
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

-- ---------- The two building blocks ----------
-- `p_real_only` leaves out plans that were not started through Stripe (test and seeded accounts), the same rule the
-- rest of the admin area follows once real payments are on.

-- Every free trial ever started and what became of it:
--   converted  the account has paid for a plan since
--   dropped    it has not, and the trial is over
--   running    the trial is still on (or its first payment failed and is being retried)
create function public.admin_trial_states(p_real_only boolean default false)
returns table (user_id uuid, started_at timestamptz, plan text, cycle text, state text, paid_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.user_id, t.created_at, coalesce(t.plan::text, ''), coalesce(t.billing_cycle, ''),
    case
      when p.at is not null then 'converted'
      when x.at is not null or s.status::text not in ('trialing', 'past_due') then 'dropped'
      else 'running' end,
    p.at
  from public.billing_events t
  join public.subscriptions s on s.user_id = t.user_id
  left join lateral (
    select min(e.created_at) as at from public.billing_events e
    where e.user_id = t.user_id and e.type in ('subscribed', 'renewed') and e.amount_cents > 0 and e.created_at >= t.created_at
  ) p on true
  left join lateral (
    select min(e.created_at) as at from public.billing_events e
    where e.user_id = t.user_id and e.type in ('canceled', 'expired') and e.created_at >= t.created_at
  ) x on true
  where t.type = 'trial_started' and (not p_real_only or s.provider = 'stripe')
$$;
revoke all on function public.admin_trial_states(boolean) from public, anon, authenticated;

-- Every stretch of paying: from a first plan payment (`a`) to the cancellation that ended it (`z`, empty while it is
-- still running). Coming back after a cancellation starts a new stretch; `is_first` marks an account's first one.
-- `plan` and `cycle` are the ones the stretch ended on, or is on now. `failed` says the stretch ended because a
-- payment failed and was never fixed, not because the customer chose to leave.
create function public.admin_paid_stretches(p_real_only boolean default false)
returns table (user_id uuid, a timestamptz, z timestamptz, is_first boolean, plan text, cycle text, failed boolean)
language sql stable security definer set search_path = '' as $$
  with pay as (
    select e.user_id, e.created_at, e.billing_cycle
    from public.billing_events e
    join public.subscriptions s on s.user_id = e.user_id
    where e.type in ('subscribed', 'renewed') and e.amount_cents > 0 and (not p_real_only or s.provider = 'stripe')
  ), ep as (
    select p.user_id, min(p.created_at) as a, max(p.created_at) as last_paid,
      (array_agg(p.billing_cycle order by p.created_at desc) filter (where p.billing_cycle is not null))[1] as paid_cycle,
      x.created_at as stopped, x.type as stop_type, x.plan as stop_plan, x.billing_cycle as stop_cycle
    from pay p
    left join lateral (
      select st.id, st.created_at, st.type, st.plan::text as plan, st.billing_cycle
      from public.billing_events st
      where st.user_id = p.user_id and st.type in ('canceled', 'expired') and st.created_at > p.created_at
      order by st.created_at, st.id limit 1
    ) x on true
    group by p.user_id, x.id, x.created_at, x.type, x.plan, x.billing_cycle
  )
  select ep.user_id, ep.a,
    -- A plan that is no longer running but has no cancellation on record ended when its row last changed.
    coalesce(ep.stopped, case when s.status::text not in ('active', 'past_due') then greatest(s.updated_at, ep.last_paid) end),
    row_number() over (partition by ep.user_id order by ep.a) = 1,
    coalesce(ep.stop_plan, s.plan::text),
    case when ep.stopped is null then s.billing_cycle else coalesce(ep.stop_cycle, ep.paid_cycle, '') end,
    coalesce(ep.stop_type = 'expired' or (ep.stopped is not null and exists (
      select 1 from public.billing_events f
      where f.user_id = ep.user_id and f.type = 'payment_failed' and f.created_at > ep.last_paid and f.created_at <= ep.stopped
    )), false)
  from ep
  join public.subscriptions s on s.user_id = ep.user_id
$$;
revoke all on function public.admin_paid_stretches(boolean) from public, anon, authenticated;

-- ---------- Right now: the two boxes at the top of the Subscriptions page ----------
--   trials            running free trials by plan and cycle; `ending_soon` end within `p_soon_days`
--   paying            paying plans by plan, cycle and status; `renewing` are charged again within `p_ahead_days`
--   trials_converted, trials_dropped   what became of the trials started in the last `p_trial_days`
--   addon_cents, addon_buyers          extra credit packs bought in the last `p_ahead_days`
create function public.admin_subscription_momentum(
  p_real_only boolean default false, p_trial_days integer default 90, p_ahead_days integer default 30, p_soon_days integer default 3
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with subs as (
    select s.plan::text as plan, s.billing_cycle, s.status::text as status, s.cancel_at_period_end as canceling,
      s.current_period_end, coalesce(s.trial_end, s.current_period_end) as trial_end
    from public.subscriptions s
    where not p_real_only or s.provider = 'stripe'
  ), recent as (
    select t.state from public.admin_trial_states(p_real_only) t
    where t.started_at >= now() - make_interval(days => greatest(p_trial_days, 1))
  ), packs as (
    select e.user_id, e.amount_cents
    from public.billing_events e
    join public.subscriptions s on s.user_id = e.user_id
    where e.type = 'credit_purchased' and e.amount_cents > 0
      and e.created_at >= now() - make_interval(days => greatest(p_ahead_days, 1))
      and (not p_real_only or s.provider = 'stripe')
  )
  select jsonb_build_object(
    'trials', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select s.plan, s.billing_cycle, s.canceling, count(*) as n,
          count(*) filter (where s.trial_end <= now() + make_interval(days => greatest(p_soon_days, 0))) as ending_soon
        from subs s where s.status = 'trialing' group by 1, 2, 3
      ) x), '[]'::jsonb),
    'paying', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select s.plan, s.billing_cycle, s.status, s.canceling, count(*) as n,
          count(*) filter (where s.status = 'active' and not s.canceling
            and s.current_period_end <= now() + make_interval(days => greatest(p_ahead_days, 1))) as renewing
        from subs s where s.status in ('active', 'past_due') group by 1, 2, 3, 4
      ) x), '[]'::jsonb),
    'trials_converted', (select count(*) from recent where recent.state = 'converted'),
    'trials_dropped', (select count(*) from recent where recent.state = 'dropped'),
    'addon_cents', (select coalesce(sum(packs.amount_cents), 0) from packs),
    'addon_buyers', (select count(distinct packs.user_id) from packs)
  )
$$;
revoke all on function public.admin_subscription_momentum(boolean, integer, integer, integer) from public, anon, authenticated;

-- ---------- Over a period ----------
-- Dates are the staff member's own calendar days, both ends included, as in the other admin reports.

-- The free trials started in the period and what became of them (see admin_trial_states), in total and by plan.
-- `reasons` is what the ones who left said when they canceled (answering is optional).
create function public.admin_trial_outcomes(p_from date, p_to date, p_tz text default 'UTC', p_real_only boolean default false)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), t as (
    select s.user_id, s.started_at, s.plan, s.cycle, s.state, s.paid_at
    from public.admin_trial_states(p_real_only) s, r
    where s.started_at >= r.a and s.started_at < r.z
  )
  select jsonb_build_object(
    'started', (select count(*) from t),
    'converted', (select count(*) from t where t.state = 'converted'),
    'dropped', (select count(*) from t where t.state = 'dropped'),
    'running', (select count(*) from t where t.state = 'running'),
    'avg_days_to_pay', (select round((avg(extract(epoch from t.paid_at - t.started_at)) / 86400)::numeric, 1) from t where t.state = 'converted'),
    'by_plan', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select t.plan, t.cycle, count(*) as started,
          count(*) filter (where t.state = 'converted') as converted,
          count(*) filter (where t.state = 'dropped') as dropped,
          count(*) filter (where t.state = 'running') as running
        from t group by 1, 2
      ) x), '[]'::jsonb),
    'reasons', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select y.reason, count(*) as n from (
          select distinct on (f.account_id) f.reason
          from public.cancel_feedback f
          join t on t.user_id = f.account_id
          where t.state = 'dropped' and f.status = 'trialing' and f.created_at >= t.started_at
          order by f.account_id, f.created_at desc
        ) y group by 1
      ) x), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_trial_outcomes(date, date, text, boolean) from public, anon, authenticated;

-- Paying subscribers over the period (see admin_paid_stretches).
--   paying_start + joined - left = paying_end
--   joined_back   came back after an earlier cancellation (the rest of `joined` paid for the first time)
--   left_failed   lost to a payment that failed (the rest of `left` chose to cancel)
--   subscribers   accounts that were paying at some point in the period: what the rates are measured against
--   by_plan       the same, by the plan and cycle they ended on or are on now
--   left_avg_days, left_median_days   how long the ones who left had been paying
--   current_avg_days                  how long the ones still paying at the end have been paying
--   kept          of every stretch ever started at least N months ago, how many lasted N months (not tied to the period)
--   ever_paid, lifetime_cents         every account that ever paid, and what they paid in total after refunds
--   reasons       what paying customers said when they canceled in the period
create function public.admin_subscriber_churn(p_from date, p_to date, p_tz text default 'UTC', p_real_only boolean default false)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), st as (
    select s.user_id, s.a, s.z, s.is_first, s.plan, s.cycle, s.failed from public.admin_paid_stretches(p_real_only) s
  ), i as (
    select st.user_id, st.a, st.z, st.is_first, st.plan, st.cycle, st.failed,
      (st.a >= r.a) as joined,
      (st.z is not null and st.z < r.z) as gone,
      extract(epoch from coalesce(st.z, least(r.z, now())) - st.a) / 86400 as days
    from st, r
    where st.a < r.z and (st.z is null or st.z >= r.a)
  )
  select jsonb_build_object(
    'paying_start', (select count(*) from i where not i.joined),
    'joined', (select count(*) from i where i.joined),
    'joined_back', (select count(*) from i where i.joined and not i.is_first),
    'left', (select count(*) from i where i.gone),
    'left_failed', (select count(*) from i where i.gone and i.failed),
    'paying_end', (select count(*) from i where not i.gone),
    'subscribers', (select count(distinct i.user_id) from i),
    'by_plan', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select i.plan, i.cycle, count(distinct i.user_id) as subscribers, count(*) filter (where i.gone) as "left"
        from i group by 1, 2
      ) x), '[]'::jsonb),
    'left_avg_days', (select round(avg(i.days)::numeric, 1) from i where i.gone),
    'left_median_days', (select round((percentile_cont(0.5) within group (order by i.days))::numeric, 1) from i where i.gone),
    'current_avg_days', (select round(avg(i.days)::numeric, 1) from i where not i.gone),
    'kept', (
      select jsonb_agg(jsonb_build_object(
        'months', m.m,
        'reached', (select count(*) from st where st.a <= now() - make_interval(months => m.m)),
        'kept', (select count(*) from st where st.a <= now() - make_interval(months => m.m)
          and (st.z is null or st.z >= st.a + make_interval(months => m.m)))
      ) order by m.m)
      from (values (1), (3), (6), (12)) m(m)),
    'ever_paid', (select count(distinct st.user_id) from st),
    'lifetime_cents', (
      select coalesce(sum(case e.type when 'refunded' then -e.amount_cents else e.amount_cents end), 0)
      from public.billing_events e
      where e.type in ('subscribed', 'renewed', 'credit_purchased', 'refunded') and e.user_id in (select st.user_id from st)),
    'reasons', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select y.reason, count(*) as n from (
          select distinct on (f.account_id) f.reason
          from public.cancel_feedback f
          join public.subscriptions s on s.user_id = f.account_id
          cross join r
          where f.status is distinct from 'trialing' and f.created_at >= r.a and f.created_at < r.z
            and (not p_real_only or s.provider = 'stripe')
          order by f.account_id, f.created_at desc
        ) y group by 1
      ) x), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_subscriber_churn(date, date, text, boolean) from public, anon, authenticated;

-- Plan changes in the period by accounts that had already paid (a change during the free trial costs nothing and is
-- only counted in `during_trial`). `p_plan_order` lists the plans from the cheapest to the dearest: the app knows the
-- prices, so it says which way is up.
--   moves                   every from -> to combination with how often it happened
--   up, down                changes to a higher or lower plan; *_accounts counts each account once
--   to_yearly, to_monthly   switches of billing cycle (also when the plan changed with it)
--   unknown                 changes from before the plan they came from was recorded
create function public.admin_plan_moves(
  p_from date, p_to date, p_tz text default 'UTC', p_real_only boolean default false,
  p_plan_order text[] default array['starter', 'growth', 'agency']
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), first_paid as (
    select e.user_id, min(e.created_at) as at
    from public.billing_events e
    where e.type in ('subscribed', 'renewed') and e.amount_cents > 0
    group by e.user_id
  ), ch as (
    select e.user_id, e.from_plan::text as from_plan, coalesce(e.from_cycle, '') as from_cycle,
      e.plan::text as plan, coalesce(e.billing_cycle, '') as cycle,
      (f.at is not null and f.at <= e.created_at) as paid,
      array_position(p_plan_order, e.plan::text) - array_position(p_plan_order, e.from_plan::text) as step
    from public.billing_events e
    join public.subscriptions s on s.user_id = e.user_id
    left join first_paid f on f.user_id = e.user_id
    cross join r
    where e.type = 'plan_changed' and e.created_at >= r.a and e.created_at < r.z
      and (not p_real_only or s.provider = 'stripe')
  ), m as (
    select ch.user_id, ch.from_plan, ch.from_cycle, ch.plan, ch.cycle, ch.step from ch where ch.paid
  )
  select jsonb_build_object(
    'moves', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select m.from_plan, m.from_cycle, m.plan, m.cycle, count(*) as n
        from m where m.from_plan is not null group by 1, 2, 3, 4
      ) x), '[]'::jsonb),
    'up', (select count(*) from m where m.step > 0),
    'up_accounts', (select count(distinct m.user_id) from m where m.step > 0),
    'down', (select count(*) from m where m.step < 0),
    'down_accounts', (select count(distinct m.user_id) from m where m.step < 0),
    'to_yearly', (select count(*) from m where m.from_cycle = 'monthly' and m.cycle = 'yearly'),
    'to_yearly_accounts', (select count(distinct m.user_id) from m where m.from_cycle = 'monthly' and m.cycle = 'yearly'),
    'to_monthly', (select count(*) from m where m.from_cycle = 'yearly' and m.cycle = 'monthly'),
    'to_monthly_accounts', (select count(distinct m.user_id) from m where m.from_cycle = 'yearly' and m.cycle = 'monthly'),
    'unknown', (select count(*) from m where m.from_plan is null),
    'during_trial', (select count(*) from ch where not ch.paid)
  )
$$;
revoke all on function public.admin_plan_moves(date, date, text, boolean, text[]) from public, anon, authenticated;

-- Extra credit packs bought in the period, per kind (extra full scans, extra AI articles).
--   buyers          accounts that bought any pack (across both kinds)
--   per kind: buyers, repeat_buyers (bought that kind more than once), packs, units, cents, refunded_cents,
--     by_size  (packs and money per pack size),
--     by_plan  (by the plan the buyer was on, with how many subscribers that plan had in the period),
--     used     (credits of that kind spent in the period), held (credits sitting unused in wallets right now)
create function public.admin_addon_stats(p_from date, p_to date, p_tz text default 'UTC', p_real_only boolean default false)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), b as (
    select e.user_id, e.credit_kind as kind, e.credit_qty as qty, e.amount_cents, coalesce(e.plan::text, '') as plan
    from public.billing_events e
    join public.subscriptions s on s.user_id = e.user_id
    cross join r
    where e.type = 'credit_purchased' and e.amount_cents > 0 and e.credit_kind is not null and e.credit_qty is not null
      and e.created_at >= r.a and e.created_at < r.z and (not p_real_only or s.provider = 'stripe')
  ), per as (
    select b.kind, b.user_id, count(*) as packs from b group by 1, 2
  ), subs as (
    select st.plan, count(distinct st.user_id) as n
    from public.admin_paid_stretches(p_real_only) st, r
    where st.a < r.z and (st.z is null or st.z >= r.a)
    group by 1
  )
  select jsonb_build_object(
    'buyers', (select count(distinct b.user_id) from b),
    'kinds', (
      select jsonb_agg(jsonb_build_object(
        'kind', k.kind,
        'buyers', (select count(*) from per where per.kind = k.kind),
        'repeat_buyers', (select count(*) from per where per.kind = k.kind and per.packs > 1),
        'packs', (select count(*) from b where b.kind = k.kind),
        'units', (select coalesce(sum(b.qty), 0) from b where b.kind = k.kind),
        'cents', (select coalesce(sum(b.amount_cents), 0) from b where b.kind = k.kind),
        'refunded_cents', (
          select coalesce(sum(e.amount_cents), 0)
          from public.billing_events e
          join public.subscriptions s on s.user_id = e.user_id
          cross join r
          where e.type = 'refunded' and e.credit_kind = k.kind and e.created_at >= r.a and e.created_at < r.z
            and (not p_real_only or s.provider = 'stripe')),
        'by_size', coalesce((
          select jsonb_agg(to_jsonb(x) order by x.qty) from (
            select b.qty, count(*) as packs, sum(b.amount_cents) as cents from b where b.kind = k.kind group by 1
          ) x), '[]'::jsonb),
        'by_plan', coalesce((
          select jsonb_agg(to_jsonb(x)) from (
            select b.plan, count(distinct b.user_id) as buyers, count(*) as packs, sum(b.qty) as units, sum(b.amount_cents) as cents,
              coalesce((select subs.n from subs where subs.plan = b.plan), 0) as subscribers
            from b where b.kind = k.kind group by 1
          ) x), '[]'::jsonb),
        'used', (
          select coalesce(-sum(l.delta), 0)
          from public.credit_ledger l
          join public.subscriptions s on s.user_id = l.user_id
          cross join r
          where l.kind = k.kind and l.reason in ('spend', 'refund') and l.created_at >= r.a and l.created_at < r.z
            and (not p_real_only or s.provider = 'stripe')),
        'held', (
          select coalesce(sum(c.balance), 0)
          from public.credit_balances c
          join public.subscriptions s on s.user_id = c.user_id
          where c.kind = k.kind and (not p_real_only or s.provider = 'stripe'))
      ))
      from (values ('scan_full'), ('article')) k(kind))
  )
$$;
revoke all on function public.admin_addon_stats(date, date, text, boolean) from public, anon, authenticated;

-- ---------- The month-by-month grid can also leave test plans out ----------
-- The same function as in the `marketing` migration, with `p_real_only` added at the end. Left out (the Marketing
-- page does), it counts every account as before.
drop function public.admin_marketing_cohorts(text, integer, text, text[], date);

create function public.admin_marketing_cohorts(
  p_basis text default 'signup', p_months integer default 12, p_tz text default 'UTC',
  p_countries text[] default null, p_end date default null, p_real_only boolean default false
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (
    select date_trunc('month', coalesce(p_end::timestamp, now() at time zone p_tz)) as last,
      least(greatest(coalesce(p_months, 12), 1), 36) as n
  ), pay as (
    select e.user_id, e.created_at
    from public.billing_events e
    where e.type in ('subscribed', 'renewed') and e.amount_cents > 0
  ), stops as (
    select e.user_id, e.created_at from public.billing_events e where e.type in ('canceled', 'expired')
  ), ep as (
    -- One paid stretch: from its first payment to the cancellation that ended it (no end when it is still running).
    select p.user_id, min(p.created_at) as a, s.z
    from pay p
    left join lateral (
      select min(x.created_at) as z from stops x where x.user_id = p.user_id and x.created_at > p.created_at
    ) s on true
    group by p.user_id, s.z
  ), first_paid as (
    select pay.user_id, min(pay.created_at) as at from pay group by pay.user_id
  ), acc as (
    select u.id,
      date_trunc('month', (case when p_basis = 'paid' then f.at else u.created_at end) at time zone p_tz) as cohort,
      coalesce(
        case when upper(btrim(i.signup_country)) ~ '^[A-Z]{2}$' then upper(btrim(i.signup_country)) end,
        case when upper(btrim(st.country)) ~ '^[A-Z]{2}$' then upper(btrim(st.country)) end,
        '') as country,
      coalesce(i.source, '') as source, coalesce(i.medium, '') as medium, coalesce(i.referrer_host, '') as referrer,
      (i.first_visit_at is not null) as recorded
    from auth.users u
    join public.subscriptions s on s.user_id = u.id
    left join first_paid f on f.user_id = u.id
    left join public.account_insights i on i.account_id = u.id
    left join public.account_settings st on st.account_id = u.id
    where (p_basis is distinct from 'paid' or f.at is not null)
      and (not coalesce(p_real_only, false) or s.provider = 'stripe')
  ), pick as (
    select a.id, a.cohort, a.source, a.medium, a.referrer, a.recorded,
      (extract(year from age(m.last, a.cohort)) * 12 + extract(month from age(m.last, a.cohort)))::integer as max_k
    from acc a, m
    where a.cohort >= m.last - make_interval(months => m.n - 1) and a.cohort <= m.last
      and (p_countries is null or a.country = any (p_countries))
  ), paid_months as (
    -- Every month number in which the account had a paid stretch running.
    select distinct a.id, k.k
    from pick a
    join ep e on e.user_id = a.id
    cross join lateral (
      select date_trunc('month', e.a at time zone p_tz) as first, date_trunc('month', coalesce(e.z, now()) at time zone p_tz) as last
    ) span
    cross join lateral generate_series(
      greatest(0, (extract(year from age(span.first, a.cohort)) * 12 + extract(month from age(span.first, a.cohort)))::integer),
      least(a.max_k, (extract(year from age(span.last, a.cohort)) * 12 + extract(month from age(span.last, a.cohort)))::integer)
    ) k(k)
  ), g as (
    select p.cohort, p.source, p.medium, p.referrer, p.recorded, count(*) as size
    from pick p group by 1, 2, 3, 4, 5
  ), kc as (
    select p.cohort, p.source, p.medium, p.referrer, p.recorded, pm.k, count(*) as n
    from paid_months pm join pick p on p.id = pm.id
    group by 1, 2, 3, 4, 5, 6
  ), kept as (
    select kc.cohort, kc.source, kc.medium, kc.referrer, kc.recorded, jsonb_object_agg(kc.k::text, kc.n) as months
    from kc group by 1, 2, 3, 4, 5
  )
  select jsonb_build_object(
    'months', (
      select jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d)
      from m, generate_series(m.last - make_interval(months => m.n - 1), m.last, interval '1 month') d
    ),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cohort', to_char(g.cohort, 'YYYY-MM-DD'), 'source', g.source, 'medium', g.medium, 'referrer', g.referrer,
        'recorded', g.recorded, 'size', g.size, 'kept', coalesce(kept.months, '{}'::jsonb)
      ))
      from g
      left join kept on kept.cohort = g.cohort and kept.source = g.source and kept.medium = g.medium
        and kept.referrer = g.referrer and kept.recorded = g.recorded
    ), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_marketing_cohorts(text, integer, text, text[], date, boolean) from public, anon, authenticated;
