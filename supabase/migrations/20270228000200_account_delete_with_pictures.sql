-- When an account is deleted, its rows go by cascade, and a rule that runs after such a delete runs with the rights of
-- the login service, which may not touch the posts: the account could not be deleted. These two rules only ever change
-- the posts of the row they belong to, so they run with the rights of their owner.
alter function public.network_picture_changed() security definer;
alter function public.campaign_picture_changed() security definer;
