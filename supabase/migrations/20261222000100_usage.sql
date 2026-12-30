-- Cost control: every paid call to an outside service (OpenRouter text and pictures, DataForSEO) is written down,
-- so the admin area can show what each customer, feature and section (SEO, GEO, Content) really costs, check it
-- against 25% of what the customer pays, and compare our own records with the providers' bills.
-- Everything here is server-only: Row Level Security on with no policies, functions callable with the service key only.

-- ---------- One row per paid call ----------
-- No foreign keys on purpose: the record of what was spent must outlive a deleted account, website or article.
create table public.ai_usage (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  account_id uuid,
  site_id    uuid,
  -- What the customer was doing: scan_full, scan_lite, prescan, article, picture, topics, profile, editor, category, untagged.
  feature    text not null,
  section    text not null check (section in ('seo', 'geo', 'content', 'internal')),
  -- The step inside the feature, for example 'ask' (one AI assistant answering one question) or 'keywords'.
  step       text not null default '',
  provider   text not null,
  model      text not null default '',
  -- The AI assistant being tested (chatgpt, gemini...), when the call is one of its answers.
  engine     text not null default '',
  tokens_in  integer not null default 0,
  tokens_out integer not null default 0,
  cost_usd   numeric(12, 6) not null default 0,
  -- False: the call failed or its answer could not be used, so the money (if any) bought nothing.
  ok         boolean not null default true,
  error      text,
  ref_kind   text,
  ref_id     uuid,
  trigger    text not null default 'customer' check (trigger in ('customer', 'autopilot', 'staff', 'system')),
  paid_with  text not null default 'plan' check (paid_with in ('plan', 'credit', 'trial', 'internal')),
  ms         integer
);
create index ai_usage_created_idx on public.ai_usage (created_at);
create index ai_usage_account_idx on public.ai_usage (account_id, created_at);
create index ai_usage_ref_idx     on public.ai_usage (ref_id) where ref_id is not null;
alter table public.ai_usage enable row level security;

-- The same numbers added up per UTC day and kept for good. The call-by-call rows above are deleted after 90 days.
create table public.ai_usage_daily (
  day        date not null,
  account_id uuid,
  feature    text not null,
  section    text not null,
  step       text not null default '',
  provider   text not null,
  model      text not null default '',
  engine     text not null default '',
  trigger    text not null,
  paid_with  text not null,
  ok         boolean not null,
  calls      integer not null,
  tokens_in  bigint not null default 0,
  tokens_out bigint not null default 0,
  cost_usd   numeric(14, 6) not null default 0
);
create index ai_usage_daily_day_idx     on public.ai_usage_daily (day);
create index ai_usage_daily_account_idx on public.ai_usage_daily (account_id, day);
alter table public.ai_usage_daily enable row level security;

-- What each provider says we have spent in total, read once a day. Two readings side by side give the provider's
-- own figure for the time between them, which is compared with our records for the same time.
create table public.provider_bills (
  id        bigint generated always as identity primary key,
  provider  text not null,
  taken_at  timestamptz not null default now(),
  spent_usd numeric(14, 6) not null,
  detail    jsonb not null default '{}'
);
create index provider_bills_idx on public.provider_bills (provider, taken_at desc);
alter table public.provider_bills enable row level security;

-- Alerts already raised, so staff are told once and not every day. `period` is a month ('2026-12') or a day.
create table public.ai_cost_alerts (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('over_budget', 'watch', 'spike', 'bill_gap')),
  account_id uuid not null default '00000000-0000-0000-0000-000000000000',
  period     text not null,
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (kind, account_id, period)
);
create index ai_cost_alerts_created_idx on public.ai_cost_alerts (created_at desc);
alter table public.ai_cost_alerts enable row level security;

-- ---------- Limits that hold on every server ----------
-- How many times something was done in the current window, per key (for example 'article-write:<account id>').
create table public.rate_counters (
  key      text primary key,
  n        integer not null,
  reset_at timestamptz not null
);
alter table public.rate_counters enable row level security;

