-- LinkedIn and Pinterest join the networks a campaign writes for (shared/utils/campaigns.ts, POST_NETWORK_IDS).
alter table public.brand_posts drop constraint if exists brand_posts_network_check;
alter table public.brand_posts add constraint brand_posts_network_check
  check (network in ('instagram', 'facebook', 'threads', 'x', 'linkedin', 'pinterest'));
alter table public.campaign_network_pictures drop constraint if exists campaign_network_pictures_network_check;
alter table public.campaign_network_pictures add constraint campaign_network_pictures_network_check
  check (network in ('instagram', 'facebook', 'threads', 'x', 'linkedin', 'pinterest'));
