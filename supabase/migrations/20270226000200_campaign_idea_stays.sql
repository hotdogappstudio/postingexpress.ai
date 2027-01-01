-- An idea that stays in the list stays chosen. Asking for another idea of one kind changes only that one: until now the
-- choice was taken away with every answer.
create or replace function public.finish_campaign_ideas(p_job uuid, p_campaign uuid, p_ideas jsonb, p_shows text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  j public.brand_ai_jobs;
begin
  select * into j from public.close_brand_ai_job(p_job, 'ideas', null, null);
  if j.id is null then return false; end if;
  update public.campaigns c
     set ideas = p_ideas,
         idea = (select min(n.place) - 1 from jsonb_array_elements(p_ideas) with ordinality as n(idea, place) where n.idea = c.ideas -> c.idea::integer),
         picture_shows = p_shows, updated_at = now()
   where c.id = p_campaign and c.brand_id = j.brand_id;
  return found;
end $$;
