-- AI PR: third-party pages that AI assistants cite, the gaps where the customer's brand is missing,
-- drafts the customer can copy, and weekly checks for a live mention or backlink.
-- Everything is server-only: Row Level Security on with no policies, so only the server (service key) reads or writes.

-- ---------- Pages AI cited for this website ----------
-- One row per website and URL. A later scan updates the counts and the last-seen time.
--   source_type         directory | listicle | community | editorial
--   engines_citing      assistant ids, e.g. {chatgpt,gemini}
--   competitors_found   names the same answers mentioned
--   brand_present       the page itself already names the brand or links the website
--   domain_rank         DataForSEO rank when we have it; empty otherwise
create table if not exists public.ai_citation_sources (
  id                 uuid primary key default gen_random_uuid(),
  site_id            uuid not null references public.sites on delete cascade,
  url                text not null,
  domain             text not null,
  source_type        text not null check (source_type in ('directory', 'listicle', 'community', 'editorial')),
  language           text not null default 'English',
  ai_citation_count  integer not null default 0 check (ai_citation_count >= 0),
  engines_citing     text[] not null default '{}',
  competitors_found  text[] not null default '{}',
  brand_present      boolean not null default false,
  domain_rank        integer,
  last_seen_at       timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  unique (site_id, url)
);
create index if not exists ai_citation_sources_site_idx on public.ai_citation_sources (site_id, last_seen_at desc);
alter table public.ai_citation_sources enable row level security;

-- ---------- Gaps the customer can act on ----------
-- Promoted from a citation source whose page does not yet mention the brand.
--   action_type     directory_kit | pitch_email | community_reply | mini_study
--   contact_*       filled when the customer asks us to prepare outreach, from the public page
--   status          open | drafted | sent | listed | dismissed
create table if not exists public.pr_opportunities (
  id              uuid primary key default gen_random_uuid(),
  site_id         uuid not null references public.sites on delete cascade,
  source_id       uuid not null references public.ai_citation_sources on delete cascade,
  priority_score  integer not null default 0 check (priority_score >= 0 and priority_score <= 100),
  action_type     text not null check (action_type in ('directory_kit', 'pitch_email', 'community_reply', 'mini_study')),
  contact_name    text,
  contact_email   text,
  submission_url  text,
  status          text not null default 'open' check (status in ('open', 'drafted', 'sent', 'listed', 'dismissed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (source_id)
);
create index if not exists pr_opportunities_site_priority_idx on public.pr_opportunities (site_id, priority_score desc);
create index if not exists pr_opportunities_site_status_idx on public.pr_opportunities (site_id, status);
alter table public.pr_opportunities enable row level security;

-- ---------- Drafts written from Brand DNA ----------
-- Nothing is sent from our domain: send_method is mailto_copy or manual_post, and the customer copies it.
create table if not exists public.pr_outreach_drafts (
  id                uuid primary key default gen_random_uuid(),
  opportunity_id    uuid not null references public.pr_opportunities on delete cascade,
  language          text not null default 'English',
  subject           text not null default '',
  body              text not null default '',
  send_method       text not null default 'mailto_copy' check (send_method in ('mailto_copy', 'manual_post')),
  approved_by_user  boolean not null default false,
  sent_at           timestamptz,
  follow_up_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists pr_outreach_drafts_opportunity_idx on public.pr_outreach_drafts (opportunity_id, created_at desc);
alter table public.pr_outreach_drafts enable row level security;

-- ---------- Weekly checks of pages marked as sent ----------
create table if not exists public.mention_checks (
  id               uuid primary key default gen_random_uuid(),
  opportunity_id   uuid not null references public.pr_opportunities on delete cascade,
  checked_at       timestamptz not null default now(),
  http_status      integer,
  brand_mentioned  boolean not null default false,
  has_backlink     boolean not null default false,
  link_rel         text,
  ai_score_before  integer,
  ai_score_after   integer
);
create index if not exists mention_checks_opportunity_idx on public.mention_checks (opportunity_id, checked_at desc);
alter table public.mention_checks enable row level security;
