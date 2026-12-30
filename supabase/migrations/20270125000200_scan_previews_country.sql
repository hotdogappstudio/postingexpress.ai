-- Key cached /scan article samples by visitor IP country as well as domain and language, so localized cover photos
-- are cached per country.

alter table public.scan_previews add column country text not null default '';
alter table public.scan_previews drop constraint scan_previews_pkey;
alter table public.scan_previews add primary key (domain, lang, country);
