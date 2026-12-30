-- The admin Inbox: which mailboxes each staff member reads.
--
-- Questions from the help bubble and the Contact page are saved in `support_tickets` with the mailbox they were sent to
-- (`routed_to`, for example billing@seoexpress.ai). The Inbox page shows each staff member only the mailboxes they have.
--
-- `inboxes` on a staff account is what a super admin picked for that person: the short names hello, support, billing,
-- partners and careers. Empty (null) means "the mailbox that comes with their role" (sales: hello, support: support,
-- accountant: billing, marketing: partners). A list, even an empty one, is exactly what they get. Super admins always
-- read all five, whatever is stored here.

alter table public.staff_accounts
  add column inboxes text[] check (inboxes <@ array['hello', 'support', 'billing', 'partners', 'careers']);

-- Finding a mailbox's open questions stays fast as tickets pile up.
create index support_tickets_inbox_idx on public.support_tickets (routed_to, status, created_at desc);

-- Who a session belongs to, now with their mailboxes. (The answer changes shape, so the function is made again.)
drop function public.staff_session(text);
create function public.staff_session(p_token_hash text)
returns table (id uuid, email text, role text, inboxes text[])
language sql security definer set search_path = '' as $$
  update public.staff_sessions s
  set last_seen_at = now(), expires_at = least(now() + interval '12 hours', s.created_at + interval '7 days')
  from public.staff_accounts a
  where s.token_hash = p_token_hash and s.expires_at > now() and a.id = s.staff_id and a.status = 'active'
  returning a.id, a.email, a.role, a.inboxes
$$;
revoke all on function public.staff_session(text) from public, anon, authenticated;
