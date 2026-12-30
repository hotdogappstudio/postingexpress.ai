-- Which of an article's pictures the person uploaded themselves (the others were made by our AI). The Social tab
-- tells Instagram a picture is AI-made only when it is: a person's own photo must not get that label.
-- Pictures uploaded before this column existed are not listed here, so they count as AI-made.
alter table public.articles
  add column image_uploads text[] not null default '{}';
