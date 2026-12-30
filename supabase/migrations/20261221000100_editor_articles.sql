-- Editor articles: SEOExpress.ai's own guides on the Learn hub (/learn), managed by staff in the admin area.
-- (Not to be confused with `articles`, which are the AI articles written for paying customers' websites.)
--
-- Two kinds live here side by side:
--   origin 'file'  - a guide that lives in the site's code (content/learn/<slug>.md). The row is a record of it, so
--                    staff see the full history and the AI knows what has already been covered. The file is what the
--                    website shows.
--   origin 'admin' - a guide made in the admin area. The row is the guide: once its status is 'published' the
--                    website shows it at /learn/<slug>.
create table public.editor_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  origin text not null default 'admin' check (origin in ('file', 'admin')),
  -- idea: a topic waiting to be written. writing: the AI is on it. draft: written, waiting for a person to check it.
  status text not null default 'idea' check (status in ('idea', 'writing', 'draft', 'published', 'failed')),
  title text not null check (length(title) between 3 and 200),
  description text not null default '',
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  topic text not null default 'basics' check (topic in ('basics', 'geo', 'technical', 'content', 'local', 'ecommerce', 'asia', 'measurement')),
  -- The search phrase the guide is written for, and anything staff want the writer to know.
  keyword text,
  brief text,
  read_minutes integer not null default 0,
  takeaways jsonb not null default '[]'::jsonb,
  faq jsonb not null default '[]'::jsonb,
  cta jsonb,
  -- Slugs of related guides, and this guide's section headings (used to keep new guides from repeating old ones).
  related text[] not null default '{}',
  outline text[] not null default '{}',
  -- The guide itself, in the same Markdown the files in content/learn use. Empty for origin 'file'.
  body text,
  error text,
  cost_usd numeric(10, 4) not null default 0,
  published_on date,
  updated_on date,
  writing_started_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index editor_articles_status_idx on public.editor_articles (status, updated_at desc);

-- Server-only, like the other admin tables: row level security on and no policies. The website reads published
-- guides through the server.
alter table public.editor_articles enable row level security;
