-- Artwork selection searches names, never set names, flavor or rules text.
-- The catalog remains read-only and every call requires current admission.
create or replace function public.catalog_artwork_search(p_query text, p_offset integer default 0, p_limit integer default 24)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare
  v_query text := btrim(regexp_replace(lower(p_query), '[^[:alnum:]]+', ' ', 'g'));
  v_pattern text;
  v_words text[];
  v_result jsonb;
begin
  perform app_private.assert_catalog_reader();
  if p_query is null or char_length(p_query) > 120 or coalesce(char_length(v_query), 0) < 2
    or p_offset is null or p_offset not between 0 and 480
    or p_limit is null or p_limit not between 1 and 48 then
    raise exception using errcode = '22023', message = 'talence_catalog_artwork_query_invalid';
  end if;
  v_words := array(select word from unnest(string_to_array(v_query, ' ')) as word order by char_length(word) desc, word);
  -- Two-letter searches use a name prefix; longer terms can match within names.
  v_pattern := case when char_length(v_words[1]) < 3 then v_words[1] || '%' else '%' || v_words[1] || '%' end;
  with matching_cards as materialized (
    select card.id from public.catalog_cards as card
    where card.normalized_name like v_pattern
      and not exists (select 1 from unnest(v_words) as word where position(word in card.normalized_name) = 0)
  ), matching_printings as materialized (
    select printing.id from public.catalog_printings as printing
    where printing.normalized_name like v_pattern
      and not exists (select 1 from unnest(v_words) as word where position(word in printing.normalized_name) = 0)
    union
    select face.printing_id from public.catalog_faces as face
    where face.normalized_name like v_pattern
      and not exists (select 1 from unnest(v_words) as word where position(word in face.normalized_name) = 0)
    union
    select printing.id from public.catalog_printings as printing join matching_cards on matching_cards.id = printing.card_id
  ), candidates as materialized (
    select printing.id as printing_id, face.face_index, face.name, face.normalized_name,
      catalog_set.code as set_code, catalog_set.name as set_name, printing.collector_number, printing.language,
      printing.digital, printing.released_at, printed.illustration_id,
      coalesce(case when face.art_crop_uri like 'https://cards.scryfall.io/%' then face.art_crop_uri end,
        case when face.image_normal_uri like 'https://cards.scryfall.io/%' then face.image_normal_uri end) as image_url,
      case when face.normalized_name = v_query then 0
        when face.normalized_name like v_query || '%' then 1
        when not exists (select 1 from unnest(v_words) as word where position(word in face.normalized_name) = 0) then 2
        when v_query in (printing.normalized_name, card.normalized_name) then 3
        when printing.normalized_name like v_query || '%' or card.normalized_name like v_query || '%' then 4
        else 5 end as relevance
    from matching_printings as matched
    join public.catalog_printings as printing on printing.id = matched.id and printing.active
    join public.games as game on game.id = printing.game_id and game.code = 'mtg'
    join public.catalog_sets as catalog_set on catalog_set.id = printing.set_id
    join public.catalog_faces as face on face.printing_id = printing.id and face.face_index between 0 and 15
    left join public.catalog_cards as card on card.id = printing.card_id
    left join public.catalog_printed_faces as printed on printed.printing_id = printing.id and printed.face_index = face.face_index
  ), identified as (
    select candidates.*, md5(coalesce(illustration_id::text, split_part(image_url, '?', 1))) as artwork_key
    from candidates where image_url is not null
  ), ranked as (
    select identified.*, row_number() over (partition by artwork_key order by relevance,
      (language = 'en') desc, digital, released_at desc nulls last, printing_id, face_index) as copy_number
    from identified
  ), page as materialized (
    select * from ranked where copy_number = 1
    order by relevance, (language = 'en') desc, normalized_name, artwork_key
    limit p_limit + 1 offset p_offset
  ), visible as (
    select * from page order by relevance, (language = 'en') desc, normalized_name, artwork_key limit p_limit
  )
  select jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
    'artwork_key', artwork_key, 'printing_id', printing_id, 'face_index', face_index,
    'name', name, 'set_code', set_code, 'set_name', set_name, 'collector_number', collector_number,
    'language', language, 'image_url', image_url
  ) order by relevance, (language = 'en') desc, normalized_name, artwork_key) from visible), '[]'::jsonb),
    'next_offset', case when (select count(*) from page) > p_limit and p_offset + p_limit <= 480
      then p_offset + p_limit else null end) into v_result;
  return v_result;
end;
$$;
revoke all on function public.catalog_artwork_search(text, integer, integer) from public, anon, authenticated, service_role;
grant execute on function public.catalog_artwork_search(text, integer, integer) to authenticated;

-- Resolve the same saved choice for every authorized overview card. Preserve the
-- existing workspace/cursor checks, daily valuation and deck-source deletion guard.
create or replace function public.collection_list(
  p_workspace_id uuid, p_include_archived boolean default false, p_after text default null,
  p_limit integer default 40, p_status public.resource_status default null
)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare v_result jsonb; v_items jsonb;
begin
  v_result := app_private.collection_list(p_workspace_id, p_include_archived, p_after, p_limit, p_status);
  select coalesce(jsonb_agg(
    (case when exists (
      select 1 from public.deck_inventory_sources as source join public.decks as deck on deck.id = source.deck_id
      where source.collection_id = (item.value ->> 'collection_id')::uuid and deck.status <> 'deleted'::public.resource_status
    ) then jsonb_set(item.value, '{permissions,can_delete}', 'false'::jsonb, true) else item.value end)
    || jsonb_build_object('background', app_private.collection_background_json((item.value ->> 'collection_id')::uuid),
      'value_yesterday', case when item.value ->> 'estimated_value' is not null
        and (item.value ->> 'unpriced_quantity')::bigint = 0 and item.value -> 'price_providers' = '["scryfall"]'::jsonb
      then app_private.collection_value_yesterday((item.value ->> 'collection_id')::uuid, item.value ->> 'currency') else null end)
    order by item.ordinality), '[]'::jsonb) into v_items
  from jsonb_array_elements(v_result -> 'items') with ordinality as item(value, ordinality);
  return jsonb_set(v_result, '{items}', v_items, true);
end;
$$;

notify pgrst, 'reload schema';
