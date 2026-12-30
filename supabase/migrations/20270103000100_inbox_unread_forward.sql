-- Inbox: unread questions (the number next to "Inbox" in the admin menu) and forwarding a conversation by email.
--
-- Unread is shared by the team, like one mailbox everyone looks into: a question is unread when the customer wrote
-- (a new question, or an answer to our reply) and nobody who has that mailbox has opened it since. Opening it, or
-- replying, makes it read for everyone. Staff can turn it back to unread, to leave it for later or for a teammate.

alter table public.support_tickets add column unread boolean not null default true;

-- Questions that were here before: unread when the customer is the one who wrote last.
update public.support_tickets set unread = (last_staff_at is null or last_customer_at > last_staff_at);

-- The menu asks "how many unread in these mailboxes?" on every page: only the unread rows are kept in this index.
create index support_tickets_unread_idx on public.support_tickets (routed_to) where unread;

-- Every time a conversation was forwarded: who sent it, to which address, with what note. Shown in the conversation,
-- so the team can see where a customer's words went. The row stays when the staff member is removed.
create table public.support_ticket_forwards (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets on delete cascade,
  sent_to     text not null check (char_length(sent_to) between 3 and 254),
  note        text not null default '' check (char_length(note) <= 2000),
  -- The mailbox it was sent from.
  sent_from   text not null,
  staff_id    uuid references public.staff_accounts on delete set null,
  staff_email text not null,
  staff_role  text,
  created_at  timestamptz not null default now()
);
create index support_ticket_forwards_ticket_idx on public.support_ticket_forwards (ticket_id, created_at);

-- Server-only: no policies, so only the service key can read or write it.
alter table public.support_ticket_forwards enable row level security;
