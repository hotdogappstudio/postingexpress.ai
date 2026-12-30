-- The free check (/scan) and its sign-up box: where people stop, and one reminder email for an account that stopped
-- before starting its free trial.
-- Server-only, like the other report tables: Row Level Security is on with no policies, and the functions can only be
-- run with the service key.

-- ---------- Steps of the free check ----------
-- How many times each step was reached, per hour, country and kind of device. The steps are listed in
-- shared/utils/signupSteps.ts (opened the free check, opened the sign-up box, chose email or a social login, reached
-- the plan step, reached the payment step, went on to pay, started). A browser counts each step once per website it
-- checks. Only counts: there is no row per visitor and nothing that identifies anyone.
create table public.signup_steps (
  hour    timestamptz not null,
  country text not null default '',
  test    boolean not null default false,
  device  text not null default '',
  step    text not null check (char_length(step) between 1 and 30),
  times   integer not null default 0,
  primary key (hour, country, test, device, step)
);
alter table public.signup_steps enable row level security;

-- One more time this step was reached, in the hour that is running now.
create function public.count_signup_step(
  p_step text, p_country text default '', p_test boolean default false, p_device text default ''
)
returns void
language sql security definer set search_path = '' as $$
  insert into public.signup_steps (hour, country, test, device, step, times)
  values (
    date_trunc('hour', now(), 'UTC'), coalesce(p_country, ''), coalesce(p_test, false),
    left(coalesce(p_device, ''), 20), left(btrim(p_step), 30), 1
  )
  on conflict (hour, country, test, device, step) do update set times = public.signup_steps.times + 1;
$$;
revoke all on function public.count_signup_step(text, text, boolean, text) from public, anon, authenticated;

-- Report for the admin's Marketing page: how often each step was reached in a period of the staff member's own
-- calendar (`p_tz`), both end days included, per kind of device. `first` is when counting began.
-- `p_countries` narrows it down to those countries ('' is "not known"). Steps reached on a developer's local copy
-- only count when `p_test` is true.
create function public.admin_signup_steps(
  p_from date, p_to date, p_tz text default 'UTC', p_countries text[] default null, p_test boolean default false
)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with r as (
    select (p_from::timestamp at time zone p_tz) as a, ((p_to + 1)::timestamp at time zone p_tz) as z
  ), v as (
    select s.step, s.device, s.times
    from public.signup_steps s, r
    where s.hour >= r.a and s.hour < r.z and (p_test or not s.test)
      and (p_countries is null or s.country = any (p_countries))
  )
  select jsonb_build_object(
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object('step', x.step, 'device', x.device, 'times', x.n))
      from (select v.step, v.device, sum(v.times) as n from v group by 1, 2) x
    ), '[]'::jsonb),
    'first', (select min(s.hour) from public.signup_steps s where p_test or not s.test)
  )
$$;
revoke all on function public.admin_signup_steps(date, date, text, text[], boolean) from public, anon, authenticated;

-- ---------- One reminder for an account that stopped before its free trial ----------
-- `domain` is the website the person checked before signing up (saved when they reach the plan step), so the
-- reminder can lead back to that check. `sent_at` is set when the reminder is handed to the mail service: an account
-- gets it once, ever.
create table public.signup_reminders (
  account_id uuid primary key references auth.users on delete cascade,
  domain     text not null default '' check (char_length(domain) <= 255),
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
alter table public.signup_reminders enable row level security;

-- The accounts that are due their reminder, marked as sent in the same step so two runs never send it twice.
-- Due means: signed up between `p_min_hours` and `p_max_hours` ago, the email address is confirmed, the account is
-- still on 'free' (it never started a trial or a plan) and has no billing history, and no reminder went out before.
-- The upper limit keeps accounts from long before this existed out of it.
-- `p_dry` only lists them and marks nothing.
create function public.claim_signup_reminders(
  p_min_hours integer default 20, p_max_hours integer default 72, p_limit integer default 50, p_dry boolean default false
)
returns table (account_id uuid, email text, domain text)
language sql security definer set search_path = '' as $$
  with due as (
    select u.id, u.email::text as email, coalesce(r.domain, '') as domain
    from auth.users u
    join public.subscriptions s on s.user_id = u.id and s.status = 'free'
    left join public.signup_reminders r on r.account_id = u.id
    where u.created_at <= now() - make_interval(hours => greatest(coalesce(p_min_hours, 20), 1))
      and u.created_at > now() - make_interval(hours => greatest(coalesce(p_max_hours, 72), 2))
      and u.email_confirmed_at is not null
      and coalesce(u.email, '') <> ''
      and r.sent_at is null
      and not exists (select 1 from public.billing_events e where e.user_id = u.id)
    order by u.created_at
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ), marked as (
    insert into public.signup_reminders as t (account_id, domain, sent_at)
    select d.id, d.domain, now() from due d where not coalesce(p_dry, false)
    on conflict (account_id) do update set sent_at = now() where t.sent_at is null
    returning t.account_id
  )
  select d.id, d.email, d.domain
  from due d
  where coalesce(p_dry, false) or exists (select 1 from marked m where m.account_id = d.id)
$$;
revoke all on function public.claim_signup_reminders(integer, integer, integer, boolean) from public, anon, authenticated;
