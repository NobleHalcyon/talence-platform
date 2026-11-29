-- Flatten the rebuildable card, face, and printing projections into one
-- indexed search document per active printing. Canonical catalog rows remain
-- the source of truth and are not modified by query-time filtering.

create materialized view app_private.catalog_printing_filter_documents
as
select
  printing.id as printing_id,
  printing.card_id,
  game.code as game_code,
  catalog_set.code as set_code,
  printing.language,
  printing.rarity,
  array(
    select lower(value::text)
    from unnest(printing.finishes) as value
    order by lower(value::text)
  ) as finishes,
  array(
    select lower(value)
    from unnest(printing.artists) as value
    order by lower(value)
  ) as artists,
  printing.released_at,
  printing.digital,
  printing.is_default_browse,
  printing.variation,
  printing.promo,
  printing.collector_number,
  coalesce(card.normalized_name, printing.normalized_name, face.first_normalized_name) as sort_name,
  coalesce(printing.released_at, date '0001-01-01') as sort_release,
  coalesce(card.first_printed_at, printing.released_at, date '0001-01-01') as sort_first_release,
  card.mana_value,
  case
    when card.card_id is not null and cardinality(card.colors) > 0 then card.colors
    else coalesce(face.colors, '{}'::text[])
  end as colors,
  case
    when card.card_id is not null then card.color_identity
    else array(
      select lower(value)
      from unnest(printing.color_identity) as value
      order by lower(value)
    )
  end as color_identity,
  case
    when card.card_id is not null and cardinality(card.supertypes) > 0 then card.supertypes
    else coalesce(face.supertypes, '{}'::text[])
  end as supertypes,
  case
    when card.card_id is not null and cardinality(card.card_types) > 0 then card.card_types
    else coalesce(face.card_types, '{}'::text[])
  end as card_types,
  case
    when card.card_id is not null and cardinality(card.subtypes) > 0 then card.subtypes
    else coalesce(face.subtypes, '{}'::text[])
  end as subtypes,
  coalesce(card.keywords, '{}'::text[]) as keywords,
  coalesce(nullif(card.rules_text, ''), face.rules_text, '') as rules_text,
  coalesce(card.legal_formats, '{}'::text[]) as legal_formats,
  coalesce(card.restricted_formats, '{}'::text[]) as restricted_formats,
  coalesce(card.banned_formats, '{}'::text[]) as banned_formats,
  coalesce(card.not_legal_formats, '{}'::text[]) as not_legal_formats,
  coalesce(face.power_values, '{}'::numeric[]) as power_values,
  coalesce(face.toughness_values, '{}'::numeric[]) as toughness_values,
  coalesce(face.loyalty_values, '{}'::numeric[]) as loyalty_values,
  coalesce(face.has_variable_power, false) as has_variable_power,
  coalesce(face.has_variable_toughness, false) as has_variable_toughness,
  coalesce(face.has_variable_loyalty, false) as has_variable_loyalty,
  card.card_id is not null as has_card_document
from public.catalog_printings as printing
join public.catalog_sets as catalog_set
  on catalog_set.id = printing.set_id and catalog_set.active
join public.games as game
  on game.id = printing.game_id and game.active
left join app_private.catalog_card_filter_documents as card
  on card.card_id = printing.card_id
left join app_private.catalog_face_filter_documents as face
  on face.printing_id = printing.id
where printing.active;

create unique index catalog_printing_filter_documents_printing_idx
  on app_private.catalog_printing_filter_documents (printing_id);
create index catalog_printing_filter_documents_browse_idx
  on app_private.catalog_printing_filter_documents (
    game_code, digital, is_default_browse, language, sort_name, printing_id
  );
create index catalog_printing_filter_documents_set_idx
  on app_private.catalog_printing_filter_documents (set_code, language, printing_id);
create index catalog_printing_filter_documents_rarity_idx
  on app_private.catalog_printing_filter_documents (rarity, language, printing_id);
create index catalog_printing_filter_documents_mana_idx
  on app_private.catalog_printing_filter_documents (mana_value, language, printing_id);
create index catalog_printing_filter_documents_finishes_idx
  on app_private.catalog_printing_filter_documents using gin (finishes);
