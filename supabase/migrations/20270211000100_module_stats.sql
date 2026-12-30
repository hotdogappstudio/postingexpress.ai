-- The admin reports learn about accounts sold in modules (`subscriptions.billing_model = 'modules'`, see the
-- `modules` migration of 9 February 2027).
--
-- Until now every admin figure took an account's price from its `plan` column. A module account only has the largest
-- size it holds there, which says nothing about what it pays: what it pays per month is in `monthly_price_cents`.
--
-- Nothing is dropped and no table or column is changed. Six functions are replaced with `create or replace`, each
-- with the same name, the same arguments and the same answer columns as before, and one new function is added.
-- For an account on a plan sold before the modules (`billing_model = 'plan'`) every one of them answers exactly
-- what it answered before. The website works with and without this file: without it, a module account is still
-- counted the old way (by the list price of its largest size), as it was before this file existed.

-- ---------- 1. The cost budget: half of what the account really pays ----------
-- The same function as before (the `cost_budget_real` migration of 22 December 2026), with one change: the budget of
-- a module account comes from its own monthly price. `p_prices` may now also carry the list price of each module
-- ("scan/growth/yearly": 2400, in cents per month), used only for a module account whose own price was never
-- written down.
create or replace function public.admin_cost_budget_rows(p_month date, p_prices jsonb, p_share numeric default 0.25, p_user uuid default null, p_provider text default null)
returns table (
  user_id uuid, email text, full_name text, plan text, billing_cycle text, status text, provider text,
  budget_usd numeric, plan_cost_usd numeric, credit_cost_usd numeric, trial_cost_usd numeric, total_cost_usd numeric, share numeric
)
language sql stable security definer set search_path = '' as $$
  with m as (
    select (date_trunc('month', p_month::timestamp) at time zone 'UTC') as a,
      ((date_trunc('month', p_month::timestamp) + interval '1 month') at time zone 'UTC') as z
  ), spend as (
    select u.account_id,
      coalesce(sum(u.cost_usd) filter (where u.paid_with = 'plan'), 0) as plan_cost,
      coalesce(sum(u.cost_usd) filter (where u.paid_with = 'credit'), 0) as credit_cost,
      coalesce(sum(u.cost_usd) filter (where u.paid_with = 'trial'), 0) as trial_cost,
      coalesce(sum(u.cost_usd), 0) as total_cost
    from m, public.admin_usage_rows(m.a, m.z) u
    where u.account_id is not null and u.paid_with <> 'internal' and (p_user is null or u.account_id = p_user)
    group by u.account_id
  ), base as (
    select s.user_id, au.email::text as email, p.full_name, s.plan::text as plan, s.billing_cycle, s.status::text as status, s.provider,
      case when s.status::text in ('active', 'past_due') and (p_provider is null or s.provider = p_provider)
        then round(coalesce(
          case when s.billing_model = 'modules' then coalesce(
            s.monthly_price_cents::numeric,
            coalesce((p_prices ->> ('scan/' || s.scan_size::text || '/' || s.billing_cycle))::numeric, 0)
              + coalesce((p_prices ->> ('content/' || s.content_size::text || '/' || s.billing_cycle))::numeric, 0)
              + case when s.social_held then coalesce((p_prices ->> ('social/' || s.content_size::text || '/' || s.billing_cycle))::numeric, 0) else 0 end)
          else (p_prices ->> (s.plan::text || '/' || s.billing_cycle))::numeric end, 0) / 100 * p_share, 4)
        else 0 end as budget_usd,
      coalesce(sp.plan_cost, 0) as plan_cost_usd, coalesce(sp.credit_cost, 0) as credit_cost_usd,
      coalesce(sp.trial_cost, 0) as trial_cost_usd, coalesce(sp.total_cost, 0) as total_cost_usd
    from public.subscriptions s
    join auth.users au on au.id = s.user_id
    left join public.profiles p on p.id = s.user_id
    left join spend sp on sp.account_id = s.user_id
    where (p_user is null or s.user_id = p_user)
      and (sp.account_id is not null
        or (s.status::text in ('active', 'past_due') and (p_provider is null or s.provider = p_provider)))
  )
  select base.*, case when base.budget_usd > 0 then round(base.plan_cost_usd / base.budget_usd, 4) end
  from base
$$;
revoke all on function public.admin_cost_budget_rows(date, jsonb, numeric, uuid, text) from public, anon, authenticated;

