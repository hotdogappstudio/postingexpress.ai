-- The markets of a brand (docs/ROADMAP.md, stage 1, step 2): where it sells, in which language, and how it speaks
-- there. A market is a country AND a language, so a brand can post in Malay and in English in Malaysia.
--
-- Like the rest of the Brand Brain, a row names its brand and that brand's workspace, and the pair must exist.
-- What a market says never changes what is true: products, facts and rules belong to the brand and count everywhere.

create table public.brand_markets (
  id             uuid primary key default gen_random_uuid(),
  brand_id       uuid not null,
  workspace_id   uuid not null,
  country        text not null check (country in ('HK', 'TW', 'CN', 'JP', 'KR', 'SG', 'MY', 'TH', 'VN', 'ID', 'PH')),
  language       text not null check (language in ('en', 'zh-TW', 'zh-CN', 'ja', 'ko', 'th', 'ms', 'vi', 'id', 'tl')),
  -- Hong Kong in Traditional Chinese only: written the way people there speak, instead of standard written Chinese.
  cantonese      boolean not null default false check (not cantonese or (country = 'HK' and language = 'zh-TW')),
  formality      text not null default 'polite' check (formality in ('casual', 'polite', 'formal')),
  audience       text not null default '' check (char_length(audience) <= 600),
  words          text not null default '' check (char_length(words) <= 600),
  call_to_action text not null default '' check (char_length(call_to_action) <= 200),
  hashtags       text not null default '' check (char_length(hashtags) <= 300),
  avoid          text not null default '' check (char_length(avoid) <= 600),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (brand_id, country, language),
  -- For the drafts and accounts that will name a market together with its brand.
  unique (id, brand_id),
  foreign key (brand_id, workspace_id) references public.brands (id, workspace_id) on delete cascade
);

-- Members of the account read. Every change goes through the server, after a permission check.
alter table public.brand_markets enable row level security;
create policy "members read brand markets" on public.brand_markets for select
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and public.is_account_member(w.account_id)));
grant select on public.brand_markets to authenticated;

-- Adding, within the limit. The brand is locked while its markets are counted (see add_brand_fact).
create function public.add_brand_market(p_workspace uuid, p_brand uuid, p_country text, p_language text, p_limit integer)
returns setof public.brand_markets
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.brands b where b.id = p_brand and b.workspace_id = p_workspace and b.archived_at is null for update;
  if not found then raise exception 'no_brand'; end if;
  if (select count(*) from public.brand_markets m where m.brand_id = p_brand) >= p_limit then raise exception 'brain_limit'; end if;
  return query
    insert into public.brand_markets (brand_id, workspace_id, country, language) values (p_brand, p_workspace, p_country, p_language) returning *;
end $$;
revoke all on function public.add_brand_market(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.add_brand_market(uuid, uuid, text, text, integer) to service_role;