create index catalog_printing_filter_documents_artists_idx
  on app_private.catalog_printing_filter_documents using gin (artists);
create index catalog_printing_filter_documents_supertypes_idx
  on app_private.catalog_printing_filter_documents using gin (supertypes);
create index catalog_printing_filter_documents_card_types_idx
  on app_private.catalog_printing_filter_documents using gin (card_types);
create index catalog_printing_filter_documents_subtypes_idx
  on app_private.catalog_printing_filter_documents using gin (subtypes);
create index catalog_printing_filter_documents_keywords_idx
  on app_private.catalog_printing_filter_documents using gin (keywords);
create index catalog_printing_filter_documents_colors_idx
  on app_private.catalog_printing_filter_documents using gin (colors);
create index catalog_printing_filter_documents_identity_idx
  on app_private.catalog_printing_filter_documents using gin (color_identity);

revoke all privileges on table app_private.catalog_printing_filter_documents
  from public, anon, authenticated, service_role;

create function app_private.catalog_document_rule_matches(
  p_rule jsonb,
  p_document app_private.catalog_printing_filter_documents
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_field text := p_rule ->> 'field';
  v_comparator text := p_rule ->> 'comparator';
  v_value jsonb := p_rule -> 'value';
  v_selected text[];
  v_actual text[];
  v_numeric_values numeric[];
  v_min numeric;
  v_max numeric;
  v_include_variable boolean;
  v_has_variable boolean;
  v_result boolean;
  v_phrase text;
begin
  if jsonb_typeof(v_value) = 'array' then
    select array_agg(lower(value) order by lower(value))
    into v_selected
    from jsonb_array_elements_text(v_value) as value;
  end if;

  if v_field = 'set' then
    v_actual := array[p_document.set_code];
  elsif v_field = 'language' then
    v_actual := array[p_document.language];
  elsif v_field = 'rarity' then
    v_actual := case when p_document.rarity is null
      then '{}'::text[] else array[p_document.rarity] end;
  elsif v_field = 'finish' then
    v_actual := p_document.finishes;
  elsif v_field = 'artist' then
    v_actual := p_document.artists;
  elsif v_field = 'cardColor' then
    v_actual := p_document.colors;
  elsif v_field = 'colorIdentity' then
    v_actual := p_document.color_identity;
  elsif v_field = 'supertype' then
    v_actual := p_document.supertypes;
  elsif v_field = 'cardType' then
    v_actual := p_document.card_types;
  elsif v_field = 'subtype' then
    v_actual := p_document.subtypes;
  elsif v_field = 'keyword' then
    v_actual := p_document.keywords;
  elsif v_field = 'manaValue' then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    return p_document.has_card_document
      and (v_min is null or p_document.mana_value >= v_min)
      and (v_max is null or p_document.mana_value <= v_max);
  elsif v_field in ('power', 'toughness', 'loyalty') then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    v_include_variable := coalesce((v_value ->> 'includeVariable')::boolean, false);
    if v_field = 'power' then
      v_numeric_values := p_document.power_values;
      v_has_variable := p_document.has_variable_power;
    elsif v_field = 'toughness' then
      v_numeric_values := p_document.toughness_values;
      v_has_variable := p_document.has_variable_toughness;
    else
      v_numeric_values := p_document.loyalty_values;
      v_has_variable := p_document.has_variable_loyalty;
    end if;
    return exists (
      select 1 from unnest(v_numeric_values) as numeric_value
      where (v_min is null or numeric_value >= v_min)
        and (v_max is null or numeric_value <= v_max)
    ) or (v_include_variable and v_has_variable);
  elsif v_field = 'legality' then
    v_selected := array(
      select lower(value)
      from jsonb_array_elements_text(v_value -> 'formats') as value
      order by lower(value)
    );
    v_actual := case v_value ->> 'state'
      when 'legal' then p_document.legal_formats
      when 'restricted' then p_document.restricted_formats
      when 'banned' then p_document.banned_formats
      else p_document.not_legal_formats
    end;
    v_result := v_actual @> v_selected;
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  elsif v_field = 'rulesText' then
    v_phrase := lower(regexp_replace(v_value #>> '{}', '\s+', ' ', 'g'));
    if v_comparator = 'contains' then
      select bool_and(
        p_document.rules_text
          like '%' || app_private.catalog_escape_like(lower(term)) || '%' escape E'\\'
      )
      into v_result
      from regexp_split_to_table(v_phrase, '\s+') as term;
    else
      v_result := p_document.rules_text
        like '%' || app_private.catalog_escape_like(v_phrase) || '%' escape E'\\';
      if v_comparator = 'doesNotContain' then v_result := not v_result; end if;
    end if;
    return coalesce(v_result, false);
  elsif v_field = 'releasedAt' then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    return (v_min is null or p_document.released_at >=
      (to_timestamp(v_min / 1000) at time zone 'UTC')::date)
      and (v_max is null or p_document.released_at <=
      (to_timestamp(v_max / 1000) at time zone 'UTC')::date);
  elsif v_field = 'digital' then
    v_result := p_document.digital = (v_value #>> '{}')::boolean;
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  elsif v_field = 'defaultObject' then
    v_result := p_document.is_default_browse = (v_value #>> '{}')::boolean;
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  else
    return false;
  end if;

  if v_field in ('cardColor', 'colorIdentity') and 'c' = any(v_selected) then
    v_selected := array_remove(v_selected, 'c');
    if v_comparator in ('is', 'any') then
      return cardinality(v_actual) = 0 or v_actual && v_selected;
    elsif v_comparator in ('all', 'exactly') then
      return cardinality(v_selected) = 0 and cardinality(v_actual) = 0;
    elsif v_comparator in ('isNot', 'excludes') then
      return cardinality(v_actual) > 0 and not (v_actual && v_selected);
    end if;
  end if;

  return app_private.catalog_projected_array_matches(v_actual, v_comparator, v_selected);
end;
$$;

revoke all on function app_private.catalog_document_rule_matches(
  jsonb, app_private.catalog_printing_filter_documents
) from public, anon, authenticated;

create function app_private.catalog_document_filter_matches(
  p_node jsonb,
  p_document app_private.catalog_printing_filter_documents
)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_child jsonb;
  v_child_result boolean;
  v_result boolean;
begin
  if p_node ? 'children' then
    v_result := p_node ->> 'operator' = 'and';
    for v_child in select value from jsonb_array_elements(p_node -> 'children') loop
      v_child_result := app_private.catalog_document_filter_matches(v_child, p_document);
      if p_node ->> 'operator' = 'and' then
        v_result := v_result and v_child_result;
        exit when not v_result;
      else
        v_result := v_result or v_child_result;
        exit when v_result;
      end if;
    end loop;
  else
    v_result := app_private.catalog_document_rule_matches(p_node, p_document);
  end if;

  if coalesce((p_node ->> 'negated')::boolean, false) then
    v_result := not v_result;
  end if;
  return v_result;
end;
$$;

revoke all on function app_private.catalog_document_filter_matches(
  jsonb, app_private.catalog_printing_filter_documents
) from public, anon, authenticated;

create or replace function app_private.catalog_refresh_filter_projections()
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  with printing_dates as (
    select
      printing.card_id,
      min(printing.released_at) filter (where printing.released_at is not null) as first_printed_at,
      max(printing.released_at) filter (where printing.released_at is not null) as latest_printed_at
    from public.catalog_printings as printing
    where printing.active and printing.card_id is not null
    group by printing.card_id
  )
  update public.catalog_cards as card
  set
    first_printed_at = card_dates.first_printed_at,
    latest_printed_at = card_dates.latest_printed_at
  from (
    select
      source_card.id as card_id,
      printing_dates.first_printed_at,
      printing_dates.latest_printed_at
    from public.catalog_cards as source_card
    left join printing_dates on printing_dates.card_id = source_card.id
  ) as card_dates
  where card_dates.card_id = card.id
    and (
      card.first_printed_at is distinct from card_dates.first_printed_at
      or card.latest_printed_at is distinct from card_dates.latest_printed_at
    );

  refresh materialized view app_private.catalog_face_filter_documents;
  refresh materialized view app_private.catalog_card_filter_documents;
  refresh materialized view app_private.catalog_printing_sort_prices;
  refresh materialized view app_private.catalog_printing_filter_documents;
end;
$$;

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
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
begin
  if jsonb_array_length(p_filters -> 'children') = 0 then
    return query
    select
      key_row.printing_id,
      key_row.sort_name,
      key_row.sort_release,
      coalesce(card.first_printed_at, key_row.sort_release),
      key_row.set_code,
      key_row.collector_number,
      card.mana_value,
      key_row.sort_price
    from app_private.catalog_search_mode_keys(
      p_query, p_game_code, null, 'en', null, null, null, null, null, null,
      p_currency, null, null, null, null, p_include_digital,
      p_include_nondefault, p_return_all_variants
    ) as key_row
    join public.catalog_printings as printing on printing.id = key_row.printing_id
    left join app_private.catalog_card_filter_documents as card
      on card.card_id = printing.card_id;
    return;
  end if;

  return query
  with constraints as materialized (
    select
      app_private.catalog_direct_positive_values(p_filters, 'set') as sets,
      app_private.catalog_direct_positive_values(p_filters, 'language') as languages,
      app_private.catalog_direct_positive_values(p_filters, 'rarity') as rarities,
      app_private.catalog_direct_positive_values(p_filters, 'finish') as finishes,
      app_private.catalog_direct_positive_values(p_filters, 'artist') as artists,
      app_private.catalog_direct_positive_values(p_filters, 'supertype') as supertypes,
      app_private.catalog_direct_positive_values(p_filters, 'cardType') as card_types,
      app_private.catalog_direct_positive_values(p_filters, 'subtype') as subtypes,
      app_private.catalog_direct_positive_values(p_filters, 'keyword') as keywords,
      app_private.catalog_filter_contains_field(p_filters, 'language') as contains_language,
      app_private.catalog_direct_positive_rule(p_filters, 'manaValue', array['between']) as mana_rule,
      app_private.catalog_direct_positive_rule(p_filters, 'power', array['between']) as power_rule,
      app_private.catalog_direct_positive_rule(p_filters, 'toughness', array['between']) as toughness_rule,
      app_private.catalog_direct_positive_rule(p_filters, 'loyalty', array['between']) as loyalty_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'legality', array['is', 'isNot']
      ) as legality_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'rulesText', array['contains', 'doesNotContain', 'exactPhrase']
      ) as rules_rule
  ), printing_candidates as materialized (
    select document, price.amount as candidate_sort_price
    from constraints
    join app_private.catalog_printing_filter_documents as document on true
    left join app_private.catalog_printing_sort_prices as price
      on price.printing_id = document.printing_id and price.currency = p_currency
    where document.game_code = p_game_code
      and (p_include_digital or not document.digital)
      and (p_include_nondefault or document.is_default_browse)
      and (cardinality(constraints.sets) = 0 or document.set_code = any(constraints.sets))
      and (cardinality(constraints.languages) = 0 or document.language = any(constraints.languages))
      and (cardinality(constraints.rarities) = 0 or document.rarity = any(constraints.rarities))
      and (cardinality(constraints.finishes) = 0 or document.finishes && constraints.finishes)
      and (cardinality(constraints.artists) = 0 or document.artists && constraints.artists)
      and (constraints.contains_language or document.language = 'en')
      and (cardinality(constraints.supertypes) = 0 or document.supertypes && constraints.supertypes)
      and (cardinality(constraints.card_types) = 0 or document.card_types && constraints.card_types)
      and (cardinality(constraints.subtypes) = 0 or document.subtypes && constraints.subtypes)
      and (cardinality(constraints.keywords) = 0 or document.keywords && constraints.keywords)
      and (
        constraints.mana_rule is null
        or (
          nullif(constraints.mana_rule -> 'value' ->> 'min', '') is null
          or document.mana_value >= (constraints.mana_rule -> 'value' ->> 'min')::numeric
        ) and (
          nullif(constraints.mana_rule -> 'value' ->> 'max', '') is null
          or document.mana_value <= (constraints.mana_rule -> 'value' ->> 'max')::numeric
        )
      )
      and (
        constraints.power_rule is null
        or exists (
          select 1 from unnest(document.power_values) as value
          where (nullif(constraints.power_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.power_rule -> 'value' ->> 'min')::numeric)
            and (nullif(constraints.power_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.power_rule -> 'value' ->> 'max')::numeric)
        )
        or coalesce((constraints.power_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and document.has_variable_power
      )
      and (
        constraints.toughness_rule is null
        or exists (
          select 1 from unnest(document.toughness_values) as value
          where (nullif(constraints.toughness_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.toughness_rule -> 'value' ->> 'min')::numeric)
            and (nullif(constraints.toughness_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.toughness_rule -> 'value' ->> 'max')::numeric)
        )
        or coalesce((constraints.toughness_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and document.has_variable_toughness
      )
      and (
        constraints.loyalty_rule is null
        or exists (
          select 1 from unnest(document.loyalty_values) as value
          where (nullif(constraints.loyalty_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.loyalty_rule -> 'value' ->> 'min')::numeric)
            and (nullif(constraints.loyalty_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.loyalty_rule -> 'value' ->> 'max')::numeric)
        )
        or coalesce((constraints.loyalty_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and document.has_variable_loyalty
      )
      and (
        constraints.legality_rule is null
        or (
          case constraints.legality_rule -> 'value' ->> 'state'
            when 'legal' then document.legal_formats
            when 'restricted' then document.restricted_formats
            when 'banned' then document.banned_formats
            else document.not_legal_formats
          end @> array(
            select lower(value)
            from jsonb_array_elements_text(
              constraints.legality_rule -> 'value' -> 'formats'
            ) as value
          )
        ) <> (constraints.legality_rule ->> 'comparator' = 'isNot')
      )
      and (
        constraints.rules_rule is null
        or case constraints.rules_rule ->> 'comparator'
          when 'contains' then not exists (
            select 1
            from regexp_split_to_table(
              lower(regexp_replace(constraints.rules_rule -> 'value' #>> '{}', '\s+', ' ', 'g')),
              '\s+'
            ) as term
            where document.rules_text
              not like '%' || app_private.catalog_escape_like(term) || '%' escape E'\\'
          )
          when 'doesNotContain' then document.rules_text
            not like '%' || app_private.catalog_escape_like(
              lower(regexp_replace(constraints.rules_rule -> 'value' #>> '{}', '\s+', ' ', 'g'))
            ) || '%' escape E'\\'
          else document.rules_text like '%' || app_private.catalog_escape_like(
            lower(regexp_replace(constraints.rules_rule -> 'value' #>> '{}', '\s+', ' ', 'g'))
          ) || '%' escape E'\\'
        end
      )
      and (
        p_query is null or document.printing_id in (
          select match.printing_id
          from app_private.catalog_query_matching_printings(p_query) as match
        )
      )
  ), eligible as materialized (
    select
      (candidate.document).printing_id as eligible_printing_id,
      (candidate.document).sort_name as eligible_sort_name,
      (candidate.document).sort_release as eligible_sort_release,
      (candidate.document).sort_first_release as eligible_first_release,
      (candidate.document).set_code as eligible_set_code,
      (candidate.document).collector_number as eligible_collector_number,
      (candidate.document).mana_value as eligible_sort_mana,
      candidate.candidate_sort_price as eligible_sort_price,
      row_number() over (
        partition by coalesce(
          (candidate.document).card_id,
          (candidate.document).printing_id
        )
        order by
          (candidate.document).is_default_browse desc,
          (candidate.document).released_at desc nulls last,
          (candidate.document).variation,
          (candidate.document).promo,
          (candidate.document).printing_id
      ) as representative_rank
    from printing_candidates as candidate
    where app_private.catalog_document_filter_matches(p_filters, candidate.document)
  )
  select
    eligible.eligible_printing_id,
    eligible.eligible_sort_name,
    eligible.eligible_sort_release,
    eligible.eligible_first_release,
    eligible.eligible_set_code,
    eligible.eligible_collector_number,
    eligible.eligible_sort_mana,
    eligible.eligible_sort_price
  from eligible
  where p_return_all_variants or eligible.representative_rank = 1;
end;
$$;

revoke all on function app_private.catalog_filter_sort_keys(
  text, jsonb, text, text, boolean, boolean, boolean
) from public, anon, authenticated;

comment on materialized view app_private.catalog_printing_filter_documents is
  'Rebuildable, flattened search projection; canonical catalog tables remain authoritative.';

notify pgrst, 'reload schema';
