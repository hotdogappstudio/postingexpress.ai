-- Questions sent through the help bubble that sits at the bottom right of every page.
-- Visitors do not need an account, so rows are only written by the server (service key). Row Level Security is on
-- with no policies, so nobody can read or write this table through the public API.

create table public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  -- The number the customer sees (SX-1001, SX-1002, ...).
  ticket_no   bigint generated always as identity (start with 1001) unique,
  -- Set when the person was logged in.
  user_id     uuid references auth.users on delete set null,
  name        text,
  email       text not null,
  message     text not null,
  -- What the customer said the question is about, and the inbox it was emailed to (see shared/utils/supportTopics.ts).
  topic       text not null default 'other',
  routed_to   text,
  -- The page the question was sent from, to give the support agent some context.
  page        text,
  status      text not null default 'open' check (status in ('open', 'pending', 'closed')),
  -- When our confirmation email to the customer went out. Empty means it still needs sending by hand.
  confirmed_at timestamptz,
  created_at  timestamptz not null default now()
);

create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index support_tickets_email_idx  on public.support_tickets (lower(email));

alter table public.support_tickets enable row level security;
