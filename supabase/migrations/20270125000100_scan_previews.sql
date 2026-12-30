-- Short AI samples shown on the free homepage check (/scan): one row per website and language, kept so a reload
-- or the next visitor does not pay to write the same sample and 320-pixel cover again. Server-only.

create table public.scan_previews (
  domain       text not null,
  lang         text not null,
  title        text not null,
  body         text not null,
  image_alt    text not null default '',
  image_type   text not null,
  image_base64 text not null,
  created_at   timestamptz not null default now(),
  primary key (domain, lang)
);

alter table public.scan_previews enable row level security;
