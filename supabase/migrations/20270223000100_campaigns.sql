-- Campaigns (docs/ROADMAP.md, stage 1, steps 3, 5 and 9): one thing a brand wants to post about, its picture, the
-- ideas the AI had for it, and one draft for each market and network.
--
-- A post here belongs to a brand and a campaign. (`social_posts`, copied from SEOExpress, belongs to a website and an
-- article, and is not used.) Every row names its brand AND that brand's workspace, and a post, its campaign, its
-- market and its picture must all be of the same brand.

-- The pictures are private: the server hands out addresses that stop working after an hour.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-pictures', 'brand-pictures', false, 8388608, array['image/jpeg']) on conflict (id) do nothing;

create table public.brand_pictures (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  -- <account id>/<brand id>/<file>.jpg in the bucket 'brand-pictures'
  path         text not null unique,
  width        integer not null check (width between 1 and 10000),
  height       integer not null check (height between 1 and 10000),
  source       text not null check (source in ('upload', 'ai')),
  created_at   timestamptz not null default now(),
  unique (id, brand_id),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index brand_pictures_brand_idx on public.brand_pictures (brand_id, workspace_id, created_at desc);

create table public.campaigns (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  title        text not null check (char_length(btrim(title)) between 1 and 120),
  -- What the owner wants to say, in their words. True for this campaign, like the brand's own facts.
  brief        text not null check (char_length(btrim(brief)) between 1 and 1500),
  link         text check (char_length(link) <= 500 and link ~ '^https?://'),
  picture_id   uuid,
  -- What the AI saw in the picture. Not a fact: it is never used as one.
  picture_shows text not null default '' check (char_length(picture_shows) <= 600),
  ideas        jsonb not null default '[]' check (jsonb_typeof(ideas) = 'array'),
  -- The idea that was chosen, by its place in `ideas`. Null: none, the posts are written from the brief alone.
  idea         integer check (idea >= 0 and idea < jsonb_array_length(ideas)),
  created_by   uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, brand_id),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade,
  foreign key (picture_id, brand_id) references public.brand_pictures (id, brand_id) on delete set null (picture_id)
);
create index campaigns_workspace_idx on public.campaigns (workspace_id, created_at desc);

create table public.brand_posts (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  campaign_id  uuid not null,
  -- The market it was written for. The post stays, with its country and language, when the market is removed.
  market_id    uuid,
  country      text not null check (country in ('HK', 'TW', 'CN', 'JP', 'KR', 'SG', 'MY', 'TH', 'VN', 'ID', 'PH')),
  language     text not null check (language in ('en', 'zh-TW', 'zh-CN', 'ja', 'ko', 'th', 'ms', 'vi', 'id', 'tl')),
  network      text not null check (network in ('instagram', 'facebook', 'threads', 'x')),
  text         text not null check (char_length(btrim(text)) between 1 and 5000),
  -- What the AI itself was not sure about in this text, for the owner to check. Emptied once a person saves the text.
  doubt        text not null default '' check (char_length(doubt) <= 400),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (campaign_id, country, language, network),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade,
  foreign key (campaign_id, brand_id) references public.campaigns (id, brand_id) on delete cascade,
  foreign key (market_id, brand_id) references public.brand_markets (id, brand_id) on delete set null (market_id)
);
create index brand_posts_campaign_idx on public.brand_posts (campaign_id);

-- Members of the account read. Every change goes through the server, after a permission check.
alter table public.brand_pictures enable row level security;
alter table public.campaigns enable row level security;
alter table public.brand_posts enable row level security;
create policy "members read brand pictures" on public.brand_pictures for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
create policy "members read campaigns" on public.campaigns for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
create policy "members read brand posts" on public.brand_posts for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.brand_pictures, public.campaigns, public.brand_posts to authenticated;

-- ---------- The end of each AI job: its result and its own end are saved together ----------
-- Each returns false (or null) when the job was closed in the meantime: then nothing is saved.
create function public.close_brand_ai_job(p_job uuid, p_kind text, p_units integer, p_result jsonb)
returns setof public.brand_ai_jobs
language sql set search_path = '' as $$
  update public.brand_ai_jobs j set status = 'done', finished_at = now(), units = coalesce(p_units, j.units), result = j.result || coalesce(p_result, '{}')
   where j.id = p_job and j.kind = p_kind and j.status = 'running' returning *;
$$;

create function public.finish_campaign_ideas(p_job uuid, p_campaign uuid, p_ideas jsonb, p_shows text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'ideas', null, null);
  if j.id is null then return false; end if;
  update public.campaigns c set ideas = p_ideas, idea = null, picture_shows = p_shows, updated_at = now() where c.id = p_campaign and c.brand_id = j.brand_id;
  return found;
end $$;

-- A draft that is already there is never written over: a person may have changed it. Only the posts that were really
-- written count for the month.
create function public.finish_campaign_posts(p_job uuid, p_campaign uuid, p_posts jsonb, p_missed jsonb)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'posts', greatest(1, jsonb_array_length(p_posts)), jsonb_build_object('missed', p_missed));
  if j.id is null then return false; end if;
  insert into public.brand_posts (brand_id, workspace_id, campaign_id, market_id, country, language, network, text, doubt)
  select j.brand_id, j.workspace_id, p_campaign, m.id, p.country, p.language, p.network, p.text, coalesce(p.doubt, '')
    from jsonb_to_recordset(p_posts) as p(country text, language text, network text, text text, doubt text)
    left join public.brand_markets m on m.brand_id = j.brand_id and m.country = p.country and m.language = p.language
  on conflict (campaign_id, country, language, network) do nothing;
  return true;
end $$;

-- One draft written again. `p_was`: the text it was asked for. When someone changed it meanwhile, theirs stays.
create function public.finish_post_rewrite(p_job uuid, p_post uuid, p_was text, p_text text, p_doubt text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'posts', null, null);
  if j.id is null then return false; end if;
  update public.brand_posts p set text = p_text, doubt = p_doubt, updated_at = now() where p.id = p_post and p.brand_id = j.brand_id and p.text = p_was;
  return found;
end $$;

create function public.finish_brand_picture(p_job uuid, p_path text, p_width integer, p_height integer)
returns uuid
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
  v_id uuid;
begin
  select * into j from public.close_brand_ai_job(p_job, 'picture', null, null);
  if j.id is null then return null; end if;
  insert into public.brand_pictures (brand_id, workspace_id, path, width, height, source) values (j.brand_id, j.workspace_id, p_path, p_width, p_height, 'ai') returning id into v_id;
  update public.brand_ai_jobs x set result = x.result || jsonb_build_object('picture', v_id) where x.id = p_job;
  return v_id;
end $$;

revoke all on function public.close_brand_ai_job(uuid, text, integer, jsonb) from public, anon, authenticated;
revoke all on function public.finish_campaign_ideas(uuid, uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.finish_campaign_posts(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.finish_post_rewrite(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.finish_brand_picture(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.close_brand_ai_job(uuid, text, integer, jsonb) to service_role;
grant execute on function public.finish_campaign_ideas(uuid, uuid, jsonb, text) to service_role;
grant execute on function public.finish_campaign_posts(uuid, uuid, jsonb, jsonb) to service_role;
grant execute on function public.finish_post_rewrite(uuid, uuid, text, text, text) to service_role;
grant execute on function public.finish_brand_picture(uuid, text, integer, integer) to service_role;
