-- Add independent field/direction sorting while retaining stable keyset
-- pagination and eligible-printing Oracle representative selection.

create or replace function app_private.catalog_filter_sort_keys(
  p_query text,
  p_filters jsonb,
  p_game_code text,
  p_currency text,
  p_include_digital boolean,
  p_include_nondefault boolean,
  p_return_all_variants boolean
)
returns table (
  printing_id uuid,
  sort_name text,
  sort_release date,
  sort_first_release date,
  set_code text,
  collector_number text,
  sort_mana numeric,
  sort_price numeric
)
language sql
stable
security definer
set search_path = pg_catalog
as $$
  with eligible as materialized (
    select
      key_row.printing_id,
      key_row.sort_name,
      key_row.sort_release,
      key_row.set_code,
      key_row.collector_number,
      card.mana_value as sort_mana,
      key_row.sort_price,
      coalesce(first_printing.released_at, key_row.sort_release) as sort_first_release
    from app_private.catalog_filtered_keys(
      p_query,
      p_filters,
      p_game_code,
      p_currency,
      p_include_digital,
      p_include_nondefault,
      p_return_all_variants
    ) as key_row
    join public.catalog_printings as printing on printing.id = key_row.printing_id
    left join public.catalog_cards as card on card.id = printing.card_id
    left join lateral (
      select min(history.released_at) as released_at
      from public.catalog_printings as history
      where history.card_id = printing.card_id
        and history.active
    ) as first_printing on true
  )
  select
    eligible.printing_id,
    eligible.sort_name,
    eligible.sort_release,
    eligible.sort_first_release,
    eligible.set_code,
    eligible.collector_number,
    eligible.sort_mana,
    eligible.sort_price
  from eligible
$$;

revoke all on function app_private.catalog_filter_sort_keys(
  text, jsonb, text, text, boolean, boolean, boolean
) from public, anon, authenticated;

