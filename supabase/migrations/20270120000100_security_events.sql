-- Security log: failed and blocked logins, forged calls, hack probes, dangerous uploads, and other alerts.
--
-- One row per kind + subject (email or network) + hour. A robot trying 500 passwords makes one row with count 500,
-- not 500 rows. The admin page /admin/security reads them; the red bubble counts unreviewed alert and warning rows.
-- Marking as reviewed stamps the rows; if the same thing happens again, a new hour's row brings the bubble back.
--
-- Server-only: Row Level Security is on with no policies, and the functions can only be called by the server.

create table public.security_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  -- See SECURITY_KINDS in shared/utils/security.ts.
  kind         text not null check (char_length(kind) between 1 and 40),
  -- alert: raises the bubble and can email. warning: raises the bubble. info: log only.
  severity     text not null check (severity in ('alert', 'warning', 'info')),
  -- Email or network the event is about. Empty when there is none.
  subject      text not null default '',
  ip           text not null default '',
  email        text,
  path         text,
  user_agent   text,
  detail       jsonb not null default '{}'::jsonb,
  count        integer not null default 1 check (count >= 1),
  first_at     timestamptz not null default now(),
  last_at      timestamptz not null default now(),
  -- Truncated to the hour: the grouping key with kind and subject.
  bucket       timestamptz not null,
  reviewed_at  timestamptz,
  reviewed_by  text,
  review_note  text
);

create unique index security_events_kind_subject_bucket_idx
  on public.security_events (kind, subject, bucket);
create index security_events_open_idx
  on public.security_events (last_at desc)
  where reviewed_at is null and severity in ('alert', 'warning');
create index security_events_created_idx
  on public.security_events (created_at desc);
create index security_events_kind_idx
  on public.security_events (kind, last_at desc);

alter table public.security_events enable row level security;

-- ---------- Write one hit (insert or bump count) ----------

-- Returns whether the row is new this hour, the new count, and the severity kept on the row (the higher of the
-- stored one and the one just sent: alert > warning > info).
create function public.record_security_event(
  p_kind text,
  p_severity text,
  p_subject text default '',
  p_ip text default '',
  p_email text default null,
  p_path text default null,
  p_user_agent text default null,
  p_detail jsonb default '{}'::jsonb
)
returns table (is_new boolean, event_count integer, event_severity text, event_id bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_bucket timestamptz := date_trunc('hour', now());
  v_subject text := coalesce(nullif(trim(p_subject), ''), '');
  v_id bigint;
  v_count integer;
  v_severity text;
  v_new boolean;
begin
  if p_severity not in ('alert', 'warning', 'info') then
    raise exception 'bad severity';
  end if;
  if p_kind is null or char_length(p_kind) < 1 or char_length(p_kind) > 40 then
    raise exception 'bad kind';
  end if;

  insert into public.security_events as e (
    kind, severity, subject, ip, email, path, user_agent, detail, count, first_at, last_at, bucket
  ) values (
    p_kind, p_severity, v_subject, coalesce(p_ip, ''), nullif(trim(coalesce(p_email, '')), ''),
    nullif(left(coalesce(p_path, ''), 500), ''), nullif(left(coalesce(p_user_agent, ''), 500), ''),
    coalesce(p_detail, '{}'::jsonb), 1, now(), now(), v_bucket
  )
  on conflict (kind, subject, bucket) do update set
    count = e.count + 1,
    last_at = now(),
    ip = excluded.ip,
    email = coalesce(excluded.email, e.email),
    path = coalesce(excluded.path, e.path),
    user_agent = coalesce(excluded.user_agent, e.user_agent),
    detail = excluded.detail,
    -- Keep the worse severity. A reviewed row that gets a new hit stays reviewed; the next hour opens a new row.
    severity = case
      when excluded.severity = 'alert' or e.severity = 'alert' then 'alert'
      when excluded.severity = 'warning' or e.severity = 'warning' then 'warning'
      else 'info'
    end
  returning e.id, e.count, e.severity, (e.count = 1) into v_id, v_count, v_severity, v_new;

  return query select v_new, v_count, v_severity, v_id;
end;
$$;

-- ---------- Open count (the red bubble) ----------

create function public.admin_security_count()
returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.security_events e
  where e.reviewed_at is null and e.severity in ('alert', 'warning')
$$;

-- ---------- The log ----------

create function public.admin_security_events(
  p_limit integer default 50,
  p_offset integer default 0,
  p_severity text default null,
  p_kind text default null,
  p_days integer default 30,
  p_status text default null
)
returns table (
  id bigint, created_at timestamptz, kind text, severity text, subject text, ip text, email text,
  path text, user_agent text, detail jsonb, count integer, first_at timestamptz, last_at timestamptz,
  bucket timestamptz, reviewed_at timestamptz, reviewed_by text, review_note text, total bigint
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.created_at, e.kind, e.severity, e.subject, e.ip, e.email, e.path, e.user_agent, e.detail,
    e.count, e.first_at, e.last_at, e.bucket, e.reviewed_at, e.reviewed_by, e.review_note,
    count(*) over ()
  from public.security_events e
  where e.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
    and (p_severity is null or e.severity = p_severity)
    and (p_kind is null or e.kind = p_kind)
    and (
      p_status is null
      or (p_status = 'open' and e.reviewed_at is null and e.severity in ('alert', 'warning'))
      or (p_status = 'reviewed' and e.reviewed_at is not null)
      or (p_status = 'info' and e.severity = 'info')
    )
  order by e.last_at desc, e.id desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
$$;

-- ---------- Summary cards ----------

create function public.admin_security_summary(p_hours integer default 24)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with recent as (
    select * from public.security_events e
    where e.last_at >= now() - make_interval(hours => least(greatest(p_hours, 1), 168))
  )
  select jsonb_build_object(
    'open', (select count(*)::integer from public.security_events e
      where e.reviewed_at is null and e.severity in ('alert', 'warning')),
    'alerts', (select count(*)::integer from public.security_events e
      where e.reviewed_at is null and e.severity = 'alert'),
    'events24h', (select coalesce(sum(r.count), 0)::integer from recent r),
    'rows24h', (select count(*)::integer from recent),
    'topNetworks', coalesce((
      select jsonb_agg(jsonb_build_object('subject', t.subject, 'hits', t.hits) order by t.hits desc)
      from (
        select nullif(r.subject, '') as subject, sum(r.count)::integer as hits
        from recent r
        where r.subject ~ '^[0-9a-fA-F.:]+(/[0-9]+)?$' or r.subject ~ '^[0-9.]+$'
        group by r.subject
        having nullif(r.subject, '') is not null
        order by sum(r.count) desc
        limit 5
      ) t
    ), '[]'::jsonb),
    'topEmails', coalesce((
      select jsonb_agg(jsonb_build_object('subject', t.subject, 'hits', t.hits) order by t.hits desc)
      from (
        select r.subject, sum(r.count)::integer as hits
        from recent r
        where r.subject like '%@%'
        group by r.subject
        order by sum(r.count) desc
        limit 5
      ) t
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.record_security_event(text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.admin_security_count() from public, anon, authenticated;
revoke all on function public.admin_security_events(integer, integer, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.admin_security_summary(integer) from public, anon, authenticated;
