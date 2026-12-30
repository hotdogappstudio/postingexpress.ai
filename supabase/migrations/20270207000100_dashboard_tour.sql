-- The step-by-step tour a person gets the first time their dashboard opens (app/components/dash/Tour.vue).
-- It belongs to the login, not the account, like the language they read in: it is shown once, on whichever device
-- they open the dashboard first, and a team member who is invited later gets their own.
--
-- Empty until the person has finished the tour or skipped it.
alter table public.profiles add column tour_seen_at timestamptz;

-- Everyone who already has a login has found their way around: only people who join from now on get the tour.
update public.profiles set tour_seen_at = now();
