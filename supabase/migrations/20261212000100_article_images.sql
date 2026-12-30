-- Cover pictures: every picture made for an article (at most 3), so the person can pick any of them as the cover.
-- `image_path` stays the one in use. `image_prompt` is what the writer described, reused to make another.
alter table public.articles
  add column image_options text[] not null default '{}',
  add column image_prompt  text;

update public.articles set image_options = array[image_path] where image_path is not null;
