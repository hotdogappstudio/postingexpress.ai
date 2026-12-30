-- OpenRouter's own figures for this project: what it charged per finished UTC day, per AI model and per company that
-- ran the model. Read once a day with the project's management key and kept for good (OpenRouter keeps only 30 days),
-- so our own records can be checked against the provider day by day and model by model.
-- Server-only, like the rest of cost control: Row Level Security on with no policies.
create table public.openrouter_activity (
  day             date not null,
  model           text not null,
  model_permaslug text not null default '',
  endpoint_id     text not null default '',
  -- The company that ran the model for OpenRouter (anthropic, google-vertex...).
  provider_name   text not null default '',
  requests        integer not null default 0,
  tokens_in       bigint not null default 0,
  tokens_out      bigint not null default 0,
  tokens_thinking bigint not null default 0,
  cost_usd        numeric(14, 6) not null default 0,
  read_at         timestamptz not null default now(),
  primary key (day, model_permaslug, endpoint_id)
);
alter table public.openrouter_activity enable row level security;

-- OpenRouter's figures next to our own records for the same UTC days (both ends included): one entry per day and
-- model that has a number on either side. `first_recorded` is the day our own records begin, `read_at` when
-- OpenRouter's figures were last fetched. A day OpenRouter has no figure for has `billed` null.
create function public.admin_openrouter_days(p_from date, p_to date)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with ours as materialized (
    select (x.created_at at time zone 'UTC')::date as day, x.model, sum(x.cost_usd) as cost, sum(x.calls) as calls
    from public.admin_usage_rows(p_from::timestamp at time zone 'UTC', (p_to + 1)::timestamp at time zone 'UTC') x
    where x.provider = 'openrouter'
    group by 1, 2
  ), theirs as materialized (
    select a.day, a.model, sum(a.cost_usd) as cost, sum(a.requests) as requests,
      sum(a.tokens_in) as tokens_in, sum(a.tokens_out) as tokens_out, sum(a.tokens_thinking) as tokens_thinking
    from public.openrouter_activity a
    where a.day between p_from and p_to
    group by 1, 2
  )
  select jsonb_build_object(
    'first_recorded', least(
      (select (min(u.created_at) at time zone 'UTC')::date from public.ai_usage u where u.provider = 'openrouter'),
      (select min(d.day) from public.ai_usage_daily d where d.provider = 'openrouter')),
    'read_at', (select max(a.read_at) from public.openrouter_activity a),
    'cells', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', coalesce(o.day, t.day), 'model', coalesce(o.model, t.model),
        'billed', t.cost, 'requests', coalesce(t.requests, 0),
        'tokens_in', coalesce(t.tokens_in, 0), 'tokens_out', coalesce(t.tokens_out, 0), 'tokens_thinking', coalesce(t.tokens_thinking, 0),
        'recorded', coalesce(o.cost, 0), 'calls', coalesce(o.calls, 0)
      ) order by coalesce(o.day, t.day) desc, coalesce(o.model, t.model))
      from ours o full join theirs t on t.day = o.day and t.model = o.model
    ), '[]'::jsonb)
  )
$$;
revoke all on function public.admin_openrouter_days(date, date) from public, anon, authenticated;
