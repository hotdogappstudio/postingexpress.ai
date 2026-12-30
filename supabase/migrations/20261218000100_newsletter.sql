-- Email list for the Learn hub newsletter. Double opt-in: a row starts as 'pending' and becomes 'subscribed' only when the
-- person clicks the link in the confirmation email. Rows are only written by the server (service key). Row Level Security is
-- on with no policies, so nobody can read or write this table through the public API.

create table public.newsletter_subscribers (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,
  -- Where the form was (for example 'learn-hub' or 'article'), to see which pages bring in readers.
  source          text,
  -- Secret used in the confirm and unsubscribe links. Never shown to anyone but the subscriber.
  token           text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status          text not null default 'pending' check (status in ('pending', 'subscribed', 'unsubscribed')),
  created_at      timestamptz not null default now(),
  confirmed_at    timestamptz,
  unsubscribed_at timestamptz
);

create unique index newsletter_subscribers_email_idx on public.newsletter_subscribers (lower(email));
create unique index newsletter_subscribers_token_idx on public.newsletter_subscribers (token);

alter table public.newsletter_subscribers enable row level security;
