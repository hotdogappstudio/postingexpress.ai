-- MakeShop Japan and MakeShop Korea have fix steps of their own now (GUIDE_PLATFORM_IDS in shared/utils/fixPack.ts),
-- so an account may choose them for a website. Only adds to the list: every choice made before stays valid.
alter table public.sites drop constraint sites_guide_platform_check;
alter table public.sites add constraint sites_guide_platform_check
  check (guide_platform in ('shopify', 'wordpress', 'wix', 'squarespace', 'cafe24', 'imweb', 'godomall', 'makeshop-jp', 'makeshop-kr', 'other'));
