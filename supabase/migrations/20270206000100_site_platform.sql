-- The tool a website is built with, as someone in the account said it (GUIDE_PLATFORMS in shared/utils/fixPack.ts).
-- The report, the fix pack and the PDF show that tool's steps. Empty means nobody said: the steps then follow what
-- the website's latest scan found, and only a website the scan could not place is asked, once.
-- 'other' is an answer too: "custom-built or another platform", which gets the general steps.
alter table public.sites
  add column guide_platform text
  check (guide_platform in ('shopify', 'wordpress', 'wix', 'squarespace', 'cafe24', 'imweb', 'godomall', 'other'));
