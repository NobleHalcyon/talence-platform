-- Multiword searches retain full-text conjunction and name prefixes, without
-- broad trigram matches that admit results containing only one search word.
create or replace function app_private.catalog_query_matching_printings(
  p_query text
)
returns table (printing_id uuid)
language sql
stable
strict
security definer
set search_path = pg_catalog
as $$
  with query_value as materialized (
    select
      p_query as raw_value,
      app_private.normalize_catalog_search_text(p_query) as normalized_value,
      char_length(
        app_private.normalize_catalog_search_text(p_query)
      ) as normalized_length
  ),
  matching_cards as materialized (
    select card.id
    from public.catalog_cards as card
    cross join query_value
    where query_value.normalized_length >= 2
      and (
        card.search_document
          @@ websearch_to_tsquery(
            'simple'::regconfig,
            query_value.raw_value
          )
        or card.normalized_name like
          query_value.normalized_value || '%'
        or (
          query_value.normalized_length >= 3
          and position(' ' in query_value.normalized_value) = 0
          and card.normalized_name
            operator(extensions.%)
            query_value.normalized_value
        )
      )
  ),
  matching_printings as materialized (
    select printing.id
    from public.catalog_printings as printing
    cross join query_value
    where query_value.normalized_length >= 2
      and (
        printing.search_document
          @@ websearch_to_tsquery(
            'simple'::regconfig,
            query_value.raw_value
          )
        or printing.normalized_name like
          query_value.normalized_value || '%'
        or (
          query_value.normalized_length >= 3
          and position(' ' in query_value.normalized_value) = 0
          and printing.normalized_name
            operator(extensions.%)
            query_value.normalized_value
        )
      )
  ),
  matching_faces as materialized (
    select face.printing_id
    from public.catalog_faces as face
    cross join query_value
    where query_value.normalized_length >= 2
      and (
        face.search_document
          @@ websearch_to_tsquery(
            'simple'::regconfig,
            query_value.raw_value
          )
        or face.normalized_name like
          query_value.normalized_value || '%'
        or (
          query_value.normalized_length >= 3
          and position(' ' in query_value.normalized_value) = 0
          and face.normalized_name
            operator(extensions.%)
            query_value.normalized_value
        )
      )
  ),
  matching_sets as materialized (
    select catalog_set.id
    from public.catalog_sets as catalog_set
    cross join query_value
    where catalog_set.name ilike
        '%' || app_private.catalog_escape_like(query_value.raw_value) || '%'
        escape E'\\'
      or catalog_set.code ilike
        app_private.catalog_escape_like(query_value.raw_value) || '%'
        escape E'\\'
  )
  select printing.id
  from public.catalog_printings as printing
  join matching_cards
    on matching_cards.id = printing.card_id
  union
  select matching_printings.id
  from matching_printings
  union
  select matching_faces.printing_id
  from matching_faces
  union
  select printing.id
  from public.catalog_printings as printing
  join matching_sets
    on matching_sets.id = printing.set_id
$$;

revoke all on function app_private.catalog_query_matching_printings(text)
  from public, anon, authenticated;


-- Counts computed with the broader matcher must not outlive the behavior change.
delete from app_private.catalog_filter_count_cache;
