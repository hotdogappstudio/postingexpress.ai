-- Monthly allowances for the dashboard buttons that spend AI money: "Suggest topics", "Plan my month", "Add to
-- calendar" (keyword picker), "Read my website again", "Draft a reply with AI", and an article being written.
-- One number per account, button and calendar month (UTC), so the same button on another page, another website or
-- pressed by a team member draws from the same allowance. The numbers themselves live in ACTION_LIMITS
-- (shared/utils/plans.ts); the counting is done here, atomically, by the server only.
-- Everything is server-only: Row Level Security on with no policies, functions callable with the service key only.

-- ---------- How often each button was used ----------
-- `period` is a month ('2026-12') on a paid plan, or 'trial' for the whole free trial.
create table public.action_uses (
  account_id uuid not null references auth.users on delete cascade,
  action     text not null,
  period     text not null,
  used       integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (account_id, action, period)
);
alter table public.action_uses enable row level security;

-- Takes one use. True while the count is below `p_limit`; false (and nothing counted) once it is used up.
-- One statement, so two quick presses cannot both take the last one.
create function public.take_action(p_user uuid, p_action text, p_period text, p_limit integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_used integer;
begin
  if p_limit is null or p_limit <= 0 then return false; end if;
  insert into public.action_uses as a (account_id, action, period, used) values (p_user, p_action, p_period, 1)
  on conflict (account_id, action, period) do update set used = a.used + 1, updated_at = now() where a.used < p_limit
  returning a.used into v_used;
  return v_used is not null;
end $$;

-- Gives one use back when nothing was spent (the AI could not answer). Never below zero.
create function public.release_action(p_user uuid, p_action text, p_period text)
returns void
language sql security definer set search_path = '' as $$
  update public.action_uses set used = greatest(0, used - 1), updated_at = now()
  where account_id = p_user and action = p_action and period = p_period;
$$;

revoke all on function public.take_action(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.release_action(uuid, text, text) from public, anon, authenticated;

-- ---------- Articles are counted in the month they are written ----------
-- The month whose 'article_write' allowance this article's writing holds. Empty: not written from the plan yet (or
-- paid for with an extra credit or the trial, which have their own counts). It is set when the writing starts and
-- cleared when the writing fails, so a failed writing costs the customer nothing and a retry is not counted twice.
alter table public.articles add column write_period text;

-- Plan articles written so far hold the month they were written in...
update public.articles
set write_period = to_char(coalesce(writing_started_at, updated_at) at time zone 'UTC', 'YYYY-MM')
where paid_with = 'plan' and (writes > 0 or status in ('writing', 'draft', 'publishing', 'published'));

-- ...and each month starts from what was already written in it.
insert into public.action_uses (account_id, action, period, used)
select a.user_id, 'article_write', a.write_period, count(*)::integer
from public.articles a
where a.write_period is not null
group by a.user_id, a.write_period;

-- An article is now written once. One whose second writing failed still has its first text, and would otherwise be
-- stuck as "failed" with no way to write or publish it: it goes back to being a draft, with the text it had.
update public.articles
set status = 'draft', error = 'Writing this article again did not work, so the text from before was kept.'
where status = 'failed' and html is not null and writes > 0;

-- ---------- What one content job costs on the models in use now ----------
-- For "if every allowance were used" on the admin Costs page. An article's calls are added up per article; a picture,
-- a set of topic ideas, a website reading and a review reply are one call each. `p_models` names the model each
-- feature runs on now, e.g. {"article": "anthropic/claude-fable-5.2"}: a job counts only when it used that model, so
-- jobs from before a model change do not make today's cost look lower (or higher) than it is.
create function public.admin_content_unit_costs(p_since timestamptz, p_models jsonb default '{}')
returns table (feature text, jobs bigint, avg_cost numeric, max_cost numeric)
language sql stable security definer set search_path = '' as $$
  with calls as (
    select u.feature, u.model, u.cost_usd,
      case when u.feature = 'article' and u.ref_id is not null then u.ref_id::text else u.id::text end as job
    from public.ai_usage u
    where u.created_at >= p_since and u.paid_with <> 'internal'
      and u.feature in ('article', 'picture', 'topics', 'profile', 'review_reply')
  ), jobs as (
    select c.feature, c.job, sum(c.cost_usd) as cost
    from calls c
    group by c.feature, c.job
    having sum(c.cost_usd) > 0 and (not (p_models ? c.feature) or bool_or(c.model = p_models ->> c.feature))
  )
  select j.feature, count(*), avg(j.cost), max(j.cost) from jobs j group by j.feature
$$;
revoke all on function public.admin_content_unit_costs(timestamptz, jsonb) from public, anon, authenticated;
