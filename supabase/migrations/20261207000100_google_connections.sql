-- Google Search Console connection: one per account.
-- refresh_token is stored encrypted (see server/utils/secret.ts). RLS is on with no policies, so the browser
-- can never read this table; only the server, with the service key, does.
create table if not exists public.google_connections (
  user_id       uuid primary key references auth.users on delete cascade,
  email         text,
  refresh_token text not null,
  scope         text,
  created_at    timestamptz not null default now()
);

alter table public.google_connections enable row level security;
