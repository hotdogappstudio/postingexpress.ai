-- The Social tab: posts written from an article for each social network, and the accounts a website has connected
-- so we can publish for it (Facebook Page, Instagram, Threads, LinkedIn, Google Business Profile, Telegram, X).
-- The networks and their rules are in shared/utils/socialNetworks.ts; the code is in server/services/social/.
-- Everything is server-only: Row Level Security on with no policies, so only the server (service key) reads or writes.

-- ---------- The accounts a website is connected to ----------
-- One row per website and network. What a row keeps:
--   account_id    the network's own ID of the account (Facebook Page ID, Instagram account ID, Threads user ID,
--                 LinkedIn person ID, "accounts/1/locations/2" for Google, the Telegram chat ID, the X user ID)
--   account_name  what the person sees: the Page, profile or channel name
--   secret        sealed (server/utils/secret.ts). Facebook and Instagram: the Page's key. Threads and LinkedIn:
--                 JSON { access, refresh? }. X: JSON { access, refresh }; X's refresh key works once and changes at
--                 every renewal, so this column is rewritten then. Telegram and Google keep nothing here: Telegram
--                 posts with our own bot, Google with the account's Google connection (google_connections).
--   expires_at    when the key stops working, for the networks whose keys run out. The daily job renews them before.
--   settings      the rest: { username } for links to a post, { pending, pages } while a Facebook Page is being chosen
--   lapsed        the network stopped accepting the connection: the Social tab asks the person to connect again,
--                 and nothing more is sent until they do
create table public.social_accounts (
  id           uuid primary key default gen_random_uuid(),
  site_id      uuid not null references public.sites on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  network      text not null check (network in ('facebook', 'instagram', 'threads', 'linkedin', 'google_business', 'telegram', 'x')),
  account_id   text not null,
  account_name text,
  secret       text not null default '',
  expires_at   timestamptz,
  settings     jsonb not null default '{}',
  lapsed       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (site_id, network)
);
create index social_accounts_user_idx on public.social_accounts (user_id);
alter table public.social_accounts enable row level security;

-- ---------- The posts ----------
--   text          the whole post as it is sent or copied: the words, the link (where the network shows one) and the hashtags
--   link          the article's address (or the website's home page while the article is not published)
--   image_path    the article's cover as a JPEG in the article-images bucket (Instagram takes nothing else)
--   status        draft      written, waiting for the person
--                 scheduled  goes out by itself at scheduled_for (server/tasks/social/publish.ts)
--                 publishing being sent right now
--                 posted     it is on the network (post_url says where), or the person marked it as posted by hand
--                 failed     the network refused it; `error` says why in plain words
--   error         our own sentence, in English with {network} in it; the page puts it in the reader's language
--   error_detail  what the network itself answered, as it sent it
--   cost_usd      what the network charged for sending it. Only X charges (see x_posts in shared/utils/plans.ts).
--   x_period      the month whose X allowance this post holds, so it can be given back if X refuses the post
create table public.social_posts (
  id                    uuid primary key default gen_random_uuid(),
  site_id               uuid not null references public.sites on delete cascade,
  user_id               uuid not null references auth.users on delete cascade,
  article_id            uuid references public.articles on delete set null,
  network               text not null check (network in ('facebook', 'instagram', 'threads', 'linkedin', 'google_business', 'telegram', 'x',
                          'tiktok', 'naver_blog', 'naver_cafe', 'naver_band', 'kakao_channel', 'line', 'xiaohongshu', 'whatsapp', 'pinterest')),
  text                  text not null,
  link                  text,
  image_path            text,
  status                text not null default 'draft' check (status in ('draft', 'scheduled', 'publishing', 'posted', 'failed')),
  source                text not null default 'manual' check (source in ('manual', 'autopilot')),
  scheduled_for         timestamptz,
  publishing_started_at timestamptz,
  posted_at             timestamptz,
  post_url              text,
  error                 text,
  error_detail          text,
  cost_usd              numeric(12, 6) not null default 0,
  x_period              text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index social_posts_site_idx on public.social_posts (site_id, created_at desc);
create index social_posts_article_idx on public.social_posts (article_id);
-- The job that sends scheduled posts looks for the ones that are due.
create index social_posts_due_idx on public.social_posts (scheduled_for) where status = 'scheduled';
alter table public.social_posts enable row level security;

-- ---------- Autopilot ----------
-- When on, Autopilot writes and schedules posts for the website's connected networks each time it publishes an article.
alter table public.sites add column social_autopilot boolean not null default false;

-- ---------- What one content job costs, now with social posts ----------
-- The same function as in 20270112000100_action_allowances.sql, with two more features: `social` (one set of posts
-- written from an article) and `x_post` (one post sent to X, which X charges for).
create or replace function public.admin_content_unit_costs(p_since timestamptz, p_models jsonb default '{}')
returns table (feature text, jobs bigint, avg_cost numeric, max_cost numeric)
language sql stable security definer set search_path = '' as $$
  with calls as (
    select u.feature, u.model, u.cost_usd,
      case when u.feature = 'article' and u.ref_id is not null then u.ref_id::text else u.id::text end as job
    from public.ai_usage u
    where u.created_at >= p_since and u.paid_with <> 'internal'
      and u.feature in ('article', 'picture', 'topics', 'profile', 'review_reply', 'social', 'x_post')
  ), jobs as (
    select c.feature, c.job, sum(c.cost_usd) as cost
    from calls c
    group by c.feature, c.job
    having sum(c.cost_usd) > 0 and (not (p_models ? c.feature) or bool_or(c.model = p_models ->> c.feature))
  )
  select j.feature, count(*), avg(j.cost), max(j.cost) from jobs j group by j.feature
$$;
revoke all on function public.admin_content_unit_costs(timestamptz, jsonb) from public, anon, authenticated;
