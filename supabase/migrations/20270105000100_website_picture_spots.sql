-- The admin's Website section, step 2: swapping the pictures on the public pages.
-- A "spot" is one place on the website that shows a picture (a section photo, a customer's portrait). The spots and
-- the pictures they show by default are listed in the site's code (shared/utils/siteSlots.ts). A row here means
-- "show this file from the library in that spot instead"; no row means "show the original".
-- Server-only, like the other Website tables: Row Level Security is on with no policies.
create table public.site_slots (
  slot       text primary key check (slot ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slot) <= 60),
  -- A file that is shown on the website cannot be deleted from the library.
  media_id   uuid not null references public.site_media (id) on delete restrict,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
create index site_slots_media_idx on public.site_slots (media_id);
alter table public.site_slots enable row level security;