-- Counts one more use. True while the count is within `p_limit` for the window; the window restarts once it has passed.
create function public.take_rate(p_key text, p_limit integer, p_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  insert into public.rate_counters as c (key, n, reset_at) values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set
    n = case when c.reset_at <= now() then 1 else c.n + 1 end,
    reset_at = case when c.reset_at <= now() then now() + make_interval(secs => p_seconds) else c.reset_at end
  returning c.n into v_n;
  return v_n <= p_limit;
end $$;
revoke all on function public.take_rate(text, integer, integer) from public, anon, authenticated;

-- ---------- An article can be written a limited number of times ----------
alter table public.articles add column writes integer not null default 0;
update public.articles set writes = 1 where html is not null;

-- ---------- Reading the records ----------
-- Every call between two moments. Recent ones come from the call-by-call table; older ones (already deleted there)
-- from the daily totals, placed at midday UTC of their day.
create function public.admin_usage_rows(p_a timestamptz, p_z timestamptz)
returns table (
  created_at timestamptz, account_id uuid, feature text, section text, step text, provider text, model text, engine text,
  trigger text, paid_with text, ok boolean, calls integer, tokens_in bigint, tokens_out bigint, cost_usd numeric, ref_id uuid
)
language sql stable security definer set search_path = '' as $$
  with b as (select (now() at time zone 'UTC')::date - 89 as day)
  select u.created_at, u.account_id, u.feature, u.section, u.step, u.provider, u.model, u.engine,
    u.trigger, u.paid_with, u.ok, 1, u.tokens_in::bigint, u.tokens_out::bigint, u.cost_usd, u.ref_id
  from public.ai_usage u, b
  where u.created_at >= p_a and u.created_at < p_z and u.created_at >= (b.day::timestamp at time zone 'UTC')
  union all
  select (d.day::timestamp + interval '12 hours') at time zone 'UTC', d.account_id, d.feature, d.section, d.step, d.provider, d.model, d.engine,
    d.trigger, d.paid_with, d.ok, d.calls, d.tokens_in, d.tokens_out, d.cost_usd, null::uuid
  from public.ai_usage_daily d, b
  where d.day < b.day
    and (d.day::timestamp + interval '12 hours') at time zone 'UTC' >= p_a
    and (d.day::timestamp + interval '12 hours') at time zone 'UTC' < p_z
$$;
revoke all on function public.admin_usage_rows(timestamptz, timestamptz) from public, anon, authenticated;

-- Run once a day: adds up every finished UTC day (the last two are redone, in case a late row arrived), then deletes
-- call-by-call rows older than 90 days and limit counters that have run out.
create function public.admin_usage_rollup()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_from date;
  v_rolled integer;
  v_deleted integer;
begin
  select coalesce(max(day) - 1, date '2000-01-01') into v_from from public.ai_usage_daily;
  v_from := greatest(v_from, v_today - 85);
  delete from public.ai_usage_daily where day >= v_from;
  insert into public.ai_usage_daily (day, account_id, feature, section, step, provider, model, engine, trigger, paid_with, ok, calls, tokens_in, tokens_out, cost_usd)
  select (u.created_at at time zone 'UTC')::date, u.account_id, u.feature, u.section, u.step, u.provider, u.model, u.engine, u.trigger, u.paid_with, u.ok,
    count(*)::integer, sum(u.tokens_in), sum(u.tokens_out), sum(u.cost_usd)
  from public.ai_usage u
  where u.created_at >= (v_from::timestamp at time zone 'UTC') and u.created_at < (v_today::timestamp at time zone 'UTC')
  group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11;
  get diagnostics v_rolled = row_count;
  delete from public.ai_usage where created_at < ((v_today - 90)::timestamp at time zone 'UTC');
  get diagnostics v_deleted = row_count;
  delete from public.rate_counters where reset_at < now() - interval '1 day';
  return jsonb_build_object('from', v_from, 'rows', v_rolled, 'deleted', v_deleted);
end $$;
revoke all on function public.admin_usage_rollup() from public, anon, authenticated;

-- What was spent in a period: in total, by section, feature, step, AI assistant and model, and over time.
-- `p_user` narrows it to one customer. Days are the staff member's own calendar days, both ends included.
-- "Units" are whole jobs (one scan, one article): calls that belong to the same scan or article are added up.
create function public.admin_cost_report(p_from date, p_to date, p_bucket text, p_tz text default 'UTC', p_user uuid default null)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), u as materialized (
    select x.* from r, public.admin_usage_rows(r.a, r.z) x where p_user is null or x.account_id = p_user
  ), units as (
    select u.feature, u.ref_id, sum(u.cost_usd) as cost from u where u.ref_id is not null group by 1, 2
  ), unit_stats as (
    select units.feature, count(*) as units, avg(units.cost) as avg_cost, max(units.cost) as max_cost from units group by 1
  ), buckets as (
    select g::date as bucket
    from generate_series(date_trunc(p_bucket, p_from::timestamp), date_trunc(p_bucket, p_to::timestamp), ('1 ' || p_bucket)::interval) g
  ), s as (
    select date_trunc(p_bucket, u.created_at at time zone p_tz)::date as bucket, u.section, sum(u.cost_usd) as cost from u group by 1, 2
  )
  select jsonb_build_object(
    'cost', (select coalesce(sum(u.cost_usd), 0) from u),
    'calls', (select coalesce(sum(u.calls), 0) from u),
    'failed_cost', (select coalesce(sum(u.cost_usd), 0) from u where not u.ok),
    'failed_calls', (select coalesce(sum(u.calls), 0) from u where not u.ok),
    'internal_cost', (select coalesce(sum(u.cost_usd), 0) from u where u.paid_with = 'internal'),
    'trial_cost', (select coalesce(sum(u.cost_usd), 0) from u where u.paid_with = 'trial'),
    'credit_cost', (select coalesce(sum(u.cost_usd), 0) from u where u.paid_with = 'credit'),
    'autopilot_cost', (select coalesce(sum(u.cost_usd), 0) from u where u.trigger = 'autopilot'),
    'untagged_cost', (select coalesce(sum(u.cost_usd), 0) from u where u.feature = 'untagged'),
    'untagged_calls', (select coalesce(sum(u.calls), 0) from u where u.feature = 'untagged'),
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('section', x.section, 'cost', x.cost, 'calls', x.calls) order by x.cost desc)
      from (select u.section, sum(u.cost_usd) as cost, sum(u.calls) as calls from u group by 1) x), '[]'::jsonb),
    'features', coalesce((
      select jsonb_agg(jsonb_build_object(
        'feature', x.feature, 'cost', x.cost, 'calls', x.calls, 'failed_cost', x.failed_cost,
        'units', coalesce(us.units, 0), 'avg_unit', us.avg_cost, 'max_unit', us.max_cost) order by x.cost desc)
      from (
        select u.feature, sum(u.cost_usd) as cost, sum(u.calls) as calls, coalesce(sum(u.cost_usd) filter (where not u.ok), 0) as failed_cost
        from u group by 1
      ) x left join unit_stats us on us.feature = x.feature), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('section', x.section, 'step', x.step, 'cost', x.cost, 'calls', x.calls) order by x.cost desc)
      from (select u.section, u.step, sum(u.cost_usd) as cost, sum(u.calls) as calls from u group by 1, 2) x), '[]'::jsonb),
    'engines', coalesce((
      select jsonb_agg(jsonb_build_object('engine', x.engine, 'cost', x.cost, 'calls', x.calls, 'failed_calls', x.failed_calls, 'scans', x.scans) order by x.cost desc)
      from (
        select u.engine, sum(u.cost_usd) as cost, sum(u.calls) as calls, coalesce(sum(u.calls) filter (where not u.ok), 0) as failed_calls,
          count(distinct u.ref_id) as scans
        from u where u.engine <> '' group by 1
      ) x), '[]'::jsonb),
    'models', coalesce((
      select jsonb_agg(jsonb_build_object(
        'provider', x.provider, 'model', x.model, 'cost', x.cost, 'calls', x.calls, 'tokens_in', x.tokens_in, 'tokens_out', x.tokens_out) order by x.cost desc)
      from (
        select u.provider, u.model, sum(u.cost_usd) as cost, sum(u.calls) as calls, sum(u.tokens_in) as tokens_in, sum(u.tokens_out) as tokens_out
        from u group by 1, 2 order by 3 desc limit 40
      ) x), '[]'::jsonb),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', x.bucket, 'seo', x.seo, 'geo', x.geo, 'content', x.content, 'internal', x.internal) order by x.bucket)
      from (
        select b.bucket,
          coalesce(sum(s.cost) filter (where s.section = 'seo'), 0) as seo,
          coalesce(sum(s.cost) filter (where s.section = 'geo'), 0) as geo,
          coalesce(sum(s.cost) filter (where s.section = 'content'), 0) as content,
          coalesce(sum(s.cost) filter (where s.section = 'internal'), 0) as internal
        from buckets b left join s on s.bucket = b.bucket group by b.bucket
      ) x), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_cost_report(date, date, text, text, uuid) from public, anon, authenticated;

