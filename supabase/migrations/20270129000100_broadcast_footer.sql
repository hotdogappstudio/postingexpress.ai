-- The usual footer of broadcast emails (admin Inbox → Broadcasts).
--
-- Staff write a footer for a broadcast (who the email is from, a logo, the unsubscribe link) and can keep it with
-- "Save as the usual footer". Every new broadcast then starts with it, and it can still be changed in each one.
-- What is kept is the footer by language: {"en": "…", "jp": "…"}, in the same text-with-signs form as the footers
-- of the broadcasts themselves (shared/utils/broadcast.ts).
--
-- There is one usual footer for everyone, so the table holds one row at most: `id` can only be true.
--
-- Server-only, like the broadcasts: Row Level Security is on with no policies.
create table public.email_broadcast_footer (
  id             boolean primary key default true check (id),
  texts          jsonb not null default '{}'::jsonb check (jsonb_typeof(texts) = 'object' and pg_column_size(texts) < 100000),
  saved_by_email text not null default '',
  saved_at       timestamptz not null default now()
);
alter table public.email_broadcast_footer enable row level security;
