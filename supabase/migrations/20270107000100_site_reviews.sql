-- Reviews written by our own customers, shown on the home page and on the Reviews page (/customer-stories).
-- A customer writes one from the dashboard (Settings → Leave a review). It waits until staff approve it in the admin
-- area (Website → Reviews), where staff also choose the order and which reviews the home page shows.
-- Server-only, like the other Website tables: Row Level Security is on with no policies.
create table public.site_reviews (
  id                uuid primary key default gen_random_uuid(),
  -- The customer account the review belongs to, and the person on it who wrote it. One review per person.
  account_id        uuid not null references auth.users on delete cascade,
  user_id           uuid not null unique references auth.users on delete cascade,
  -- 'customer': typed by the customer. 'staff': typed in by staff for a customer who sent it another way.
  source            text not null default 'customer' check (source in ('customer', 'staff')),
  name              text not null check (char_length(name) between 1 and 60),
  -- Job title and business, for example "Owner, Bloom & Co. · Hong Kong".
  role              text not null default '' check (char_length(role) <= 80),
  rating            smallint not null check (rating between 1 and 5),
  text              text not null check (char_length(text) between 1 and 1200),
  -- English translation, added by staff for a review written in another language.
  translation       text not null default '' check (char_length(translation) <= 1200),

  -- A review has photos or a video, never both. The files are in the storage bucket "site-reviews".
  -- photos: up to four of [{ "path", "thumb", "width", "height", "bytes" }] (thumb is the 640-pixel copy).
  photos            jsonb not null default '[]' check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 4),
  -- A link to YouTube or Vimeo, or a file of our own with its still picture.
  video_url         text check (video_url is null or char_length(video_url) <= 300),
  video_path        text,
  video_poster_path text,
  video_seconds     integer check (video_seconds is null or video_seconds between 1 and 130),
  video_bytes       bigint,
  -- The small round profile picture (160 pixels). Empty: the page shows the person's initials.
  avatar_path       text,

  status            text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  on_home           boolean not null default false,
  -- Staff's order on the Reviews page: lowest first.
  position          integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  published_at      timestamptz,
  -- A staff email, or 'customer'.
  updated_by        text not null default '',

  constraint site_reviews_one_kind check (
    not (jsonb_array_length(photos) > 0 and (video_url is not null or video_path is not null))
    and not (video_url is not null and video_path is not null)
  ),
  constraint site_reviews_poster_needs_video check (video_poster_path is null or video_path is not null)
);
create index site_reviews_public_idx on public.site_reviews (position, published_at desc) where status = 'published';
create index site_reviews_account_idx on public.site_reviews (account_id);
alter table public.site_reviews enable row level security;

-- Saves the order staff dragged the reviews into: the first id gets position 0, the next 1, and so on.
create function public.set_site_review_order(p_ids uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.site_reviews r set position = o.ord - 1
  from unnest(p_ids) with ordinality as o(id, ord)
  where r.id = o.id
$$;
revoke all on function public.set_site_review_order(uuid[]) from public, anon, authenticated;

-- What a review shows: profile pictures, photos, videos and their still pictures. Anyone can read a file (the
-- reviews are public); only the server hands out one-time upload addresses. Videos are made smaller in the customer's
-- browser before they are sent, so 30 MB is enough for two minutes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-reviews', 'site-reviews', true, 31457280, array['image/webp', 'image/jpeg', 'video/mp4'])
on conflict (id) do nothing;

-- The picture of a customer's Google, Facebook, LINE or Naver account, copied when they log in so the review form can
-- offer it. Private: nobody can read it but the server, and it only becomes public when the customer uses it in a review.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('account-avatars', 'account-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;
