-- Autopilot (per website), the article calendar, and the blog connections articles are published to.

-- ---------- Autopilot, per website ----------
alter table public.sites
  add column autopilot            boolean not null default true,
  -- true: a written article goes live on its date by itself. false: it waits as a draft until someone presses Publish.
  add column auto_publish         boolean not null default false,
  -- The weekly check-up: when it last started a quick refresh, which scan that was, and which scan the summary email covered.
  add column autopilot_checked_at timestamptz,
  add column autopilot_scan_id    uuid references public.scans on delete set null,
  add column autopilot_emailed_scan_id uuid;

-- ---------- Articles ----------
create table public.articles (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users on delete cascade,
  site_id            uuid not null references public.sites on delete cascade,
  planned_for        date not null,
  topic              text not null check (char_length(topic) between 1 and 300),
  keyword            text,
  language           text not null default 'English',
  tone               text not null default 'Friendly',
  source             text not null default 'autopilot' check (source in ('autopilot', 'manual')),
  status             text not null default 'planned' check (status in ('planned', 'writing', 'draft', 'publishing', 'published', 'failed')),
  title              text,
  meta_description   text,
  slug               text,
  html               text,
  image_path         text,
  image_alt          text,
  error              text,
  cost_usd           numeric(10, 4) not null default 0,
  published_url      text,
  published_at       timestamptz,
  writing_started_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index articles_site_idx    on public.articles (site_id, planned_for);
create index articles_account_idx on public.articles (user_id, planned_for);
create index articles_status_idx  on public.articles (status, planned_for);

-- Owners and team members can read; nobody but the server (service role) can write.
alter table public.articles enable row level security;
create policy "read own articles"     on public.articles for select using ((select auth.uid()) = user_id);
create policy "members read articles" on public.articles for select using (public.is_account_member(user_id));

-- ---------- Blog connections ----------
-- One per website. `secret` is stored encrypted (see server/utils/secret.ts). RLS is on with no policies,
-- so the browser can never read this table; only the server, with the service key, does.
create table public.site_connections (
  site_id      uuid primary key references public.sites on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  platform     text not null check (platform in ('wordpress', 'shopify', 'wix', 'shopline')),
  -- For WordPress: the REST API root, e.g. https://shop.com/wp-json or https://shop.com/?rest_route=
  api_root     text not null,
  username     text,
  secret       text not null,
  account_name text,
  created_at   timestamptz not null default now()
);
alter table public.site_connections enable row level security;

-- ---------- Article images ----------
-- Public, because each image ends up on the customer's public blog anyway. Paths contain random ids.
insert into storage.buckets (id, name, public) values ('article-images', 'article-images', true) on conflict (id) do nothing;
