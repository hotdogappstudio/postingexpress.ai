-- Inbox: files a staff member sends along with a reply (a PDF invoice, a screenshot, a spreadsheet).
--
-- The browser sends a file straight to storage with a one-time address from the server (our own server refuses
-- request bodies over 4.5 MB), so a file has a row here before its reply exists: `reply_id` is empty while the file
-- waits in the reply box, and is filled in the moment the reply is emailed. Only files with a reply are shown in the
-- conversation. A file that was added and never sent is removed by the server a day later.
--
-- Server-only, like the replies themselves: Row Level Security is on with no policies, so nobody can read or write
-- this table through the public API.

create table public.support_ticket_attachments (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null references public.support_tickets on delete cascade,
  -- The reply the file went out with. Empty until that reply has been emailed.
  reply_id     uuid references public.support_ticket_replies on delete cascade,
  -- The name the customer sees on the file, for example "Invoice March.pdf".
  file_name    text not null check (char_length(btrim(file_name)) between 1 and 120),
  content_type text not null,
  -- 10 MB at most, the same as the bucket below and INBOX_ATTACH_MAX_BYTES in shared/utils/inboxAttachments.ts.
  size_bytes   bigint not null check (size_bytes between 1 and 10485760),
  -- Where the file is kept in the `inbox-attachments` bucket: <ticket id>/<file id>.<ending>.
  path         text not null unique,
  -- Who attached it. The email stays when the staff account is removed later.
  staff_id     uuid references public.staff_accounts on delete set null,
  staff_email  text not null,
  created_at   timestamptz not null default now()
);

create index support_ticket_attachments_ticket_idx on public.support_ticket_attachments (ticket_id, created_at);
-- The files that still wait for their reply: what the daily clean-up looks through.
create index support_ticket_attachments_waiting_idx on public.support_ticket_attachments (created_at) where reply_id is null;

alter table public.support_ticket_attachments enable row level security;

-- ---------- Where the files are kept ----------
-- Private: what staff send a customer is nobody else's business. Only the server reads it, and hands staff a
-- download address that works for one minute. The size limit and the allowed kinds of file are enforced by storage
-- itself (the kinds are INBOX_ATTACH_TYPES in shared/utils/inboxAttachments.ts).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'inbox-attachments', 'inbox-attachments', false, 10485760,
  array[
    'application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'text/plain', 'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do nothing;
