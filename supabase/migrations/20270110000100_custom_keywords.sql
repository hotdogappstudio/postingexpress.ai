-- Keywords the owner typed into the keyword picker of the content section, next to the ones the scan found.
alter table public.site_content_profiles
  add column custom_keywords text[] not null default '{}';
