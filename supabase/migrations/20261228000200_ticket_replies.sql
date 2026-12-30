-- Replies staff send to a customer from the admin Inbox.
--
-- A question from the help bubble or the Contact page is a row in `support_tickets`. Each answer a staff member sends
-- from the Inbox is emailed to the customer and kept here, so the question and its answers read as one conversation.
-- A row is only written after the email went out, so everything listed here really reached the mail service.
--
-- Server-only, like the tickets themselves: Row Level Security is on with no policies, so nobody can read or write
-- this table through the public API.

create table public.support_ticket_replies (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 5000),
  -- The mailbox the reply was sent from, for example billing@seoexpress.ai.
  sent_from   text not null,
  -- Who wrote it. The email and role stay when the staff account is removed later.
  staff_id    uuid references public.staff_accounts on delete set null,
  staff_email text not null,
  staff_role  text,
  created_at  timestamptz not null default now()
);

create index support_ticket_replies_ticket_idx on public.support_ticket_replies (ticket_id, created_at);

alter table public.support_ticket_replies enable row level security;
