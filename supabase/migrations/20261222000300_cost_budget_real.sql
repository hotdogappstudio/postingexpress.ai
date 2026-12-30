-- The 25% check must only give a budget to accounts that really pay. With real payments on, a plan that was not
-- started through the payment provider is a test or seeded account: it pays nothing, so it gets no budget, its spend
-- shows as unpaid, and it does not pull a plan's averages up or down. `p_provider` names the real provider ('stripe');
-- left empty (test mode), every running plan counts, as before.
drop function public.admin_cost_accounts(date, jsonb, numeric, numeric, text, text, integer, integer);
drop function public.admin_cost_budget_summary(date, jsonb, numeric, numeric);
drop function public.admin_cost_budget_rows(date, jsonb, numeric, uuid);

create function public.admin_cost_budget_rows(p_month date, p_prices jsonb, p_share numeric default 0.25, p_user uuid default null, p_provider text default null)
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
        then round(coalesce((p_prices ->> (s.plan::text || '/' || s.billing_cycle))::numeric, 0) / 100 * p_share, 4)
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

create function public.admin_cost_budget_summary(p_month date, p_prices jsonb, p_share numeric default 0.25, p_watch numeric default 0.8, p_provider text default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as materialized (select * from public.admin_cost_budget_rows(p_month, p_prices, p_share, null, p_provider))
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
        from b where b.budget_usd > 0 group by 1, 2
      ) x), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_cost_budget_summary(date, jsonb, numeric, numeric, text) from public, anon, authenticated;

create function public.admin_cost_accounts(
  p_month date, p_prices jsonb, p_share numeric default 0.25, p_watch numeric default 0.8,
  p_search text default null, p_state text default null, p_limit integer default 25, p_offset integer default 0, p_provider text default null
)
returns table (
  user_id uuid, email text, full_name text, plan text, billing_cycle text, status text, provider text,
  budget_usd numeric, plan_cost_usd numeric, credit_cost_usd numeric, trial_cost_usd numeric, total_cost_usd numeric, share numeric,
  total bigint
)
language sql stable security definer set search_path = '' as $$
  select b.*, count(*) over ()
  from public.admin_cost_budget_rows(p_month, p_prices, p_share, null, p_provider) b
  where (p_search is null or b.email ilike '%' || p_search || '%' or b.full_name ilike '%' || p_search || '%')
    and (p_state is null or case p_state
      when 'over' then b.share > 1
      when 'watch' then b.share >= p_watch and b.share <= 1
      when 'ok' then b.budget_usd > 0 and coalesce(b.share, 0) < p_watch
      when 'unpaid' then b.budget_usd = 0
      else true end)
  order by b.share desc nulls last, b.total_cost_usd desc, b.email
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_cost_accounts(date, jsonb, numeric, numeric, text, text, integer, integer, text) from public, anon, authenticated;
