-- The admin's Website section: the files the public website uses (pictures, videos, documents) and the title and
-- description of every public page.
-- Server-only, like everything else in the admin area: Row Level Security is on with no policies, so only the server
-- (service key) reads and writes these tables. The files themselves are public, because the website shows them.

-- ---------- Folders ----------
-- Folders only help staff keep the library tidy. They are not part of a file's address, so moving a file to another
-- folder never breaks a page that shows it.
create table public.site_media_folders (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  -- A folder with files or folders in it cannot be deleted.
  parent_id  uuid references public.site_media_folders (id) on delete restrict,
  created_by text not null default '',
  created_at timestamptz not null default now()
);
-- Two folders in the same place cannot share a name (capital letters do not make it a different name).
create unique index site_media_folders_name_idx
  on public.site_media_folders (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
alter table public.site_media_folders enable row level security;

-- ---------- Files ----------
-- One row per file. The file is stored in the `site-media` bucket under its `file_name`, which is also the last part
-- of its public address, so a readable name helps search engines. Smaller copies of a picture (for phones) are stored
-- next to it as w<width>/<file_name>; `widths` lists the ones that exist.
create table public.site_media (
  id           uuid primary key default gen_random_uuid(),
  file_name    text not null unique
    check (file_name ~ '^[a-z0-9]+(-[a-z0-9]+)*\.(jpg|png|webp|avif|gif|svg|mp4|webm|pdf)$' and char_length(file_name) <= 90),
  folder_id    uuid references public.site_media_folders (id) on delete restrict,
  kind         text not null check (kind in ('image', 'video', 'file')),
  content_type text not null,
  size_bytes   bigint not null default 0 check (size_bytes >= 0),
  width        integer check (width is null or width > 0),
  height       integer check (height is null or height > 0),
  widths       integer[] not null default '{}',
  -- What the picture shows, for search engines and for people who cannot see it.
  alt          text not null default '' check (char_length(alt) <= 300),
  -- 'pending': the upload was started but the file has not arrived yet. Only 'ready' files are shown.
  status       text not null default 'pending' check (status in ('pending', 'ready')),
  -- Goes up when the file is replaced by a new version, so browsers fetch the new one.
  version      integer not null default 1,
  uploaded_by  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index site_media_folder_idx on public.site_media (folder_id);
alter table public.site_media enable row level security;

-- ---------- Page text ----------
-- What staff changed on one public page. `live` is what the website shows instead of the text in the site's code:
-- today the page title and description ({"title": "...", "description": "..."}); a key that is left out means "as in
-- the code". `draft` is for changes that are saved but not published yet.
create table public.site_page_content (
  path         text primary key check (path ~ '^/[a-z0-9/-]*$' and char_length(path) <= 150),
  live         jsonb not null default '{}',
  draft        jsonb,
  published_by text not null default '',
  published_at timestamptz,
  updated_by   text not null default '',
  updated_at   timestamptz not null default now()
);
alter table public.site_page_content enable row level security;

-- Every version of a page that was live, so an earlier one can be brought back. The server keeps the last 20 per page.
create table public.site_page_history (
  id         bigint generated always as identity primary key,
  path       text not null,
  content    jsonb not null,
  saved_by   text not null default '',
  created_at timestamptz not null default now()
);
create index site_page_history_path_idx on public.site_page_history (path, created_at desc);
alter table public.site_page_history enable row level security;

-- ---------- Where the files are kept ----------
-- Public, because the website shows these files to everyone. Only the server can add, change or remove them (it hands
-- the browser a one-time upload address). The size limit and the allowed kinds of file are enforced by storage itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media', 'site-media', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/svg+xml', 'video/mp4', 'video/webm', 'application/pdf']
)
on conflict (id) do nothing;
