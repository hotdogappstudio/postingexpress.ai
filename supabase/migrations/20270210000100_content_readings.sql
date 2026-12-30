-- The content reading: what AI Content knows about a website that SEO & GEO Scan does not work on.
--
-- The article writer, the topic ideas, the keyword picker and Brand DNA work from the report of a full scan. An
-- account that holds AI Content without SEO & GEO Scan has no full scan, so each of its websites gets a cheaper
-- reading of its own: the pages, the measured keywords, and one AI request that writes only what those four read.
-- The rules are in shared/utils/contentReading.ts, the code in server/services/content/reading.ts.
--
-- One row per website: the newest reading. It is its own table and not a row in `scans`, so scan reports, the
-- waiting line for full scans and the scan allowances are not touched by it.
-- Server-only: Row Level Security on with no policies, so only the server (service key) reads or writes.
--
-- Only adds a table. Nothing that exists is changed.

-- What a row keeps:
--   status            running   a run is going on (since started_at)
--                     done      the last run ended well
--                     failed    the last run did not; `error` says why in plain words
--                     The readers do not look at it: they work from a row as soon as it has an AI part (ai_at).
--   mode              what the last run was: first, weekly or monthly (see ReadingMode)
--   run_id            the last run's own id. Each paid call of the run is in ai_usage with it (ref_kind 'reading'),
--                     and a run only starts by changing it, so two servers never read the same website at once.
--   attempts          how many runs failed in a row. Back to 0 when one ends well, or when the person asks again.
--   error             our own sentence for the customer, in English; the page puts it in the reader's language
--   error_detail      what really went wrong, for staff
--   size              the size of AI Content the reading was made at (its keyword limits, see KEYWORD_LIMITS)
--   host, brand       the website's address as it answers, and the name it goes by (report.host, report.brand)
--   market            { country, language, confirmed }: where its customers are (report.facts.market)
--   pages             [{ url, title, description, headings: [{ level, text }], text }], the home page first: what the
--                     writer links to, and what Brand DNA is read from
--   keywords          the measured keywords, as a scan report keeps them (report.keywords):
--                     { available, reason?, ranked: [{ keyword, volume, difficulty, intent, rank, url }], ideas: [...], rankedLimit }
--   analysis          the AI part, in the shape of a scan report's written analysis, with only what is read of it:
--                     { seo: { keywords: [{ keyword, volume, intent, language, landingPage, action }],
--                              contentIntent: [{ intent, whatUsersWant, contentToCreate }],
--                              contentGuidelines: { tone, structure: [], mustInclude: [] } },
--                       geo: { faqs: [{ question }], localKeywords: [{ keyword }] } }
--   cost_usd          what the last run cost, failed and repeated calls included
--   month             the calendar month (UTC, '2027-02') that month_cost_usd counts
--   month_cost_usd    what this website's runs cost in that month, all together (see READING_MONTH_CEILING)
--   pages_read_at     when the pages were last read
--   keywords_at       when the keyword numbers were last refreshed
--   ai_at             when the AI part was last written
create table public.content_readings (
  site_id        uuid primary key references public.sites on delete cascade,
  user_id        uuid not null references auth.users on delete cascade,
  status         text not null default 'running' check (status in ('running', 'done', 'failed')),
  mode           text not null default 'first' check (mode in ('first', 'weekly', 'monthly')),
  run_id         uuid not null,
  attempts       integer not null default 0 check (attempts >= 0),
  error          text,
  error_detail   text,
  size           public.plan_tier,
  host           text,
  brand          text,
  market         jsonb,
  pages          jsonb not null default '[]',
  keywords       jsonb,
  analysis       jsonb,
  cost_usd       numeric(12, 6) not null default 0,
  month          text,
  month_cost_usd numeric(12, 6) not null default 0,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  pages_read_at  timestamptz,
  keywords_at    timestamptz,
  ai_at          timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index content_readings_user_idx on public.content_readings (user_id);
alter table public.content_readings enable row level security;
