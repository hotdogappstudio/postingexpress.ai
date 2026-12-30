-- The staff admin area (/admin): who may enter it, a record of what they did there, account suspension,
-- staff credit adjustments, and the reports behind its dashboards.
-- Everything here is server-only. The tables have Row Level Security on with no policies, and the functions can
-- only be run with the service key, so a customer's browser can never read another customer's data through them.

-- ---------- Staff ----------
-- One row per SEOExpress.ai employee. This is separate from `account_members`, which is a customer's own team.
create table public.staff_members (
  user_id    uuid primary key references auth.users on delete cascade,
  email      text not null,
  role       text not null check (role in ('super_admin', 'sales', 'marketing', 'accountant', 'support')),
  status     text not null default 'active' check (status in ('active', 'disabled')),
  added_by   uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.staff_members enable row level security;

-- What staff did, to whom. The target has no foreign key, so the record outlives a deleted account.
create table public.admin_audit_log (
  id             bigint generated always as identity primary key,
  actor_id       uuid,
  actor_email    text,
  actor_role     text,
  action         text not null,
  target_user_id uuid,
  detail         jsonb not null default '{}',
  created_at     timestamptz not null default now()
);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_target_idx  on public.admin_audit_log (target_user_id, created_at desc);
alter table public.admin_audit_log enable row level security;

-- ---------- Suspended accounts ----------
-- A row here locks the whole account (the owner and their team) out of the app. It is its own table, not a column on
-- `profiles`, because people may update their own profile row and must never be able to lift their own suspension.
create table public.account_suspensions (
  account_id   uuid primary key references auth.users on delete cascade,
  reason       text not null default '',
  suspended_by uuid references auth.users on delete set null,
  created_at   timestamptz not null default now()
);
alter table public.account_suspensions enable row level security;

-- ---------- Credits given or taken back by staff ----------
alter table public.credit_ledger drop constraint credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('purchase', 'spend', 'refund', 'reversal', 'adjustment'));

-- Adds (positive) or takes back (negative) credits without a payment. Returns the new balance, or -1 (and changes
-- nothing) when adding would go over `p_max`. Taking back never goes below zero: it takes what is there.
create function public.admin_adjust_credits(p_user uuid, p_kind text, p_delta integer, p_max integer, p_ref text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_balance integer;
  v_change integer;
begin
  if p_delta = 0 then raise exception 'delta must not be zero'; end if;
  insert into public.credit_balances (user_id, kind) values (p_user, p_kind) on conflict do nothing;
  select balance into v_balance from public.credit_balances where user_id = p_user and kind = p_kind for update;
  if p_delta > 0 and v_balance + p_delta > p_max then return -1; end if;
  v_change := greatest(p_delta, -v_balance);
  if v_change = 0 then return v_balance; end if;
  update public.credit_balances set balance = balance + v_change, updated_at = now() where user_id = p_user and kind = p_kind;
  insert into public.credit_ledger (user_id, kind, delta, reason, ref) values (p_user, p_kind, v_change, 'adjustment', p_ref);
  return v_balance + v_change;
end $$;
revoke all on function public.admin_adjust_credits(uuid, text, integer, integer, text) from public, anon, authenticated;

-- ---------- Reports ----------
-- Dates are the staff member's own calendar days (`p_tz` is their time zone, e.g. 'Asia/Hong_Kong'), both ends included.
-- Money is in cents. Revenue is what was paid: plan payments ('subscribed', 'renewed') and credit packs
-- ('credit_purchased'). Refunds are stored as positive amounts and are subtracted by whoever reads the numbers.
create index billing_events_created_idx on public.billing_events (created_at);
create index articles_writing_idx on public.articles (writing_started_at) where writing_started_at is not null;

-- Revenue per day, week (starting Monday) or month. Every bucket in the range is returned, empty ones as zeros.
create function public.admin_revenue_series(p_from date, p_to date, p_bucket text, p_tz text default 'UTC')
returns table (
  bucket date, subscription_cents bigint, new_cents bigint, renewal_cents bigint, credits_cents bigint,
  refunds_cents bigint, payments integer, refunds integer, failed integer
)
language sql stable security definer set search_path = '' as $$
  with buckets as (
    select g::date as bucket
    from generate_series(date_trunc(p_bucket, p_from::timestamp), date_trunc(p_bucket, p_to::timestamp), ('1 ' || p_bucket)::interval) g
  ), events as (
    select date_trunc(p_bucket, e.created_at at time zone p_tz)::date as bucket, e.type, e.amount_cents
    from public.billing_events e
    where e.created_at >= (p_from::timestamp at time zone p_tz)
      and e.created_at < ((p_to + 1)::timestamp at time zone p_tz)
      and e.type in ('subscribed', 'renewed', 'credit_purchased', 'refunded', 'payment_failed')
  )
  select b.bucket,
    coalesce(sum(e.amount_cents) filter (where e.type in ('subscribed', 'renewed')), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'subscribed'), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'renewed'), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'credit_purchased'), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'refunded'), 0)::bigint,
    (count(*) filter (where e.type in ('subscribed', 'renewed', 'credit_purchased') and e.amount_cents > 0))::integer,
    (count(*) filter (where e.type = 'refunded'))::integer,
    (count(*) filter (where e.type = 'payment_failed'))::integer
  from buckets b left join events e on e.bucket = b.bucket
  group by b.bucket
  order by b.bucket
