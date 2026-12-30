-- Website → Pages in the website's other languages.
--
-- Staff write the title, description and visible text of the public pages in English (`site_page_content`). When
-- they publish a change, the server has an AI model translate the changed text into every other language the
-- website is built in, and keeps each translation here. Staff can read and correct each one in the admin form.
--
-- A translation belongs to a page, a language and THE ENGLISH TEXT IT WAS MADE FROM. The public page looks a
-- translation up by the English that is published now, so a translation is only ever shown for that English: when
-- staff change the English of a box, the old row simply no longer matches, and until the new one exists that box
-- shows the new English. Rows for an earlier English are kept: if staff bring that text back, so is its translation.
--
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies, so only the server
-- (service key) reads and writes this table.

create table public.site_page_translations (
  id          bigint generated always as identity primary key,
  -- The page's address, as in `site_page_content`.
  path        text not null check (path ~ '^/[a-z0-9/-]*$' and char_length(path) <= 150),
  -- The language it is translated into, as in the page address: zh-tw, ja... (shared/utils/uiLanguages.ts).
  lang        text not null check (lang ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})?$'),
  -- The English text it was made from: a title, a description, one line, one paragraph or one box of a list.
  source      text not null check (char_length(source) between 1 and 4000),
  -- A short fingerprint of the English, worked out by the database, so that "one translation per page, language
  -- and English text" can be enforced without indexing whole paragraphs.
  source_hash text generated always as (md5(source)) stored,
  -- What visitors read.
  text        text not null check (char_length(text) between 1 and 16000),
  -- The last translation the AI made for this English. Kept when a person corrects the wording, so "Back to the
  -- automatic translation" can show it again without paying for it twice. Empty when the AI never translated it.
  auto_text   text check (auto_text is null or char_length(auto_text) between 1 and 16000),
  -- True when a person typed or corrected `text`. A row like that is never replaced by the AI.
  manual      boolean not null default false,
  -- True when a person should check it: the box used to have a hand-corrected translation, its English was changed,
  -- and this is the new automatic translation. Cleared when a person saves the translation.
  needs_look  boolean not null default false,
  -- Who saved it last (a staff email), or empty for a translation the AI made.
  updated_by  text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index site_page_translations_source_idx on public.site_page_translations (path, lang, source_hash);
alter table public.site_page_translations enable row level security;

-- What translating the pages has cost so far in this calendar month (UTC), failed calls included. The cost itself is
-- recorded like every other AI call (`ai_usage`, feature 'site_translate'). The server reads this before it
-- translates and stops once the monthly limit is reached (SITE_TRANSLATE in shared/utils/siteTranslate.ts): the
-- English is still published, and the translation waits.
create function public.site_translate_spent()
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.cost_usd), 0)
  from public.ai_usage u
  where u.feature = 'site_translate'
    and u.created_at >= (date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')
$$;
revoke all on function public.site_translate_spent() from public, anon, authenticated;
