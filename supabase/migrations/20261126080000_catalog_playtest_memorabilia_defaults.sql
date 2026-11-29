-- Playtest cards also occur inside ordinary sets (for example Mystery Booster 2).
-- Provider promo types distinguish them from that set's playable cards.
-- Memorabilia includes celebration cards and collector/display reproductions.
update public.catalog_printings p
set is_default_browse = false
from public.catalog_sets s
where s.id = p.set_id and p.is_default_browse
  and (s.set_type = 'memorabilia' or exists (
    select 1 from public.catalog_printed_faces f
    where f.printing_id = p.id and f.promo_types @> array['playtest']
  ));

refresh materialized view app_private.catalog_printing_filter_documents;
delete from app_private.catalog_filter_count_cache;