-- The same summary as before, with two changes: the rows under 'plans' (one per plan and billing cycle) no longer
-- count module accounts, whose budget is not the plan's, and a new key 'modules' says the same about the module
-- accounts together: how many are paying, their budgets added up, what they cost on average and at most, and how
-- many are over their own budget. Every other key counts every account, as before.
create or replace function public.admin_cost_budget_summary(p_month date, p_prices jsonb, p_share numeric default 0.25, p_watch numeric default 0.8, p_provider text default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as materialized (
    select r.*, (s.billing_model = 'modules') as sold_in_modules
    from public.admin_cost_budget_rows(p_month, p_prices, p_share, null, p_provider) r
    join public.subscriptions s on s.user_id = r.user_id
  )
  select jsonb_build_object(
    'paying', (select count(*) from b where b.budget_usd > 0),
    'over', (select count(*) from b where b.share > 1),
    'watch', (select count(*) from b where b.share >= p_watch and b.share <= 1),
    'budget', (select coalesce(sum(b.budget_usd), 0) from b),
    'plan_cost', (select coalesce(sum(b.plan_cost_usd), 0) from b where b.budget_usd > 0),
    'credit_cost', (select coalesce(sum(b.credit_cost_usd), 0) from b),
    'trial_cost', (select coalesce(sum(b.trial_cost_usd), 0) from b),
    'trial_accounts', (select count(*) from b where b.trial_cost_usd > 0),
    -- Spend by accounts that pay nothing and are not on a trial: test accounts, ended plans.
    'unpaid_cost', (select coalesce(sum(b.total_cost_usd - b.trial_cost_usd), 0) from b where b.budget_usd = 0),
    'plans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'plan', x.plan, 'cycle', x.billing_cycle, 'paying', x.paying, 'budget', x.budget,
        'avg_cost', x.avg_cost, 'max_cost', x.max_cost, 'over', x.over_n))
      from (
        select b.plan, b.billing_cycle, count(*) as paying, max(b.budget_usd) as budget, avg(b.plan_cost_usd) as avg_cost,
          max(b.plan_cost_usd) as max_cost, count(*) filter (where b.share > 1) as over_n
        from b where b.budget_usd > 0 and not b.sold_in_modules group by 1, 2
      ) x), '[]'::jsonb),
    'modules', (
      select jsonb_build_object(
        'paying', count(*), 'budget', coalesce(sum(b.budget_usd), 0), 'avg_cost', avg(b.plan_cost_usd),
        'max_cost', max(b.plan_cost_usd), 'over', count(*) filter (where b.share > 1))
      from b where b.budget_usd > 0 and b.sold_in_modules)
  )
$$;
revoke all on function public.admin_cost_budget_summary(date, jsonb, numeric, numeric, text) from public, anon, authenticated;

-- ---------- 2. Subscribers right now ----------
-- Accounts sold in modules, counted by what they hold and how they stand. The app knows the module prices
-- (shared/utils/modules.ts), so it turns these counts into the report by module and size.
--   n                  accounts in the group
--   cents              what they pay per month together (monthly_price_cents), before any discount
--   unpriced           of n, accounts without that number: the app counts them at the list price of what they hold
--   ending_soon        of n, free trials that end within `p_soon_days`
--   renewing           of n, paying and not set to cancel, charged again within `p_ahead_days`
--   renewing_cents, renewing_unpriced   the same two money columns for the renewing ones
-- Every status is listed (canceled ones too) and every provider: the app leaves out what it does not count.
create or replace function public.admin_module_stats(p_ahead_days integer default 30, p_soon_days integer default 3)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)
  from (
    select s.scan_size::text as scan_size, s.content_size::text as content_size, s.social_held, s.billing_cycle,
      s.status::text as status, s.cancel_at_period_end as canceling, s.provider,
      count(*) as n,
      coalesce(sum(s.monthly_price_cents), 0) as cents,
      count(*) filter (where s.monthly_price_cents is null) as unpriced,
      count(*) filter (where s.status::text = 'trialing'
        and coalesce(s.trial_end, s.current_period_end) <= now() + make_interval(days => greatest(p_soon_days, 0))) as ending_soon,
      count(*) filter (where s.status::text = 'active' and not s.cancel_at_period_end
        and s.current_period_end <= now() + make_interval(days => greatest(p_ahead_days, 1))) as renewing,
      coalesce(sum(s.monthly_price_cents) filter (where s.status::text = 'active' and not s.cancel_at_period_end
        and s.current_period_end <= now() + make_interval(days => greatest(p_ahead_days, 1))), 0) as renewing_cents,
      count(*) filter (where s.monthly_price_cents is null and s.status::text = 'active' and not s.cancel_at_period_end
        and s.current_period_end <= now() + make_interval(days => greatest(p_ahead_days, 1))) as renewing_unpriced
    from public.subscriptions s
    where s.billing_model = 'modules'
    group by 1, 2, 3, 4, 5, 6, 7
  ) x
$$;
revoke all on function public.admin_module_stats(integer, integer) from public, anon, authenticated;

-- How many accounts are on each plan sold before the modules. The same as before, without the module accounts:
-- they are counted by admin_module_stats, at what they really pay.
create or replace function public.admin_subscription_counts()
returns table (plan text, billing_cycle text, status text, provider text, canceling boolean, n integer)
language sql stable security definer set search_path = '' as $$
  select s.plan::text, s.billing_cycle, s.status::text, s.provider, s.cancel_at_period_end, count(*)::integer
  from public.subscriptions s
  where s.billing_model <> 'modules'
  group by 1, 2, 3, 4, 5
$$;
revoke all on function public.admin_subscription_counts() from public, anon, authenticated;

