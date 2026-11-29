-- Supplemental records remain addressable and opt-in; only the browse default changes.
-- In funny sets, keep playable cards (including basic lands and legal Unfinity cards).
update public.catalog_printings p
set is_default_browse = false
from public.catalog_sets s
where s.id = p.set_id and p.is_default_browse
  and (
    p.layout in ('art_series', 'front_card')
    or p.border_color = 'silver'
    or (s.set_type = 'funny' and not exists (
      select 1 from public.catalog_legalities l
      where l.card_id = p.card_id and l.legality in ('legal', 'restricted')
    ))
  );

refresh materialized view app_private.catalog_printing_filter_documents;
delete from app_private.catalog_filter_count_cache;
