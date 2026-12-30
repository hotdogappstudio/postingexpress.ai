-- System health: a log of scans that failed, or finished with a part of the report missing, and why.
--
-- Until now a failed scan only kept the friendly sentence the customer sees ("We couldn't finish scanning ..."), so
-- nobody could tell afterwards whether it was Google's speed test, an AI model, the keyword data or our own server.
-- The scan now writes one row here per problem (see server/services/health.service.ts), with the real error, the step
-- it was on and the model involved. The admin page /admin/health reads it through the functions below.
--
-- An "issue" is every unsolved row with the same cause and model, counted as one. It is open (and counted in the
-- admin menu) when one of its rows alerts at once, or when it happened in several scans within a day. Marking it as
-- solved stamps its rows; if it happens again, new rows open it again by themselves.
--
-- Server-only: Row Level Security is on with no policies, and the functions can only be called by the server.

create table public.health_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  -- What it is about. Only scans for now.
  area         text not null default 'scan',
  -- failed: the customer saw "scan failed". degraded: the scan finished with a part missing.
  severity     text not null check (severity in ('failed', 'degraded')),
  -- See HEALTH_CAUSES in shared/utils/health.ts.
  cause        text not null check (char_length(cause) between 1 and 40),
  -- now: an issue the first time. repeat: an issue once it keeps happening. none: kept in the log only.
  alert        text not null default 'repeat' check (alert in ('now', 'repeat', 'none')),
  provider     text not null default '',
  model        text not null default '',
  -- The AI assistant, when the problem is about one assistant's answers.
  engine       text not null default '',
  -- Where the scan was when it happened.
  stage        text,
  progress     integer,
  -- The real error, not the sentence the customer sees.
  error        text,
  scan_id      uuid references public.scans on delete set null,
  account_id   uuid references auth.users on delete set null,
  domain       text,
  level        text,
  paid_with    text,
  trigger      text,
  resolved_at  timestamptz,
  resolved_by  text,
  resolve_note text
);

-- One row per scan, cause and assistant: a scan that is found stuck twice is still one problem.
create unique index health_events_scan_cause_idx on public.health_events (scan_id, cause, engine);
create index health_events_created_idx on public.health_events (created_at desc);
create index health_events_open_idx on public.health_events (cause, model, created_at) where resolved_at is null and alert <> 'none';

alter table public.health_events enable row level security;

-- ---------- Open issues ----------

create function public.admin_health_issues(p_repeat integer default 3, p_hours integer default 24)
returns table (
  cause text, model text, provider text, severity text, events integer, scans integer, accounts integer,
  first_at timestamptz, last_at timestamptz, last_error text, last_stage text, last_scan_id uuid, last_domain text, engines text[]
)
language sql stable security definer set search_path = '' as $$
  with unsolved as (
    select e.*,
      -- How many unsolved rows of the same issue lie in the hours up to and including this one.
      count(*) over (
        partition by e.cause, e.model order by e.created_at
        range between make_interval(hours => p_hours) preceding and current row
      ) as nearby
    from public.health_events e
    where e.resolved_at is null and e.alert <> 'none'
  )
  select
    u.cause, u.model,
    (array_agg(u.provider order by u.created_at desc))[1],
    (array_agg(u.severity order by u.created_at desc))[1],
    count(*)::integer,
    count(distinct u.scan_id)::integer,
    count(distinct u.account_id)::integer,
    min(u.created_at), max(u.created_at),
    (array_agg(u.error order by u.created_at desc) filter (where u.error is not null))[1],
    (array_agg(u.stage order by u.created_at desc) filter (where u.stage is not null))[1],
    (array_agg(u.scan_id order by u.created_at desc) filter (where u.scan_id is not null))[1],
    (array_agg(u.domain order by u.created_at desc) filter (where u.domain is not null))[1],
    coalesce(array_agg(distinct u.engine) filter (where u.engine <> ''), '{}')
  from unsolved u
  group by u.cause, u.model
  having bool_or(u.alert = 'now') or max(u.nearby) >= p_repeat
  order by max(u.created_at) desc
$$;

-- The number next to "System health" in the admin menu.
create function public.admin_health_open_count(p_repeat integer default 3, p_hours integer default 24)
returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.admin_health_issues(p_repeat, p_hours)
$$;

-- ---------- The log ----------

