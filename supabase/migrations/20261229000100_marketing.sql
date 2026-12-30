-- The admin's Marketing page: where visits come from, the pages they land on, how each channel turns into sign-ups
-- and paying customers (also per country), what was spent on ads, and whether the customers we win stay.
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies, and the functions
-- can only be run with the service key.

-- ---------- Visits, with where they came from ----------
-- Until now a visit was only a count per hour and country (web_visits, which stays as it is for the Overview chart).
-- From here on each visit is also counted here with its channel (organic search, paid social...), its named source
-- (Google, Meta, Yahoo Japan, Naver, ChatGPT... or the address of the website the click was on), the campaign tag on
-- the link, the page it began on and the kind of device. The server works these out (shared/utils/marketing.ts).
-- Still only counts: there is no row per visitor and nothing that identifies anyone.
create table public.web_visit_sources (
  hour         timestamptz not null,
  country      text not null default '',
  test         boolean not null default false,
  -- 'unknown' for visits from before sources were recorded.
  channel      text not null default 'unknown',
  source       text not null default '',
  campaign     text not null default '',
  landing_path text not null default '',
  device       text not null default '',
  visits       integer not null default 0,
  primary key (hour, country, test, channel, source, campaign, landing_path, device)
);
alter table public.web_visit_sources enable row level security;

-- One more visit in the hour that is running now, in both tables. The new arguments are optional, so a server that
-- has not been updated yet keeps counting: its visits are filed as 'unknown'.
-- Nothing else may count a visit while the old numbers are copied over below, so the two tables start out equal.
lock table public.web_visits in share row exclusive mode;
drop function public.count_web_visit(text, boolean);

create function public.count_web_visit(
  p_country text default '', p_test boolean default false, p_channel text default null, p_source text default null,
  p_campaign text default null, p_landing text default null, p_device text default null
)
returns void
language sql security definer set search_path = '' as $$
  insert into public.web_visits (hour, country, test, visits)
  values (date_trunc('hour', now(), 'UTC'), coalesce(p_country, ''), coalesce(p_test, false), 1)
  on conflict (hour, country, test) do update set visits = public.web_visits.visits + 1;

  insert into public.web_visit_sources (hour, country, test, channel, source, campaign, landing_path, device, visits)
  values (
    date_trunc('hour', now(), 'UTC'), coalesce(p_country, ''), coalesce(p_test, false),
    coalesce(nullif(left(btrim(p_channel), 30), ''), 'unknown'), left(coalesce(p_source, ''), 100),
    left(coalesce(p_campaign, ''), 100), left(coalesce(p_landing, ''), 150), left(coalesce(p_device, ''), 20), 1
  )
  on conflict (hour, country, test, channel, source, campaign, landing_path, device)
  do update set visits = public.web_visit_sources.visits + 1;
$$;
revoke all on function public.count_web_visit(text, boolean, text, text, text, text, text) from public, anon, authenticated;

-- The visits counted so far, so the Marketing page shows the same totals as the Overview. Where they came from was
-- not kept, so they are 'unknown' ("Not recorded" on the page).
insert into public.web_visit_sources (hour, country, test, channel, visits)
select w.hour, w.country, w.test, 'unknown', w.visits from public.web_visits w;

-- ---------- Ad spend ----------
-- What was spent on marketing in one month on one channel, typed in by staff. `source` is the platform the money
-- went to (Google, Meta, Yahoo Japan, Naver...) and `country` the market it was spent on; both are '' when the spend
-- was not for one platform or one country. Amounts are US dollars in cents, like revenue.
create table public.marketing_spend (
  id           uuid primary key default gen_random_uuid(),
  month        date not null check (extract(day from month) = 1),
  channel      text not null check (channel in ('organic_search', 'paid_search', 'organic_social', 'paid_social', 'ai', 'email', 'referral', 'other')),
  source       text not null default '' check (char_length(source) <= 100),
  country      text not null default '' check (country = '' or country ~ '^[A-Z]{2}$'),
  amount_cents integer not null check (amount_cents >= 0),
  note         text not null default '' check (char_length(note) <= 300),
  updated_by   text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (month, channel, source, country)
);
alter table public.marketing_spend enable row level security;

