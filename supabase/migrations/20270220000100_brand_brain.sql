-- The Brand Brain, filled in by hand (docs/ROADMAP.md, stage 1, step 1): what a brand is, what it sells, how it speaks
-- and what it never says. Everything that writes a post later reads it from here.
--
-- Every row names its brand AND that brand's workspace, and the pair must exist in `brands`: a row can never hang on a
-- brand of another account. All of it goes when the brand is deleted, and stays when the brand is archived.
--
-- `brand_rules` holds only what the owner wrote down. What the AI learns from their edits will get a table of its own,
-- so a guess is never mistaken for a rule. A rule always wins.

-- ---------- Basics and voice: one row per brand, made the first time something is saved ----------
create table public.brand_profiles (
  brand_id     uuid primary key,
  workspace_id uuid not null,
  audience     text not null default '' check (char_length(audience) <= 600),
  difference   text not null default '' check (char_length(difference) <= 600),
  how_to_buy   text not null default '' check (char_length(how_to_buy) <= 300),
  tones        text[] not null default '{}' check (cardinality(tones) <= 3),
  emoji        text not null default 'few' check (emoji in ('none', 'few', 'many')),
  voice_notes  text not null default '' check (char_length(voice_notes) <= 600),
  samples      text[] not null default '{}' check (cardinality(samples) <= 10),
  updated_at   timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);

-- ---------- Products and facts ----------
--   source_url         where it can be read. Null: the owner told us
--   source_checked_on  the day that address was given
create table public.brand_facts (
  id                uuid primary key default gen_random_uuid(),
  brand_id          uuid not null,
  workspace_id      uuid not null,
  kind              text not null check (kind in ('product', 'fact')),
  title             text not null check (char_length(btrim(title)) between 1 and 120),
  details           text not null default '' check (char_length(details) <= 1000),
  source_url        text check (char_length(source_url) <= 500 and source_url ~ '^https?://'),
  source_checked_on date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((source_url is null) = (source_checked_on is null)),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index brand_facts_brand_idx on public.brand_facts (brand_id, workspace_id, created_at);

-- ---------- Rules ----------
--   never_word   a word or phrase that is never used
--   never_claim  something that is never promised or said
--   keep         a name or term that is always written exactly like this, in every language
--   always       something every post does
create table public.brand_rules (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null,
  workspace_id uuid not null,
  kind         text not null check (kind in ('never_word', 'never_claim', 'keep', 'always')),
  text         text not null check (char_length(btrim(text)) between 1 and 200),
  created_at   timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);
create index brand_rules_brand_idx on public.brand_rules (brand_id, workspace_id, created_at);
-- The same words cannot be in two rules: "always write Lumi" and "never write Lumi" would contradict each other.
create unique index brand_rules_text_idx on public.brand_rules (brand_id, lower(btrim(text)));

-- ---------- Who may read ----------
-- Members of the account read. Every change goes through the server, after a permission check.
alter table public.brand_profiles enable row level security;
alter table public.brand_facts enable row level security;
alter table public.brand_rules enable row level security;
create policy "members read brand profiles" on public.brand_profiles for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
create policy "members read brand facts" on public.brand_facts for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
create policy "members read brand rules" on public.brand_rules for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.brand_profiles, public.brand_facts, public.brand_rules to authenticated;

-- ---------- Adding, within the limit ----------
-- The brand is locked while its rows are counted, so two requests at the same moment cannot both take the last place.
-- 'no_brand' (not this workspace's, or archived) and 'brain_limit' are turned into words by the server
-- (server/services/brandBrain.service.ts).
create function public.add_brand_fact(p_workspace uuid, p_brand uuid, p_kind text, p_title text, p_details text, p_source_url text, p_limit integer)
returns setof public.brand_facts
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.brands b where b.id = p_brand and b.workspace_id = p_workspace and b.archived_at is null for update;
  if not found then raise exception 'no_brand'; end if;
  if (select count(*) from public.brand_facts f where f.brand_id = p_brand) >= p_limit then raise exception 'brain_limit'; end if;
  return query
    insert into public.brand_facts (brand_id, workspace_id, kind, title, details, source_url, source_checked_on)
    values (p_brand, p_workspace, p_kind, p_title, p_details, p_source_url, case when p_source_url is null then null else current_date end)
    returning *;
end $$;

create function public.add_brand_rule(p_workspace uuid, p_brand uuid, p_kind text, p_text text, p_limit integer)
returns setof public.brand_rules
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.brands b where b.id = p_brand and b.workspace_id = p_workspace and b.archived_at is null for update;
  if not found then raise exception 'no_brand'; end if;
  if (select count(*) from public.brand_rules r where r.brand_id = p_brand) >= p_limit then raise exception 'brain_limit'; end if;
  return query
    insert into public.brand_rules (brand_id, workspace_id, kind, text) values (p_brand, p_workspace, p_kind, p_text) returning *;
end $$;

revoke all on function public.add_brand_fact(uuid, uuid, text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.add_brand_rule(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.add_brand_fact(uuid, uuid, text, text, text, text, integer) to service_role;
grant execute on function public.add_brand_rule(uuid, uuid, text, text, integer) to service_role;
