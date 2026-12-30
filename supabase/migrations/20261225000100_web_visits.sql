-- Visits to the website and the trend chart at the top of the admin Overview.
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies, and the functions
-- can only be run with the service key.

-- ---------- Visits ----------
-- Only a count is kept: how many visits began in each hour, split by the visitor's country (the hosting platform's
-- estimate, '' when unknown). There is no row per visitor and nothing that identifies anyone.
-- `test` marks visits to a developer's local copy of the website. They share this database, so they are kept apart
-- and never show in the live numbers.
-- Hours are UTC hours. In a time zone that is half an hour off (India, for example) a visit can therefore land in the
-- neighbouring hour of the staff member's day.
create table public.web_visits (
  hour    timestamptz not null,
  country text not null default '',
  test    boolean not null default false,
  visits  integer not null default 0,
  primary key (hour, country, test)
);
alter table public.web_visits enable row level security;

-- One more visit in the hour that is running now.
create function public.count_web_visit(p_country text default '', p_test boolean default false)
returns void
language sql security definer set search_path = '' as $$
  insert into public.web_visits (hour, country, test, visits)
  values (date_trunc('hour', now(), 'UTC'), coalesce(p_country, ''), coalesce(p_test, false), 1)
  on conflict (hour, country, test) do update set visits = public.web_visits.visits + 1
$$;
revoke all on function public.count_web_visit(text, boolean) from public, anon, authenticated;

-- ---------- The trend chart ----------
-- Per hour, day, week (starting Monday) or month of the staff member's own calendar (`p_tz`), both end days included:
--   visits      visits to the website (see above)
--   signups     new accounts (invited team members have no plan of their own, so they are not counted)
--   trials      7-day free trials started
--   sales_cents plan payments: first payments and renewals, before refunds. Credit packs are not in it.
-- The same definitions as admin_kpis, so the chart adds up to the headline numbers. Every bucket in the range is
-- returned, empty ones as zeros. `bucket` is the local time the bucket starts.
create function public.admin_trend_series(p_from date, p_to date, p_bucket text, p_tz text default 'UTC', p_test boolean default false)
returns table (bucket timestamp, visits bigint, signups bigint, trials bigint, sales_cents bigint)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z,
      case when p_bucket in ('hour', 'day', 'week', 'month') then p_bucket else 'day' end as unit
  ), buckets as (
    select g as bucket
    from r, generate_series(date_trunc(r.unit, p_from::timestamp), date_trunc(r.unit, p_to::timestamp + interval '23 hours'), ('1 ' || r.unit)::interval) g
  ), v as (
    select date_trunc(r.unit, w.hour at time zone p_tz) as bucket, sum(w.visits) as n
    from public.web_visits w, r
    where w.hour >= r.a and w.hour < r.z and (p_test or not w.test)
    group by 1
  ), s as (
    select date_trunc(r.unit, u.created_at at time zone p_tz) as bucket, count(*) as n
    from auth.users u, r
    where u.created_at >= r.a and u.created_at < r.z
      and exists (select 1 from public.subscriptions x where x.user_id = u.id)
    group by 1
  ), e as (
    select date_trunc(r.unit, b.created_at at time zone p_tz) as bucket,
      count(*) filter (where b.type = 'trial_started') as trials,
      coalesce(sum(b.amount_cents) filter (where b.type in ('subscribed', 'renewed')), 0) as sales_cents
    from public.billing_events b, r
    where b.created_at >= r.a and b.created_at < r.z and b.type in ('trial_started', 'subscribed', 'renewed')
    group by 1
  )
  select k.bucket, coalesce(v.n, 0)::bigint, coalesce(s.n, 0)::bigint, coalesce(e.trials, 0)::bigint, coalesce(e.sales_cents, 0)::bigint
  from buckets k
    left join v on v.bucket = k.bucket
    left join s on s.bucket = k.bucket
    left join e on e.bucket = k.bucket
  order by k.bucket
$$;
revoke all on function public.admin_trend_series(date, date, text, text, boolean) from public, anon, authenticated;
