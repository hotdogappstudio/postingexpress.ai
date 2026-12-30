-- Trial scans are their own purse. They must not use up the paid plan's monthly scan allowance
-- after the customer subscribes (see server/services/scan/quota.ts).
alter table public.scans drop constraint scans_paid_with_check;
alter table public.scans add constraint scans_paid_with_check check (paid_with in ('plan', 'credit', 'internal', 'trial'));

-- Scans already run by an account that is still on its trial were saved as 'plan'. Mark them as trial
-- scans so they stay inside the trial allowance and do not count again after the first payment.
update public.scans s
set paid_with = 'trial'
from public.subscriptions sub
where s.user_id = sub.user_id
  and sub.status = 'trialing'
  and s.paid_with = 'plan';