create function public.admin_health_events(
  p_limit integer default 50, p_offset integer default 0, p_severity text default null, p_cause text default null, p_days integer default 30
)
returns table (
  id bigint, created_at timestamptz, severity text, cause text, alert text, provider text, model text, engine text,
  stage text, progress integer, error text, scan_id uuid, account_id uuid, email text, domain text, level text,
  paid_with text, trigger text, resolved_at timestamptz, resolved_by text, resolve_note text, total bigint
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.created_at, e.severity, e.cause, e.alert, e.provider, e.model, e.engine, e.stage, e.progress, e.error,
    e.scan_id, e.account_id, u.email::text, e.domain, e.level, e.paid_with, e.trigger, e.resolved_at, e.resolved_by, e.resolve_note,
    count(*) over ()
  from public.health_events e
  left join auth.users u on u.id = e.account_id
  where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
    and (p_severity is null or e.severity = p_severity)
    and (p_cause is null or e.cause = p_cause)
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;

-- ---------- How scans went in the last p_hours hours ----------

create function public.admin_health_scans(p_hours integer)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select sc.id, sc.level, sc.status,
      extract(epoch from (sc.finished_at - sc.started_at)) as seconds
    from public.scans sc
    where sc.created_at >= now() - make_interval(hours => p_hours)
  ), ev as (
    select e.scan_id, e.cause, e.severity
    from public.health_events e
    where e.created_at >= now() - make_interval(hours => p_hours)
  )
  select jsonb_build_object(
    'total', (select count(*) from s),
    'done', (select count(*) from s where s.status = 'done'),
    'failed', (select count(*) from s where s.status = 'failed'),
    'running', (select count(*) from s where s.status in ('queued', 'running')),
    'site_unreachable', (select count(*) from s where s.status = 'failed'
      and exists (select 1 from public.health_events e where e.scan_id = s.id and e.cause = 'site_unreachable')),
    'incomplete', (select count(*) from s where s.status = 'done'
      and exists (select 1 from public.health_events e where e.scan_id = s.id and e.severity = 'degraded')),
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object('level', l.level, 'total', l.total, 'done', l.done, 'failed', l.failed, 'avg_seconds', l.avg_seconds, 'max_seconds', l.max_seconds) order by l.level)
      from (
        select s.level, count(*) as total, count(*) filter (where s.status = 'done') as done, count(*) filter (where s.status = 'failed') as failed,
          round(avg(s.seconds) filter (where s.status = 'done')) as avg_seconds, round(max(s.seconds) filter (where s.status = 'done')) as max_seconds
        from s group by s.level
      ) l), '[]'::jsonb),
    'causes', coalesce((
      select jsonb_agg(jsonb_build_object('cause', c.cause, 'events', c.events) order by c.events desc, c.cause)
      from (select ev.cause, count(*) as events from ev group by ev.cause) c), '[]'::jsonb)
  )
$$;

-- ---------- How each model and data source answered in the last p_hours hours ----------

create function public.admin_health_calls(p_hours integer)
returns table (
  provider text, model text, step text, calls integer, failed integer, avg_ms integer, p95_ms integer, last_error text, last_failed_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select u.provider, u.model, u.step,
    count(*)::integer,
    (count(*) filter (where not u.ok))::integer,
    (round(avg(u.ms) filter (where u.ok)))::integer,
    (round((percentile_cont(0.95) within group (order by u.ms) filter (where u.ok))::numeric))::integer,
    (array_agg(u.error order by u.created_at desc) filter (where not u.ok and u.error is not null))[1],
    max(u.created_at) filter (where not u.ok)
  from public.ai_usage u
  where u.created_at >= now() - make_interval(hours => p_hours)
  group by u.provider, u.model, u.step
  order by (count(*) filter (where not u.ok)) desc, count(*) desc, u.provider, u.model, u.step
$$;

-- ---------- Everything about one scan ----------

create function public.admin_health_scan(p_scan uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'domain', s.domain, 'level', s.level, 'status', s.status, 'progress', s.progress, 'stage', s.stage,
    'error', s.error, 'cost_usd', s.cost_usd, 'paid_with', s.paid_with,
    'created_at', s.created_at, 'started_at', s.started_at, 'finished_at', s.finished_at,
    'account_id', s.user_id, 'email', u.email,
    'ai_limits', s.report -> 'aiLimits',
    'notices', coalesce(s.report -> 'notices', '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'created_at', e.created_at, 'severity', e.severity, 'cause', e.cause, 'alert', e.alert, 'provider', e.provider,
        'model', e.model, 'engine', e.engine, 'stage', e.stage, 'progress', e.progress, 'error', e.error,
        'resolved_at', e.resolved_at, 'resolved_by', e.resolved_by, 'resolve_note', e.resolve_note) order by e.created_at, e.id)
      from public.health_events e where e.scan_id = s.id), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'step', x.step, 'engine', x.engine, 'provider', x.provider, 'model', x.model, 'calls', x.calls, 'failed', x.failed,
        'avg_ms', x.avg_ms, 'max_ms', x.max_ms, 'cost_usd', x.cost_usd, 'first_at', x.first_at, 'last_at', x.last_at) order by x.first_at, x.step, x.engine)
      from (
        select a.step, a.engine, a.provider, a.model, count(*) as calls, count(*) filter (where not a.ok) as failed,
          round(avg(a.ms)) as avg_ms, max(a.ms) as max_ms, sum(a.cost_usd) as cost_usd, min(a.created_at) as first_at, max(a.created_at) as last_at
        from public.ai_usage a
        where a.ref_id = s.id and a.ref_kind = 'scan'
        group by a.step, a.engine, a.provider, a.model
      ) x), '[]'::jsonb),
    'failed_calls', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at', y.created_at, 'step', y.step, 'engine', y.engine, 'model', y.model, 'error', y.error, 'ms', y.ms, 'cost_usd', y.cost_usd) order by y.created_at)
      from (
        select a.created_at, a.step, a.engine, a.model, a.error, a.ms, a.cost_usd
        from public.ai_usage a
        where a.ref_id = s.id and a.ref_kind = 'scan' and not a.ok
        order by a.created_at limit 50
      ) y), '[]'::jsonb)
  )
  from public.scans s
  left join auth.users u on u.id = s.user_id
  where s.id = p_scan
$$;

revoke all on function public.admin_health_issues(integer, integer) from public, anon, authenticated;
revoke all on function public.admin_health_open_count(integer, integer) from public, anon, authenticated;
revoke all on function public.admin_health_events(integer, integer, text, text, integer) from public, anon, authenticated;
revoke all on function public.admin_health_scans(integer) from public, anon, authenticated;
revoke all on function public.admin_health_calls(integer) from public, anon, authenticated;
revoke all on function public.admin_health_scan(uuid) from public, anon, authenticated;
