-- What the AI does for a brand (docs/ROADMAP.md, stage 1, step 4), and what it found on the brand's website.
--
-- `brand_ai_jobs` is both the job (running, done, failed) and the ledger of the monthly limit: a job takes its units
-- when it starts, and one that failed counts for nothing. The money each call really cost is in `ai_usage`.
--
-- `brand_suggestions` holds what the AI read on the website, until the owner says yes or no. Nothing in it is used to
-- write a post. A product or fact always carries the page it was read on and the words that say it.

create table public.brand_ai_jobs (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  kind         text not null check (kind in ('website', 'ideas', 'posts', 'picture')),
  status       text not null default 'running' check (status in ('running', 'done', 'failed')),
  units        integer not null default 1 check (units between 1 and 100),
  -- What the job was about, and what came of it: the pages that were read, for example.
  result       jsonb not null default '{}',
  -- A sentence for the customer. What really happened is in the server's log.
  error        text check (char_length(error) <= 300),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz,
  check ((status = 'running') = (finished_at is null)),
  unique (id, brand_id),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index brand_ai_jobs_month_idx on public.brand_ai_jobs (workspace_id, kind, created_at);
create index brand_ai_jobs_brand_idx on public.brand_ai_jobs (brand_id, kind, created_at desc);

create table public.brand_suggestions (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  kind         text not null check (kind in ('description', 'audience', 'difference', 'how_to_buy', 'voice_notes', 'product', 'fact')),
  -- A product or fact: its name. Any other kind: the text for that box, in `details`.
  title        text not null default '' check (char_length(title) <= 120),
  details      text not null default '' check (char_length(details) <= 1000),
  source_url   text check (char_length(source_url) <= 500 and source_url ~ '^https?://'),
  quote        text not null default '' check (char_length(quote) <= 400),
  read_on      date not null default current_date,
  position     integer not null default 0,
  created_at   timestamptz not null default now(),
  check (kind not in ('product', 'fact') or (char_length(btrim(title)) > 0 and source_url is not null and quote <> '')),
  check (kind in ('product', 'fact') or char_length(btrim(details)) between 1 and 600),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index brand_suggestions_brand_idx on public.brand_suggestions (brand_id, workspace_id, position);

-- Members of the account read. Every change goes through the server, after a permission check.
alter table public.brand_ai_jobs enable row level security;
alter table public.brand_suggestions enable row level security;
create policy "members read brand ai jobs" on public.brand_ai_jobs for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
create policy "members read brand suggestions" on public.brand_suggestions for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.brand_ai_jobs, public.brand_suggestions to authenticated;

-- ---------- Starting a job, within the month's limit ----------
-- The workspace is locked while its jobs are counted, so two presses at the same moment cannot both take the last
-- unit. A job still "running" after 20 minutes was cut off (a server function runs 800 seconds at most): it is
-- closed first, and gives its units back. 'no_brand', 'ai_busy' and 'ai_limit' are turned into words by the server.
create function public.start_brand_ai_job(p_workspace uuid, p_brand uuid, p_kind text, p_units integer, p_limit integer, p_about jsonb)
returns setof public.brand_ai_jobs
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.workspaces w where w.id = p_workspace for update;
  perform 1 from public.brands b where b.id = p_brand and b.workspace_id = p_workspace and b.archived_at is null for share;
  if not found then raise exception 'no_brand'; end if;
  update public.brand_ai_jobs j set status = 'failed', finished_at = now(), error = 'This took too long and was stopped. Please try again.'
   where j.workspace_id = p_workspace and j.status = 'running' and j.created_at < now() - interval '20 minutes';
  if exists (select 1 from public.brand_ai_jobs j where j.brand_id = p_brand and j.kind = p_kind and j.status = 'running') then raise exception 'ai_busy'; end if;
  if (select coalesce(sum(j.units), 0) from public.brand_ai_jobs j
       where j.workspace_id = p_workspace and j.kind = p_kind and j.status <> 'failed'
         and j.created_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC') + p_units > p_limit then raise exception 'ai_limit'; end if;
  return query
    insert into public.brand_ai_jobs (brand_id, workspace_id, kind, units, result) values (p_brand, p_workspace, p_kind, p_units, coalesce(p_about, '{}')) returning *;
end $$;

-- ---------- The end of a website reading ----------
-- What was found takes the place of what an earlier reading left unanswered, in one go with the job's own end. False:
-- the job was closed in the meantime, and nothing is saved.
create function public.finish_brand_reading(p_job uuid, p_found jsonb, p_result jsonb)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  update public.brand_ai_jobs x set status = 'done', finished_at = now(), result = x.result || p_result
   where x.id = p_job and x.kind = 'website' and x.status = 'running' returning * into j;
  if not found then return false; end if;
  delete from public.brand_suggestions s where s.brand_id = j.brand_id;
  insert into public.brand_suggestions (brand_id, workspace_id, kind, title, details, source_url, quote, position)
  select j.brand_id, j.workspace_id, f.kind, coalesce(f.title, ''), coalesce(f.details, ''), f.source_url, coalesce(f.quote, ''), f.position
    from jsonb_to_recordset(p_found) as f(kind text, title text, details text, source_url text, quote text, position integer);
  return true;
end $$;

-- ---------- The owner says yes ----------
-- Moves suggestions into the Brand Brain, all of them or none. A product or fact keeps its page and the day it was
-- read. Returns how many were there to accept.
create function public.accept_brand_suggestions(p_workspace uuid, p_brand uuid, p_ids uuid[], p_limit integer)
returns integer
language plpgsql set search_path = '' as $$
declare
  s public.brand_suggestions;
  n integer := 0;
begin
  perform 1 from public.brands b where b.id = p_brand and b.workspace_id = p_workspace and b.archived_at is null for update;
  if not found then raise exception 'no_brand'; end if;
  for s in select * from public.brand_suggestions x where x.brand_id = p_brand and x.workspace_id = p_workspace and x.id = any (p_ids) order by x.position for update loop
    if s.kind in ('product', 'fact') then
      if (select count(*) from public.brand_facts f where f.brand_id = p_brand) >= p_limit then raise exception 'brain_limit'; end if;
      insert into public.brand_facts (brand_id, workspace_id, kind, title, details, source_url, source_checked_on)
      values (p_brand, p_workspace, s.kind, s.title, s.details, s.source_url, s.read_on);
    elsif s.kind = 'description' then
      update public.brands b set description = s.details, updated_at = now() where b.id = p_brand;
    else
      insert into public.brand_profiles (brand_id, workspace_id) values (p_brand, p_workspace) on conflict (brand_id) do nothing;
      update public.brand_profiles p set
        audience = case when s.kind = 'audience' then s.details else p.audience end,
        difference = case when s.kind = 'difference' then s.details else p.difference end,
        how_to_buy = case when s.kind = 'how_to_buy' then left(s.details, 300) else p.how_to_buy end,
        voice_notes = case when s.kind = 'voice_notes' then s.details else p.voice_notes end,
        updated_at = now()
      where p.brand_id = p_brand;
    end if;
    delete from public.brand_suggestions x where x.id = s.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.start_brand_ai_job(uuid, uuid, text, integer, integer, jsonb) from public, anon, authenticated;
revoke all on function public.finish_brand_reading(uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.accept_brand_suggestions(uuid, uuid, uuid[], integer) from public, anon, authenticated;
grant execute on function public.start_brand_ai_job(uuid, uuid, text, integer, integer, jsonb) to service_role;
grant execute on function public.finish_brand_reading(uuid, jsonb, jsonb) to service_role;
grant execute on function public.accept_brand_suggestions(uuid, uuid, uuid[], integer) to service_role;