-- The two boxes at the top of the Subscriptions page. The same as before (the `subscription_analysis` migration of
-- 6 January 2027), with one change: 'trials' and 'paying' count the plans sold before the modules only. The module
-- accounts are counted by admin_module_stats and added by the app. The trials that paid or left, and the extra
-- credit packs, still count every account.
create or replace function public.admin_subscription_momentum(
  p_real_only boolean default false, p_trial_days integer default 90, p_ahead_days integer default 30, p_soon_days integer default 3
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with subs as (
    select s.plan::text as plan, s.billing_cycle, s.status::text as status, s.cancel_at_period_end as canceling,
      s.current_period_end, coalesce(s.trial_end, s.current_period_end) as trial_end
    from public.subscriptions s
    where (not p_real_only or s.provider = 'stripe') and s.billing_model <> 'modules'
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

-- ---------- 3. Plan changes over a period ----------
-- A 'plan_changed' entry of the billing history is one of three things, told apart by its description:
--   no description                a change between the plans sold before the modules (the only kind there was)
--   'Switched to <modules>'       the move from one of those plans to modules, on the same subscription. The account
--                                 goes on paying, so it is a switch: not a cancellation and not a new customer. (It
--                                 never was one in the churn figures either, which follow payments and cancellations.)
--   '<modules>'                   a change of modules: one added or removed, or a size changed
-- The same answer as before for the first kind, and only for it: 'moves', 'up', 'down', 'to_yearly', 'to_monthly'
-- and 'unknown' no longer mix in the other two, whose `plan` is only the largest size held. New keys:
--   switched, switched_accounts              moves from an old plan to modules by accounts that had already paid
--   switched_from                            the same by the plan and cycle they came from
--   module_changes, module_change_accounts   changes of modules by accounts that had already paid
-- 'during_trial' counts every kind, as before.
create or replace function public.admin_plan_moves(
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
      array_position(p_plan_order, e.plan::text) - array_position(p_plan_order, e.from_plan::text) as step,
      case when e.detail is null then 'plan' when e.detail like 'Switched to %' then 'switch' else 'modules' end as kind
    from public.billing_events e
    join public.subscriptions s on s.user_id = e.user_id
    left join first_paid f on f.user_id = e.user_id
    cross join r
    where e.type = 'plan_changed' and e.created_at >= r.a and e.created_at < r.z
      and (not p_real_only or s.provider = 'stripe')
  ), pd as (
    select ch.user_id, ch.from_plan, ch.from_cycle, ch.kind from ch where ch.paid
  ), m as (
    select ch.user_id, ch.from_plan, ch.from_cycle, ch.plan, ch.cycle, ch.step from ch where ch.paid and ch.kind = 'plan'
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
    'during_trial', (select count(*) from ch where not ch.paid),
    'switched', (select count(*) from pd where pd.kind = 'switch'),
    'switched_accounts', (select count(distinct pd.user_id) from pd where pd.kind = 'switch'),
    'switched_from', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select coalesce(pd.from_plan, '') as from_plan, pd.from_cycle, count(*) as n
        from pd where pd.kind = 'switch' group by 1, 2
      ) x), '[]'::jsonb),
    'module_changes', (select count(*) from pd where pd.kind = 'modules'),
    'module_change_accounts', (select count(distinct pd.user_id) from pd where pd.kind = 'modules')
  )
$$;
revoke all on function public.admin_plan_moves(date, date, text, boolean, text[]) from public, anon, authenticated;

-- ---------- 4. Revenue in a period, split by plan ----------
-- The same as before, with one change: a payment for modules comes back on a row of its own, plan 'modules', in
-- place of the row of the largest size the account held. A payment for modules is known by its description, which
-- starts with the name of a module and its size ("SEO & GEO Scan Growth + AI Content Explore"). The names are
-- the ones in shared/utils/modules.ts and plans.ts; scripts/test-module-stats.mjs fails when they stop matching.
-- (A test-mode renewal is written by process_billing_renewals without that description, so it stays on the row of
-- its size. Real payments are written by the app, with it.)
create or replace function public.admin_revenue_by_plan(p_from date, p_to date, p_tz text default 'UTC')
returns table (plan text, subscription_cents bigint, credits_cents bigint, refunds_cents bigint, payments integer)
language sql stable security definer set search_path = '' as $$
  select case when e.detail ~ '^(SEO & GEO Scan|AI Content|Social Publish) (Explore|Growth|Accelerate)' then 'modules' else e.plan::text end,
    coalesce(sum(e.amount_cents) filter (where e.type in ('subscribed', 'renewed')), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'credit_purchased'), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'refunded'), 0)::bigint,
    (count(*) filter (where e.type <> 'refunded' and e.amount_cents > 0))::integer
  from public.billing_events e
  where e.created_at >= (p_from::timestamp at time zone p_tz)
    and e.created_at < ((p_to + 1)::timestamp at time zone p_tz)
    and e.type in ('subscribed', 'renewed', 'credit_purchased', 'refunded')
  group by 1
  order by 2 desc
$$;
revoke all on function public.admin_revenue_by_plan(date, date, text) from public, anon, authenticated;
