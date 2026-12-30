-- Content studio upgrade:
-- * articles keep the keywords picked for them, a cached SEO score, the picture alt/filename helpers and an "embed" publish time.
-- * each website gets a public embed token (feed and widget) and a list of keywords the owner dismissed from the picker.
alter table public.articles
  add column keywords           text[] not null default '{}',
  add column seo_score          int,
  add column embed_published_at timestamptz;

-- At most 2 articles a day on one website's calendar; the app enforces it, the index only speeds up the check.
create index articles_site_day_idx on public.articles (site_id, planned_for);

alter table public.sites
  add column embed_token text not null default replace(gen_random_uuid()::text, '-', '');
create unique index sites_embed_token_idx on public.sites (embed_token);

alter table public.site_content_profiles
  add column dismissed_keywords text[] not null default '{}';