-- ---------- Report: visits ----------
-- Visits in a period of the staff member's own calendar (`p_tz`), both end days included, as one JSON object:
--   buckets         the local start of every hour, day, week or month in the period
--   series          visits per bucket and channel
--   country_series  visits per bucket and country (only when countries are picked)
--   countries       visits per country and channel: always every country, so more can be picked from it
--   top_sources     per country, where most visits from outside came from
--   sources, landings, campaigns, devices: the breakdowns, each with its country
--   first_visit, first_source: when counting began, and when sources began to be recorded
-- `p_countries` narrows everything but `countries` and `top_sources` down to those countries ('' is "not known").
-- Visits to a developer's local copy only count when `p_test` is true.
create function public.admin_marketing_visits(
  p_from date, p_to date, p_tz text default 'UTC', p_bucket text default 'day',
  p_countries text[] default null, p_test boolean default false
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z,
      case when p_bucket in ('hour', 'day', 'week', 'month') then p_bucket else 'day' end as unit
  ), w as (
    select date_trunc(r.unit, s.hour at time zone p_tz) as bucket,
      s.country, s.channel, s.source, s.campaign, s.landing_path, s.device, s.visits
    from public.web_visit_sources s, r
    where s.hour >= r.a and s.hour < r.z and (p_test or not s.test)
  ), v as (
    select * from w where p_countries is null or w.country = any (p_countries)
  )
  select jsonb_build_object(
    'buckets', (
      select jsonb_agg(to_char(g, 'YYYY-MM-DD"T"HH24:MI:SS') order by g)
      from r, generate_series(date_trunc(r.unit, p_from::timestamp), date_trunc(r.unit, p_to::timestamp + interval '23 hours'), ('1 ' || r.unit)::interval) g
    ),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object('bucket', to_char(x.bucket, 'YYYY-MM-DD"T"HH24:MI:SS'), 'channel', x.channel, 'visits', x.n))
      from (select v.bucket, v.channel, sum(v.visits) as n from v group by 1, 2) x
    ), '[]'::jsonb),
    'country_series', case when p_countries is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('bucket', to_char(x.bucket, 'YYYY-MM-DD"T"HH24:MI:SS'), 'country', x.country, 'visits', x.n))
      from (select v.bucket, v.country, sum(v.visits) as n from v group by 1, 2) x
    ), '[]'::jsonb) end,
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'channel', x.channel, 'visits', x.n))
      from (select w.country, w.channel, sum(w.visits) as n from w group by 1, 2) x
    ), '[]'::jsonb),
    'top_sources', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'source', x.source, 'visits', x.n))
      from (
        select distinct on (y.country) y.country, y.source, y.n
        from (select w.country, w.source, sum(w.visits) as n from w where w.channel not in ('unknown', 'direct') group by 1, 2) y
        order by y.country, y.n desc, y.source
      ) x
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'channel', x.channel, 'source', x.source, 'visits', x.n))
      from (select v.country, v.channel, v.source, sum(v.visits) as n from v group by 1, 2, 3 order by 4 desc limit 5000) x
    ), '[]'::jsonb),
    'landings', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'path', x.landing_path, 'visits', x.n, 'external', x.ext))
      from (
        select v.country, v.landing_path, sum(v.visits) as n,
          coalesce(sum(v.visits) filter (where v.channel not in ('unknown', 'direct')), 0) as ext
        from v where v.landing_path <> '' group by 1, 2 order by 3 desc limit 5000
      ) x
    ), '[]'::jsonb),
    'campaigns', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'campaign', x.campaign, 'channel', x.channel, 'source', x.source, 'visits', x.n))
      from (select v.country, v.campaign, v.channel, v.source, sum(v.visits) as n from v where v.campaign <> '' group by 1, 2, 3, 4 order by 5 desc limit 2000) x
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('country', x.country, 'device', x.device, 'visits', x.n))
      from (select v.country, v.device, sum(v.visits) as n from v where v.channel <> 'unknown' group by 1, 2) x
    ), '[]'::jsonb),
    'first_visit', (select min(s.hour) from public.web_visit_sources s where p_test or not s.test),
    'first_source', (select min(s.hour) from public.web_visit_sources s where s.channel <> 'unknown' and (p_test or not s.test))
  )
$$;
revoke all on function public.admin_marketing_visits(date, date, text, text, text[], boolean) from public, anon, authenticated;