-- ---------- The 25% check ----------
-- One row per account for a calendar month (UTC): what it may cost us (`p_share` of its plan price per month, taken
-- from `p_prices`, e.g. {"growth/yearly": 7900} in cents) and what it did cost. Only spend covered by the plan counts
-- against the budget: extra credits are paid for separately, and a trial has paid nothing yet.
-- Listed: every paying account, and any other account that cost something in the month.
create function public.admin_cost_budget_rows(p_month date, p_prices jsonb, p_share numeric default 0.25, p_user uuid default null)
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
      case when s.status::text in ('active', 'past_due')
        then round(coalesce((p_prices ->> (s.plan::text || '/' || s.billing_cycle))::numeric, 0) / 100 * p_share, 4)
        else 0 end as budget_usd,
      coalesce(sp.plan_cost, 0) as plan_cost_usd, coalesce(sp.credit_cost, 0) as credit_cost_usd,
      coalesce(sp.trial_cost, 0) as trial_cost_usd, coalesce(sp.total_cost, 0) as total_cost_usd
    from public.subscriptions s
    join auth.users au on au.id = s.user_id
    left join public.profiles p on p.id = s.user_id
    left join spend sp on sp.account_id = s.user_id
    where (p_user is null or s.user_id = p_user)
      and (sp.account_id is not null or s.status::text in ('active', 'past_due'))
  )
  select base.*, case when base.budget_usd > 0 then round(base.plan_cost_usd / base.budget_usd, 4) end
  from base