$$;
revoke all on function public.admin_revenue_series(date, date, text, text) from public, anon, authenticated;

-- The headline numbers for a period, as one JSON object.
create function public.admin_kpis(p_from date, p_to date, p_tz text default 'UTC')
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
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
    'scan_cost_usd', (select coalesce(sum(s.cost_usd), 0) from public.scans s, r where s.created_at >= r.a and s.created_at < r.z)
  )
  from ev
$$;
revoke all on function public.admin_kpis(date, date, text) from public, anon, authenticated;

-- How many accounts are on each plan right now. Prices live in the app (shared/utils/plans.ts), so the app turns
-- these counts into MRR.
create function public.admin_subscription_counts()
returns table (plan text, billing_cycle text, status text, provider text, canceling boolean, n integer)
language sql stable security definer set search_path = '' as $$
  select s.plan::text, s.billing_cycle, s.status::text, s.provider, s.cancel_at_period_end, count(*)::integer
  from public.subscriptions s
  group by 1, 2, 3, 4, 5
$$;
revoke all on function public.admin_subscription_counts() from public, anon, authenticated;

-- Revenue in a period, split by plan. Refunds carry no plan, so they come back on their own row (plan is null).
create function public.admin_revenue_by_plan(p_from date, p_to date, p_tz text default 'UTC')
returns table (plan text, subscription_cents bigint, credits_cents bigint, refunds_cents bigint, payments integer)
language sql stable security definer set search_path = '' as $$
  select e.plan::text,
    coalesce(sum(e.amount_cents) filter (where e.type in ('subscribed', 'renewed')), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'credit_purchased'), 0)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.type = 'refunded'), 0)::bigint,
    (count(*) filter (where e.type <> 'refunded' and e.amount_cents > 0))::integer
  from public.billing_events e
  where e.created_at >= (p_from::timestamp at time zone p_tz)
    and e.created_at < ((p_to + 1)::timestamp at time zone p_tz)
    and e.type in ('subscribed', 'renewed', 'credit_purchased', 'refunded')
  group by e.plan
  order by 2 desc
$$;
revoke all on function public.admin_revenue_by_plan(date, date, text) from public, anon, authenticated;

-- The accounts that paid the most in a period, after refunds.
create function public.admin_top_customers(p_from date, p_to date, p_tz text default 'UTC', p_limit integer default 10)
returns table (user_id uuid, email text, full_name text, plan text, status text, net_cents bigint, payments integer)
language sql stable security definer set search_path = '' as $$
  with t as (
    select e.user_id,
      sum(case when e.type = 'refunded' then -e.amount_cents else e.amount_cents end)::bigint as net_cents,
      (count(*) filter (where e.type <> 'refunded' and e.amount_cents > 0))::integer as payments
    from public.billing_events e
    where e.created_at >= (p_from::timestamp at time zone p_tz)
      and e.created_at < ((p_to + 1)::timestamp at time zone p_tz)
      and e.type in ('subscribed', 'renewed', 'credit_purchased', 'refunded')
    group by e.user_id
  )
  select t.user_id, u.email::text, p.full_name, s.plan::text, s.status::text, t.net_cents, t.payments
  from t
  join auth.users u on u.id = t.user_id
  left join public.profiles p on p.id = t.user_id
  left join public.subscriptions s on s.user_id = t.user_id
  where t.net_cents > 0
  order by t.net_cents desc
  limit least(greatest(p_limit, 1), 100)
$$;
revoke all on function public.admin_top_customers(date, date, text, integer) from public, anon, authenticated;

