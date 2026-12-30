-- Local tab: which business on Google (a Google Business Profile location) belongs to which website.
-- An account has one Google connection (google_connections) but can have several websites, and one Google account
-- can manage several businesses, so the owner's choice is kept per website.
-- RLS is on with no policies, so the browser can never read this table; only the server, with the service key, does.
create table if not exists public.site_business_locations (
  site_id    uuid primary key references public.sites on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  -- Google's names: "accounts/123" (the Google account or group the business sits under) and "locations/456".
  account    text not null,
  location   text not null,
  title      text,
  updated_at timestamptz not null default now()
);

alter table public.site_business_locations enable row level security;