$$;
revoke all on function public.admin_cost_budget_rows(date, jsonb, numeric, uuid) from public, anon, authenticated;

-- The month in one object: how many paying accounts are over budget or close to it, and each plan's real numbers.
create function public.admin_cost_budget_summary(p_month date, p_prices jsonb, p_share numeric default 0.25, p_watch numeric default 0.8)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as materialized (select * from public.admin_cost_budget_rows(p_month, p_prices, p_share))
  select jsonb_build_object(
    'paying', (select count(*) from b where b.budget_usd > 0),
    'over', (select count(*) from b where b.share > 1),
    'watch', (select count(*) from b where b.share >= p_watch and b.share <= 1),
    'budget', (select coalesce(sum(b.budget_usd), 0) from b),
    'plan_cost', (select coalesce(sum(b.plan_cost_usd), 0) from b where b.budget_usd > 0),
    'credit_cost', (select coalesce(sum(b.credit_cost_usd), 0) from b),
    'trial_cost', (select coalesce(sum(b.trial_cost_usd), 0) from b),
    'trial_accounts', (select count(*) from b where b.trial_cost_usd > 0),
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
revoke all on function public.admin_cost_budget_summary(date, jsonb, numeric, numeric) from public, anon, authenticated;

-- The accounts of a month, the ones nearest to (or furthest over) their budget first.
-- `p_state`: 'over', 'watch', 'ok' (paying and under the watch line) or 'unpaid' (cost something without a paid plan).
create function public.admin_cost_accounts(
  p_month date, p_prices jsonb, p_share numeric default 0.25, p_watch numeric default 0.8,
  p_search text default null, p_state text default null, p_limit integer default 25, p_offset integer default 0
)
returns table (
  user_id uuid, email text, full_name text, plan text, billing_cycle text, status text, provider text,
  budget_usd numeric, plan_cost_usd numeric, credit_cost_usd numeric, trial_cost_usd numeric, total_cost_usd numeric, share numeric,
  total bigint
)
language sql stable security definer set search_path = '' as $$
  select b.*, count(*) over ()
  from public.admin_cost_budget_rows(p_month, p_prices, p_share) b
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
revoke all on function public.admin_cost_accounts(date, jsonb, numeric, numeric, text, text, integer, integer) from public, anon, authenticated;

-- Our records against each provider's own figure, for the time between two readings of their total. Newest first.
create function public.admin_cost_bills(p_limit integer default 60)
returns table (provider text, from_at timestamptz, to_at timestamptz, billed_usd numeric, recorded_usd numeric)
language sql stable security definer set search_path = '' as $$
  with w as (
    select b.provider, lag(b.taken_at) over (partition by b.provider order by b.taken_at) as from_at, b.taken_at as to_at,
      b.spent_usd - lag(b.spent_usd) over (partition by b.provider order by b.taken_at) as billed
    from public.provider_bills b
  )
  select w.provider, w.from_at, w.to_at, w.billed,
    (select coalesce(sum(u.cost_usd), 0) from public.ai_usage u
      where u.provider = w.provider and u.created_at >= w.from_at and u.created_at < w.to_at)
  from w
  where w.from_at is not null
  order by w.to_at desc, w.provider
  limit least(greatest(p_limit, 1), 400)
$$;
revoke all on function public.admin_cost_bills(integer) from public, anon, authenticated;

-- ---------- The headline numbers now use the complete records ----------
-- `ai_cost_usd` is every recorded call in the period. Before these records existed only the totals kept on each scan
-- and article are known, so for that earlier time those are used instead.
create or replace function public.admin_kpis(p_from date, p_to date, p_tz text default 'UTC')
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), started as (
    select coalesce(least(
      (select min(u.created_at) from public.ai_usage u),
      (select min(d.day)::timestamp at time zone 'UTC' from public.ai_usage_daily d)
    ), 'infinity'::timestamptz) as at
  ), ev as (
    select
      coalesce(sum(e.amount_cents) filter (where e.type in ('subscribed', 'renewed')), 0) as subscription_cents,
      coalesce(sum(e.amount_cents) filter (where e.type = 'subscribed'), 0) as new_cents,
      coalesce(sum(e.amount_cents) filter (where e.type = 'renewed'), 0) as renewal_cents,
      coalesce(sum(e.amount_cents) filter (where e.type = 'credit_purchased'), 0) as credits_cents,
      coalesce(sum(e.amount_cents) filter (where e.type = 'refunded'), 0) as refunds_cents,
      count(*) filter (where e.type in ('subscribed', 'renewed', 'credit_purchased') and e.amount_cents > 0) as payments,
      count(distinct e.user_id) filter (where e.type in ('subscribed', 'renewed', 'credit_purchased') and e.amount_cents > 0) as paying_customers,
      count(*) filter (where e.type = 'refunded') as refunds,
      count(*) filter (where e.type = 'payment_failed') as failed_payments,
      coalesce(sum(e.amount_cents) filter (where e.type = 'payment_failed'), 0) as failed_cents,
      count(*) filter (where e.type = 'trial_started') as trials_started,
      count(*) filter (where e.type in ('canceled', 'expired')) as cancellations
    from public.billing_events e, r
    where e.created_at >= r.a and e.created_at < r.z
  ), first_paid as (
    -- The first real plan payment of each account, whichever way it started.
    select e.user_id, min(e.created_at) as at
    from public.billing_events e
    where e.type in ('subscribed', 'renewed') and e.amount_cents > 0
    group by e.user_id
  )
  select jsonb_build_object(
    'subscription_cents', ev.subscription_cents,
    'new_cents', ev.new_cents,
    'renewal_cents', ev.renewal_cents,
    'credits_cents', ev.credits_cents,
    'refunds_cents', ev.refunds_cents,
    'payments', ev.payments,
    'paying_customers', ev.paying_customers,
    'refunds', ev.refunds,
    'failed_payments', ev.failed_payments,
    'failed_cents', ev.failed_cents,
    'trials_started', ev.trials_started,
    'cancellations', ev.cancellations,
    -- Of the trials started in the period, how many have paid since.
    'trials_converted', (
      select count(*) from public.billing_events t, r
      where t.type = 'trial_started' and t.created_at >= r.a and t.created_at < r.z
        and exists (select 1 from first_paid f where f.user_id = t.user_id and f.at >= t.created_at)
    ),
    -- Cancellations by accounts that had paid at least once (a trial that walks away is not churn).
    'churned_paid', (
      select count(*) from public.billing_events c, r
      where c.type in ('canceled', 'expired') and c.created_at >= r.a and c.created_at < r.z
        and exists (select 1 from first_paid f where f.user_id = c.user_id and f.at <= c.created_at)
    ),
    'new_paying', (select count(*) from first_paid f, r where f.at >= r.a and f.at < r.z),
    -- New accounts. Invited team members have no subscription row of their own, so they are not counted.
    'signups', (
      select count(*) from auth.users u, r
      where u.created_at >= r.a and u.created_at < r.z
        and exists (select 1 from public.subscriptions s where s.user_id = u.id)
    ),
    'articles_written', (
      select count(*) from public.articles a, r
      where a.writing_started_at >= r.a and a.writing_started_at < r.z and a.status in ('draft', 'publishing', 'published')
    ),
    'articles_failed', (
      select count(*) from public.articles a, r
      where a.writing_started_at >= r.a and a.writing_started_at < r.z and a.status = 'failed'
    ),
    'articles_published', (select count(*) from public.articles a, r where a.published_at >= r.a and a.published_at < r.z),
    'article_cost_usd', (
      select coalesce(sum(a.cost_usd), 0) from public.articles a, r
      where a.writing_started_at >= r.a and a.writing_started_at < r.z
    ),
    'scans', (select count(*) from public.scans s, r where s.created_at >= r.a and s.created_at < r.z),
    'scan_cost_usd', (select coalesce(sum(s.cost_usd), 0) from public.scans s, r where s.created_at >= r.a and s.created_at < r.z),
    'ai_cost_usd',
      (select coalesce(sum(u.cost_usd), 0) from r, public.admin_usage_rows(r.a, r.z) u)
      + (select coalesce(sum(a.cost_usd), 0) from public.articles a, r, started
          where a.writing_started_at >= r.a and a.writing_started_at < r.z and a.writing_started_at < started.at)
      + (select coalesce(sum(s.cost_usd), 0) from public.scans s, r, started
          where s.created_at >= r.a and s.created_at < r.z and s.created_at < started.at)
      + (select coalesce(sum(e.cost_usd), 0) from public.editor_articles e, r, started
          where e.created_at >= r.a and e.created_at < r.z and e.created_at < started.at)
  )
  from ev
$$;
revoke all on function public.admin_kpis(date, date, text) from public, anon, authenticated;