create or replace function public.catalog_filter_search(
  p_query text default null,
  p_filters jsonb default '{"id":"root","operator":"and","children":[]}'::jsonb,
  p_game_code text default 'mtg',
  p_currency text default null,
  p_include_digital boolean default false,
  p_include_nondefault boolean default false,
  p_return_all_variants boolean default false,
  p_sort text default 'name_asc',
  p_after text default null,
  p_limit integer default 40
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_query text := nullif(btrim(p_query), '');
  v_game_code text := lower(nullif(btrim(p_game_code), ''));
  v_sort text := lower(nullif(btrim(p_sort), ''));
  v_currency text;
  v_scope text;
  v_catalog_version text;
  v_search_index_version text;
  v_cursor jsonb;
  v_cursor_id uuid;
  v_cursor_name text;
  v_cursor_release date;
  v_cursor_first_release date;
  v_cursor_set text;
  v_cursor_collector text;
  v_cursor_mana numeric;
  v_cursor_price numeric;
  v_total_count bigint;
  v_items jsonb := '[]'::jsonb;
  v_count integer := 0;
  v_has_more boolean := false;
  v_last_id uuid;
  v_row record;
begin
  perform app_private.assert_catalog_reader();
  v_sort := case v_sort
    when 'name' then 'name_asc'
    when 'newest' then 'latest_printing_desc'
    else v_sort
  end;
  if not app_private.catalog_filter_valid(p_filters)
    or v_game_code !~ '^[a-z0-9][a-z0-9_-]{1,31}$'
    or v_sort not in (
      'name_asc', 'name_desc',
      'mana_value_asc', 'mana_value_desc',
      'latest_printing_asc', 'latest_printing_desc',
      'first_printing_asc', 'first_printing_desc',
      'price_asc', 'price_desc'
    )
    or p_limit not between 1 and 100
    or v_query is not null and char_length(v_query) not between 2 and 200
  then raise exception using errcode = '22023', message = 'talence_catalog_filter_invalid'; end if;

  v_currency := app_private.current_catalog_currency(p_currency);
  select active_catalog_version, current_search_index_version
  into v_catalog_version, v_search_index_version
  from public.catalog_state where singleton_id = 1;
  v_scope := md5(jsonb_build_object(
    'query', v_query, 'filters', p_filters, 'game', v_game_code, 'currency', v_currency,
    'digital', p_include_digital, 'nondefault', p_include_nondefault,
    'variants', p_return_all_variants, 'sort', v_sort,
    'catalog', v_catalog_version, 'search', v_search_index_version
  )::text);

  if p_after is not null then
    v_cursor := app_private.catalog_decode_cursor(p_after);
    begin v_cursor_id := (v_cursor ->> 'id')::uuid;
    exception when others then
      raise exception using errcode = '22023', message = 'talence_catalog_cursor_invalid';
    end;
    if v_cursor ->> 'v' <> '3' or v_cursor ->> 'scope' is distinct from v_scope then
      raise exception using errcode = '22023', message = 'talence_catalog_cursor_invalid';
    end if;
    select
      sort_name,
      sort_release,
      sort_first_release,
      set_code,
      collector_number,
      sort_mana,
      sort_price
    into
      v_cursor_name,
      v_cursor_release,
      v_cursor_first_release,
      v_cursor_set,
      v_cursor_collector,
      v_cursor_mana,
      v_cursor_price
    from app_private.catalog_filter_sort_keys(
      v_query, p_filters, v_game_code, v_currency, p_include_digital,
      p_include_nondefault, p_return_all_variants
    ) where printing_id = v_cursor_id;
    if not found then
      raise exception using errcode = '22023', message = 'talence_catalog_cursor_invalid';
    end if;
  end if;

  select count(*) into v_total_count
  from app_private.catalog_filter_sort_keys(
    v_query, p_filters, v_game_code, v_currency, p_include_digital,
    p_include_nondefault, p_return_all_variants
  );

  for v_row in
    select key_row.*
    from app_private.catalog_filter_sort_keys(
      v_query, p_filters, v_game_code, v_currency, p_include_digital,
      p_include_nondefault, p_return_all_variants
    ) as key_row
    where p_after is null or case v_sort
      when 'name_asc' then
        key_row.sort_name > v_cursor_name
        or key_row.sort_name = v_cursor_name and (
          key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'name_desc' then
        key_row.sort_name < v_cursor_name
        or key_row.sort_name = v_cursor_name and (
          key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'mana_value_asc' then case when v_cursor_mana is null then
        key_row.sort_mana is null and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
        else key_row.sort_mana is null or key_row.sort_mana > v_cursor_mana
          or key_row.sort_mana = v_cursor_mana and (
            key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
          ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id) end
      when 'mana_value_desc' then case when v_cursor_mana is null then
        key_row.sort_mana is null and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
        else key_row.sort_mana is null or key_row.sort_mana < v_cursor_mana
          or key_row.sort_mana = v_cursor_mana and (
            key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
          ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id) end
      when 'latest_printing_asc' then
        key_row.sort_release > v_cursor_release
        or key_row.sort_release = v_cursor_release and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'latest_printing_desc' then
        key_row.sort_release < v_cursor_release
        or key_row.sort_release = v_cursor_release and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'first_printing_asc' then
        key_row.sort_first_release > v_cursor_first_release
        or key_row.sort_first_release = v_cursor_first_release and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'first_printing_desc' then
        key_row.sort_first_release < v_cursor_first_release
        or key_row.sort_first_release = v_cursor_first_release and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
      when 'price_asc' then case when v_cursor_price is null then
        key_row.sort_price is null and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
        else key_row.sort_price is null or key_row.sort_price > v_cursor_price
          or key_row.sort_price = v_cursor_price and (
            key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
          ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id) end
      when 'price_desc' then case when v_cursor_price is null then
        key_row.sort_price is null and (
          key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
        ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id)
        else key_row.sort_price is null or key_row.sort_price < v_cursor_price
          or key_row.sort_price = v_cursor_price and (
            key_row.sort_name, key_row.set_code, key_row.collector_number, key_row.printing_id
          ) > (v_cursor_name, v_cursor_set, v_cursor_collector, v_cursor_id) end
    end
    order by
      case when v_sort = 'name_asc' then key_row.sort_name end asc nulls last,
      case when v_sort = 'name_desc' then key_row.sort_name end desc nulls last,
      case when v_sort = 'mana_value_asc' then key_row.sort_mana end asc nulls last,
      case when v_sort = 'mana_value_desc' then key_row.sort_mana end desc nulls last,
      case when v_sort = 'latest_printing_asc' then key_row.sort_release end asc nulls last,
      case when v_sort = 'latest_printing_desc' then key_row.sort_release end desc nulls last,
      case when v_sort = 'first_printing_asc' then key_row.sort_first_release end asc nulls last,
      case when v_sort = 'first_printing_desc' then key_row.sort_first_release end desc nulls last,
      case when v_sort = 'price_asc' then key_row.sort_price end asc nulls last,
      case when v_sort = 'price_desc' then key_row.sort_price end desc nulls last,
      key_row.sort_name,
      key_row.set_code,
      key_row.collector_number,
      key_row.printing_id
    limit p_limit + 1
  loop
    if v_count = p_limit then v_has_more := true; exit; end if;
    v_items := v_items || jsonb_build_array(
      app_private.catalog_printing_to_json(v_row.printing_id, v_currency, null)
    );
    v_count := v_count + 1;
    v_last_id := v_row.printing_id;
  end loop;

  return jsonb_build_object(
    'items', v_items,
    'total_count', v_total_count,
    'result_count', v_count,
    'next_cursor', case when v_has_more then app_private.catalog_encode_cursor(
      jsonb_build_object('v', 3, 'scope', v_scope, 'id', v_last_id)
    ) else null end,
    'currency', v_currency,
    'sort', v_sort,
    'limit', p_limit,
    'return_all_variants', p_return_all_variants,
    'catalog', app_private.catalog_context_json()
  );
end;
$$;

revoke all on function public.catalog_filter_search(
  text, jsonb, text, text, boolean, boolean, boolean, text, text, integer
) from public, anon, service_role;
grant execute on function public.catalog_filter_search(
  text, jsonb, text, text, boolean, boolean, boolean, text, text, integer
) to authenticated;