-- Billing history across every account, newest first. Empty dates mean no limit on that side.
create function public.admin_payments(
  p_from date default null, p_to date default null, p_tz text default 'UTC', p_types text[] default null,
  p_user uuid default null, p_limit integer default 50, p_offset integer default 0
)
returns table (
  id bigint, created_at timestamptz, user_id uuid, email text, full_name text, type text, plan text,
  amount_cents integer, detail text, card_last4 text, invoice_number text, stripe_invoice_id text, total bigint
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.created_at, e.user_id, u.email::text, p.full_name, e.type, e.plan::text,
    e.amount_cents, e.detail, e.card_last4, e.invoice_number, e.stripe_invoice_id, count(*) over ()
  from public.billing_events e
  join auth.users u on u.id = e.user_id
  left join public.profiles p on p.id = e.user_id
  where (p_from is null or e.created_at >= (p_from::timestamp at time zone p_tz))
    and (p_to is null or e.created_at < ((p_to + 1)::timestamp at time zone p_tz))
    and (p_types is null or e.type = any (p_types))
    and (p_user is null or e.user_id = p_user)
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_payments(date, date, text, text[], uuid, integer, integer) from public, anon, authenticated;

-- Every account (the owners, not their invited team members), with its plan and what it has paid.
-- `p_status` also takes 'suspended' and 'canceling'. `p_scope = 'subscriptions'` leaves out accounts that never had a plan.
create function public.admin_customers(
  p_search text default null, p_plan text default null, p_status text default null, p_cycle text default null,
  p_scope text default 'all', p_sort text default 'newest', p_limit integer default 25, p_offset integer default 0
)
returns table (
  user_id uuid, email text, full_name text, created_at timestamptz, last_sign_in_at timestamptz,
  plan text, status text, billing_cycle text, current_period_end timestamptz, trial_end timestamptz,
  grace_until timestamptz, cancel_at_period_end boolean, provider text, card_brand text, card_last4 text,
  suspended boolean, sites integer, articles integer, paid_cents bigint, refunded_cents bigint,
  last_paid_at timestamptz, total bigint
)
language sql stable security definer set search_path = '' as $$
  with pay as (
    select e.user_id,
      coalesce(sum(e.amount_cents) filter (where e.type in ('subscribed', 'renewed', 'credit_purchased')), 0)::bigint as paid_cents,
      coalesce(sum(e.amount_cents) filter (where e.type = 'refunded'), 0)::bigint as refunded_cents,
      max(e.created_at) filter (where e.type in ('subscribed', 'renewed', 'credit_purchased') and e.amount_cents > 0) as last_paid_at
    from public.billing_events e
    group by e.user_id
  ), base as (
    select u.id as user_id, u.email::text as email, p.full_name, u.created_at, u.last_sign_in_at,
      s.plan::text as plan, s.status::text as status, s.billing_cycle, s.current_period_end, s.trial_end,
      s.grace_until, s.cancel_at_period_end, s.provider, s.card_brand, s.card_last4,
      (x.account_id is not null) as suspended,
      (select count(*) from public.sites si where si.user_id = u.id)::integer as sites,
      (select count(*) from public.articles a where a.user_id = u.id and a.status in ('draft', 'publishing', 'published'))::integer as articles,
      coalesce(pay.paid_cents, 0)::bigint as paid_cents,
      coalesce(pay.refunded_cents, 0)::bigint as refunded_cents,
      pay.last_paid_at
    from auth.users u
    join public.subscriptions s on s.user_id = u.id
    left join public.profiles p on p.id = u.id
    left join public.account_suspensions x on x.account_id = u.id
    left join pay on pay.user_id = u.id
    where (p_search is null
        or u.email ilike '%' || p_search || '%'
        or p.full_name ilike '%' || p_search || '%'
        or exists (select 1 from public.sites si where si.user_id = u.id and si.domain ilike '%' || p_search || '%'))
      and (p_plan is null or s.plan::text = p_plan)
      and (p_cycle is null or s.billing_cycle = p_cycle)
      and (p_scope <> 'subscriptions' or s.status::text <> 'free')
      and (p_status is null or case p_status
        when 'suspended' then x.account_id is not null
        when 'canceling' then s.cancel_at_period_end and s.status::text in ('trialing', 'active')
        else s.status::text = p_status end)
  )
  select base.*, count(*) over ()
  from base
  order by
    case when p_sort = 'spend' then base.paid_cents - base.refunded_cents end desc nulls last,
    case when p_sort = 'renewal' then base.current_period_end end asc nulls last,
    case when p_sort = 'last_seen' then base.last_sign_in_at end desc nulls last,
    base.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_customers(text, text, text, text, text, text, integer, integer) from public, anon, authenticated;

-- ---------- AI articles ----------
-- An article's date is when writing started, or when it was added if it has not been written yet.
create function public.admin_articles(
  p_search text default null, p_status text default null, p_source text default null,
  p_from date default null, p_to date default null, p_tz text default 'UTC',
  p_user uuid default null, p_limit integer default 25, p_offset integer default 0
)
returns table (
  id uuid, user_id uuid, email text, domain text, topic text, title text, status text, source text, paid_with text,
  language text, cost_usd numeric, seo_score integer, error text, planned_for date, writing_started_at timestamptz,
  published_at timestamptz, published_url text, created_at timestamptz, updated_at timestamptz, total bigint
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.user_id, u.email::text, si.domain, a.topic, a.title, a.status, a.source, a.paid_with,
    a.language, a.cost_usd, a.seo_score, a.error, a.planned_for, a.writing_started_at,
    a.published_at, a.published_url, a.created_at, a.updated_at, count(*) over ()
  from public.articles a
  join auth.users u on u.id = a.user_id
  join public.sites si on si.id = a.site_id
  where (p_status is null or a.status = p_status)
    and (p_source is null or a.source = p_source)
    and (p_user is null or a.user_id = p_user)
    and (p_from is null or coalesce(a.writing_started_at, a.created_at) >= (p_from::timestamp at time zone p_tz))
    and (p_to is null or coalesce(a.writing_started_at, a.created_at) < ((p_to + 1)::timestamp at time zone p_tz))
    and (p_search is null
      or a.topic ilike '%' || p_search || '%'
      or a.title ilike '%' || p_search || '%'
      or si.domain ilike '%' || p_search || '%'
      or u.email ilike '%' || p_search || '%')
  order by coalesce(a.writing_started_at, a.created_at) desc, a.id
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;
revoke all on function public.admin_articles(text, text, text, date, date, text, uuid, integer, integer) from public, anon, authenticated;

-- `pipeline` is every article by status right now. `stuck` are articles that have been "writing" for over 30 minutes.
-- The rest covers articles whose writing started in the period.
create function public.admin_article_stats(p_from date, p_to date, p_tz text default 'UTC')
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), w as (
    select a.status, a.source, a.paid_with, a.cost_usd, a.seo_score
    from public.articles a, r
    where a.writing_started_at >= r.a and a.writing_started_at < r.z
  )
  select jsonb_build_object(
    'pipeline', coalesce((select jsonb_object_agg(s.status, s.n) from (select a.status, count(*) as n from public.articles a group by a.status) s), '{}'::jsonb),
    'stuck', (select count(*) from public.articles a where a.status = 'writing' and a.writing_started_at < now() - interval '30 minutes'),
    'written', (select count(*) from w where w.status in ('draft', 'publishing', 'published')),
    'failed', (select count(*) from w where w.status = 'failed'),
    'published', (select count(*) from public.articles a, r where a.published_at >= r.a and a.published_at < r.z),
    'cost_usd', (select coalesce(sum(w.cost_usd), 0) from w),
    'avg_score', (select round(avg(w.seo_score)) from w where w.seo_score is not null),
    'autopilot', (select count(*) from w where w.source = 'autopilot'),
    'manual', (select count(*) from w where w.source = 'manual'),
    'paid_with', coalesce((select jsonb_object_agg(s.paid_with, s.n) from (select w.paid_with, count(*) as n from w group by w.paid_with) s), '{}'::jsonb)
  )
$$;
revoke all on function public.admin_article_stats(date, date, text) from public, anon, authenticated;

-- Articles per day, week or month, by when writing started.
create function public.admin_article_series(p_from date, p_to date, p_bucket text, p_tz text default 'UTC')
returns table (bucket date, written integer, failed integer, cost_usd numeric)
language sql stable security definer set search_path = '' as $$
  with buckets as (
    select g::date as bucket
    from generate_series(date_trunc(p_bucket, p_from::timestamp), date_trunc(p_bucket, p_to::timestamp), ('1 ' || p_bucket)::interval) g
  ), w as (
    select date_trunc(p_bucket, a.writing_started_at at time zone p_tz)::date as bucket, a.status, a.cost_usd
    from public.articles a
    where a.writing_started_at >= (p_from::timestamp at time zone p_tz)
      and a.writing_started_at < ((p_to + 1)::timestamp at time zone p_tz)
  )
  select b.bucket,
    (count(*) filter (where w.status in ('draft', 'publishing', 'published')))::integer,
    (count(*) filter (where w.status = 'failed'))::integer,
    coalesce(sum(w.cost_usd), 0)
  from buckets b left join w on w.bucket = b.bucket
  group by b.bucket
  order by b.bucket
$$;
revoke all on function public.admin_article_series(date, date, text, text) from public, anon, authenticated;

-- Finds a person by their login email, for adding them as staff.
create function public.admin_find_user(p_email text)
returns table (user_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1
$$;
revoke all on function public.admin_find_user(text) from public, anon, authenticated;
