-- Email that arrives at hello@, support@, billing@, partners@ and careers@ lands in the admin Inbox.
--
-- Until now the Inbox only held questions from the help bubble and the Contact page, and replies went one way. Resend
-- now receives the domain's mail and calls our webhook for every message:
--   * a customer's answer to one of our replies (the ticket number is in the subject, and it comes from the address
--     the question came from) is added to that conversation, and the question is open again;
--   * anything else becomes a new question in the mailbox it was written to.
--
-- `email_id` is Resend's id of the received email. It is unique, so a webhook delivered twice stores the email once.

alter table public.support_tickets
  -- 'web': the help bubble or the Contact page. 'email': written to one of our addresses.
  add column source text not null default 'web' check (source in ('web', 'email')),
  add column subject text,
  add column email_id text unique,
  -- The email's own Message-ID, so our reply shows in the same thread in the customer's mail app.
  add column message_id text,
  -- True when the sender's address failed the mail server's checks (SPF/DKIM/DMARC): it may be forged.
  add column sender_unverified boolean not null default false,
  -- When the customer last wrote, and when staff last replied (empty: not answered yet).
  add column last_customer_at timestamptz,
  add column last_staff_at timestamptz;

update public.support_tickets set last_customer_at = created_at;
update public.support_tickets t set last_staff_at = r.last
from (select ticket_id, max(created_at) as last from public.support_ticket_replies group by ticket_id) r
where r.ticket_id = t.id;
alter table public.support_tickets
  alter column last_customer_at set default now(),
  alter column last_customer_at set not null;

-- A row is now either a reply staff sent (as before) or a message the customer sent by email. For a customer's
-- message `sent_from` is the address it came from, and there is no staff member.
alter table public.support_ticket_replies
  add column from_customer boolean not null default false,
  add column email_id text unique,
  add column message_id text,
  alter column staff_email drop not null,
  drop constraint support_ticket_replies_body_check,
  add constraint support_ticket_replies_body_check
    check (char_length(btrim(body)) between 1 and case when from_customer then 20000 else 5000 end),
  add constraint support_ticket_replies_writer_check
    check (case when from_customer then staff_id is null and staff_email is null else staff_email is not null end);