-- ---------- Report: what the accounts did ----------
-- Accounts that did something in the period, grouped by how they first found us (the campaign tags, referrer and
-- landing page of their very first visit, see account_insights) and by country. The server turns those into channels
-- with the same code that files visits, so a visit and the sign-up it led to land in the same channel.
-- The same definitions as admin_kpis, so the totals agree with the Overview:
--   signups     accounts created in the period
--   trials      7-day free trials started in the period
--   new_paying  accounts whose first plan payment fell in the period
--   net_cents   money kept in the period: plan payments and credit packs, minus refunds
-- An account's country is where it signed up from (the same estimate visits use), else the country the customer chose.
-- `recorded` is false for accounts from before sources were saved.
create function public.admin_marketing_accounts(p_from date, p_to date, p_tz text default 'UTC')
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), first_paid as (
    select e.user_id, min(e.created_at) as at
    from public.billing_events e
    where e.type in ('subscribed', 'renewed') and e.amount_cents > 0
    group by e.user_id
  ), ev as (
    select e.user_id,
      count(*) filter (where e.type = 'trial_started') as trials,
      coalesce(sum(case e.type when 'refunded' then -e.amount_cents when 'trial_started' then 0 else e.amount_cents end), 0) as net_cents
    from public.billing_events e, r
    where e.created_at >= r.a and e.created_at < r.z
      and e.type in ('trial_started', 'subscribed', 'renewed', 'credit_purchased', 'refunded')
    group by e.user_id
  ), acc as (
    select
      coalesce(
        case when upper(btrim(i.signup_country)) ~ '^[A-Z]{2}$' then upper(btrim(i.signup_country)) end,
        case when upper(btrim(st.country)) ~ '^[A-Z]{2}$' then upper(btrim(st.country)) end,
        '') as country,
      coalesce(i.source, '') as source, coalesce(i.medium, '') as medium, coalesce(i.campaign, '') as campaign,
      coalesce(i.referrer_host, '') as referrer, coalesce(i.landing_path, '') as landing,
      (i.first_visit_at is not null) as recorded,
      -- Invited team members have no subscription row of their own, so they are not a sign-up.
      (u.created_at >= r.a and u.created_at < r.z and s.user_id is not null) as is_new,
      coalesce(f.at >= r.a and f.at < r.z, false) as paid_new,
      coalesce(ev.trials, 0) as trials, coalesce(ev.net_cents, 0) as net_cents
    from auth.users u
    cross join r
    left join public.subscriptions s on s.user_id = u.id
    left join public.account_insights i on i.account_id = u.id
    left join public.account_settings st on st.account_id = u.id
    left join first_paid f on f.user_id = u.id
    left join ev on ev.user_id = u.id
    where (u.created_at >= r.a and u.created_at < r.z and s.user_id is not null) or ev.user_id is not null
  )
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb)
  from (
    select acc.country, acc.source, acc.medium, acc.campaign, acc.referrer, acc.landing, acc.recorded,
      count(*) filter (where acc.is_new) as signups, sum(acc.trials) as trials,
      count(*) filter (where acc.paid_new) as new_paying, sum(acc.net_cents) as net_cents
    from acc
    group by 1, 2, 3, 4, 5, 6, 7
  ) x
$$;
revoke all on function public.admin_marketing_accounts(date, date, text) from public, anon, authenticated;

-- ---------- Cohorts: do the customers we win stay? ----------
-- Accounts are grouped by the month they joined, and for each month since we count how many of them had a paid plan
-- running at some point in it. Month 0 is the month they joined.
--   p_basis 'signup': a cohort is everyone who signed up that month (so the grid shows who became and stayed a
--                     paying customer).
--   p_basis 'paid':   a cohort is everyone whose first plan payment was that month (so month 0 is everybody).
-- A paid plan runs from a plan payment until the plan is canceled or expires; a free trial is not paid.
-- The last `p_months` months are returned, ending with the month `p_end` is in (this month when left out), in the
-- staff member's own calendar. Accounts are also grouped by how they first found us, so the server can show one
-- channel at a time. `p_countries` narrows it down the same way as in admin_marketing_accounts.
create function public.admin_marketing_cohorts(
  p_basis text default 'signup', p_months integer default 12, p_tz text default 'UTC',
  p_countries text[] default null, p_end date default null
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
    where p_basis is distinct from 'paid' or f.at is not null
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
revoke all on function public.admin_marketing_cohorts(text, integer, text, text[], date) from public, anon, authenticated;
