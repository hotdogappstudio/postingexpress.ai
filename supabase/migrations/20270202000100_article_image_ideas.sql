-- "Re-generate" on an article's cover: each further picture is drawn from a description of its own (a new main
-- object, then a new place), not from `image_prompt` again. The descriptions used so far are kept here, so the next
-- picture is told to look different from all of them.
alter table public.articles
  add column image_ideas text[] not null default '{}';
