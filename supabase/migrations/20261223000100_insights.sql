-- Facts the future Analysis tab needs, saved from now on because they cannot be worked out afterwards:
-- where an account signed up from and how it found us, when it was last active, what kind of business each website
-- is, and why a plan was canceled. Everything here is server-only: Row Level Security is on and there are no policies,
-- so only the server (service role) can read or write it.

-- ---------- One row per account (the owner, not invited team members) ----------
create table public.account_insights (
  account_id     uuid primary key references auth.users on delete cascade,
  -- Where the owner was the first time we saw them logged in (two-letter country code from the hosting platform).
  -- An estimate only: a VPN shows the wrong place. The country the customer chooses themselves always comes first.
  signup_country text,
  -- How they found us, from their very first visit: the campaign tags on the link, the site they came from and the
  -- first page they opened. Only saved for accounts created after this was built.
  source         text,
  medium         text,
  campaign       text,
  referrer_host  text,
  landing_path   text,
  first_visit_at timestamptz,
  -- The last day (UTC) somebody of this account opened a page while logged in.
  last_active_on date,
  created_at     timestamptz not null default now()
);
alter table public.account_insights enable row level security;

-- Called at most once a day per browser. Fills in what is still missing and moves the "last active" day forward;
-- it never overwrites the sign-up country or the source once they are there.
create function public.touch_account_insight(
  p_account uuid, p_country text default null, p_source text default null, p_medium text default null,
  p_campaign text default null, p_referrer text default null, p_landing text default null, p_first_visit timestamptz default null
)
returns void
language sql security definer set search_path = '' as $$
  insert into public.account_insights as i
    (account_id, signup_country, source, medium, campaign, referrer_host, landing_path, first_visit_at, last_active_on)
  values
    (p_account, p_country, p_source, p_medium, p_campaign, p_referrer, p_landing, p_first_visit, (now() at time zone 'UTC')::date)
  on conflict (account_id) do update set
    signup_country = coalesce(i.signup_country, excluded.signup_country),
    source         = case when i.first_visit_at is null then excluded.source else i.source end,
    medium         = case when i.first_visit_at is null then excluded.medium else i.medium end,
    campaign       = case when i.first_visit_at is null then excluded.campaign else i.campaign end,
    referrer_host  = case when i.first_visit_at is null then excluded.referrer_host else i.referrer_host end,
    landing_path   = case when i.first_visit_at is null then excluded.landing_path else i.landing_path end,
    first_visit_at = coalesce(i.first_visit_at, excluded.first_visit_at),
    last_active_on = greatest(i.last_active_on, excluded.last_active_on)
$$;
revoke all on function public.touch_account_insight(uuid, text, text, text, text, text, text, timestamptz) from public, anon, authenticated;

-- ---------- One row per website: what kind of business it is ----------
-- Both values come from fixed lists in shared/utils/siteCategories.ts, picked by a small AI call after a scan.
create table public.site_insights (
  site_id       uuid primary key references public.sites on delete cascade,
  account_id    uuid not null references auth.users on delete cascade,
  category      text not null,
  selling_model text not null,
  scan_id       uuid,
  classified_at timestamptz not null default now()
);
create index site_insights_account_idx on public.site_insights (account_id);
alter table public.site_insights enable row level security;

-- ---------- Why a plan was canceled ----------
-- Asked on "Cancel plan". Answering is optional, so there is a row only when the customer said something.
create table public.cancel_feedback (
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references auth.users on delete cascade,
  plan          text,
  billing_cycle text,
  -- 'trialing' or 'active' when they canceled.
  status        text,
  reason        text not null,
  comment       text not null default '',
  created_at    timestamptz not null default now()
);
create index cancel_feedback_account_idx on public.cancel_feedback (account_id, created_at desc);
alter table public.cancel_feedback enable row level security;

-- ---------- Customers by country (admin Overview) ----------
-- One country per account: the one the customer chose (their Settings country, filled from the first scan question),
-- otherwise where they signed up from (an estimate), otherwise '' for "not known yet". `confirmed` tells the two apart.
-- "Paying" is a plan that is active now; "new" is accounts created in the period.
create function public.admin_country_counts(p_from date, p_to date, p_tz text default 'UTC')
returns table (country text, confirmed boolean, accounts integer, paying integer, new_accounts integer)
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), acc as (
    select u.created_at, s.status::text as status,
      case when upper(btrim(st.country)) ~ '^[A-Z]{2}$' then upper(btrim(st.country)) end as chosen,
      case when upper(btrim(i.signup_country)) ~ '^[A-Z]{2}$' then upper(btrim(i.signup_country)) end as seen
    from auth.users u
    join public.subscriptions s on s.user_id = u.id
    left join public.account_settings st on st.account_id = u.id
    left join public.account_insights i on i.account_id = u.id
  )
  select coalesce(acc.chosen, acc.seen, ''), acc.chosen is not null,
    count(*)::integer,
    (count(*) filter (where acc.status = 'active'))::integer,
    (count(*) filter (where acc.created_at >= r.a and acc.created_at < r.z))::integer
  from acc, r
  group by 1, 2
$$;
revoke all on function public.admin_country_counts(date, date, text) from public, anon, authenticated;

-- Scanned websites that have no category yet, oldest first: what the one-off fill-in works through.
create function public.admin_sites_without_category(p_limit integer default 25)
returns table (site_id uuid, account_id uuid, domain text, scan_id uuid, total bigint)
language sql stable security definer set search_path = '' as $$
  select si.id, si.user_id, si.domain,
    (select sc.id from public.scans sc where sc.site_id = si.id and sc.status = 'done' order by sc.created_at desc limit 1),
    count(*) over ()
  from public.sites si
  where not exists (select 1 from public.site_insights x where x.site_id = si.id)
    and exists (select 1 from public.scans sc where sc.site_id = si.id and sc.status = 'done')
  order by si.created_at
  limit least(greatest(p_limit, 1), 100)
$$;
revoke all on function public.admin_sites_without_category(integer) from public, anon, authenticated;
