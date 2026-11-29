-- Push common, direct AND filters into the candidate scan before evaluating
-- the complete AND/OR/NOT tree. The recursive evaluator remains the final
-- correctness gate; these predicates only remove rows that cannot match.

create function app_private.catalog_direct_positive_rule(
  p_filters jsonb,
  p_field text,
  p_comparators text[]
)
returns jsonb
language sql
immutable
set search_path = pg_catalog
as $$
  select child
  from jsonb_array_elements(
    case
      when p_filters ->> 'operator' = 'and'
        and not coalesce((p_filters ->> 'negated')::boolean, false)
      then p_filters -> 'children'
      else '[]'::jsonb
    end
  ) as children(child)
  where child ? 'field'
    and child ->> 'field' = p_field
    and child ->> 'comparator' = any(p_comparators)
    and not coalesce((child ->> 'negated')::boolean, false)
  order by child ->> 'id'
  limit 1
$$;

revoke all on function app_private.catalog_direct_positive_rule(jsonb, text, text[])
  from public, anon, authenticated;

create index catalog_filter_count_cache_expiry_idx
  on app_private.catalog_filter_count_cache (expires_at);

create or replace function app_private.catalog_refresh_filter_projections_after_promotion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if old.active_catalog_version is distinct from new.active_catalog_version
    or old.current_search_index_version is distinct from new.current_search_index_version
  then
    perform app_private.catalog_refresh_filter_projections();
    delete from app_private.catalog_filter_count_cache
    where catalog_version is distinct from new.active_catalog_version
      or search_index_version is distinct from new.current_search_index_version;
  end if;
  return new;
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
      app_private.catalog_direct_positive_rule(
        p_filters, 'manaValue', array['between']
      ) as mana_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'power', array['between']
      ) as power_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'toughness', array['between']
      ) as toughness_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'loyalty', array['between']
      ) as loyalty_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'legality', array['is', 'isNot']
      ) as legality_rule,
      app_private.catalog_direct_positive_rule(
        p_filters, 'rulesText', array['contains', 'doesNotContain', 'exactPhrase']
      ) as rules_rule
  ), printing_candidates as materialized (
    select
      printing,
      catalog_set.code as candidate_set_code,
      card,
      face,
      price.amount as candidate_sort_price
    from constraints
    join public.catalog_printings as printing on true
    join public.catalog_sets as catalog_set
      on catalog_set.id = printing.set_id and catalog_set.active
    join public.games as game on game.id = printing.game_id and game.active
    left join app_private.catalog_card_filter_documents as card
      on card.card_id = printing.card_id
    left join app_private.catalog_face_filter_documents as face
      on face.printing_id = printing.id
    left join app_private.catalog_printing_sort_prices as price
      on price.printing_id = printing.id and price.currency = p_currency
    where printing.active
      and game.code = p_game_code
      and (p_include_digital or not printing.digital)
      and (p_include_nondefault or printing.is_default_browse)
      and (cardinality(constraints.sets) = 0 or catalog_set.code = any(constraints.sets))
      and (cardinality(constraints.languages) = 0 or printing.language = any(constraints.languages))
      and (cardinality(constraints.rarities) = 0 or printing.rarity = any(constraints.rarities))
      and (cardinality(constraints.finishes) = 0 or printing.finishes::text[] && constraints.finishes)
      and (
        cardinality(constraints.artists) = 0
        or exists (
          select 1 from unnest(printing.artists) as artist
          where lower(artist) = any(constraints.artists)
        )
      )
      and (constraints.contains_language or printing.language = 'en')
      and (printing.card_id is null or card.card_id is not null)
      and (
        cardinality(constraints.supertypes) = 0
        or card.supertypes && constraints.supertypes
        or cardinality(card.supertypes) = 0 and face.supertypes && constraints.supertypes
      )
      and (
        cardinality(constraints.card_types) = 0
        or card.card_types && constraints.card_types
        or cardinality(card.card_types) = 0 and face.card_types && constraints.card_types
      )
      and (
        cardinality(constraints.subtypes) = 0
        or card.subtypes && constraints.subtypes
        or cardinality(card.subtypes) = 0 and face.subtypes && constraints.subtypes
      )
      and (cardinality(constraints.keywords) = 0 or card.keywords && constraints.keywords)
      and (
        constraints.mana_rule is null
        or (
          nullif(constraints.mana_rule -> 'value' ->> 'min', '') is null
          or card.mana_value >= (constraints.mana_rule -> 'value' ->> 'min')::numeric
        ) and (
          nullif(constraints.mana_rule -> 'value' ->> 'max', '') is null
          or card.mana_value <= (constraints.mana_rule -> 'value' ->> 'max')::numeric
        )
      )
      and (
        constraints.power_rule is null
        or exists (
          select 1 from unnest(coalesce(face.power_values, '{}'::numeric[])) as value
          where (
            nullif(constraints.power_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.power_rule -> 'value' ->> 'min')::numeric
          ) and (
            nullif(constraints.power_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.power_rule -> 'value' ->> 'max')::numeric
          )
        )
        or coalesce((constraints.power_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and coalesce(face.has_variable_power, false)
      )
      and (
        constraints.toughness_rule is null
        or exists (
          select 1 from unnest(coalesce(face.toughness_values, '{}'::numeric[])) as value
          where (
            nullif(constraints.toughness_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.toughness_rule -> 'value' ->> 'min')::numeric
          ) and (
            nullif(constraints.toughness_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.toughness_rule -> 'value' ->> 'max')::numeric
          )
        )
        or coalesce((constraints.toughness_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and coalesce(face.has_variable_toughness, false)
      )
      and (
        constraints.loyalty_rule is null
        or exists (
          select 1 from unnest(coalesce(face.loyalty_values, '{}'::numeric[])) as value
          where (
            nullif(constraints.loyalty_rule -> 'value' ->> 'min', '') is null
            or value >= (constraints.loyalty_rule -> 'value' ->> 'min')::numeric
          ) and (
            nullif(constraints.loyalty_rule -> 'value' ->> 'max', '') is null
            or value <= (constraints.loyalty_rule -> 'value' ->> 'max')::numeric
          )
        )
        or coalesce((constraints.loyalty_rule -> 'value' ->> 'includeVariable')::boolean, false)
          and coalesce(face.has_variable_loyalty, false)
      )
      and (
        constraints.legality_rule is null
        or case constraints.legality_rule -> 'value' ->> 'state'
          when 'legal' then card.legal_formats
          when 'restricted' then card.restricted_formats
          when 'banned' then card.banned_formats
          else card.not_legal_formats
        end @> array(
          select lower(value)
          from jsonb_array_elements_text(constraints.legality_rule -> 'value' -> 'formats') as value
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
            where coalesce(nullif(card.rules_text, ''), face.rules_text, '')
              not like '%' || app_private.catalog_escape_like(term) || '%' escape E'\\'
          )
          when 'doesNotContain' then coalesce(nullif(card.rules_text, ''), face.rules_text, '')
            not like '%' || app_private.catalog_escape_like(
              lower(regexp_replace(constraints.rules_rule -> 'value' #>> '{}', '\s+', ' ', 'g'))
            ) || '%' escape E'\\'
          else coalesce(nullif(card.rules_text, ''), face.rules_text, '')
            like '%' || app_private.catalog_escape_like(
              lower(regexp_replace(constraints.rules_rule -> 'value' #>> '{}', '\s+', ' ', 'g'))
            ) || '%' escape E'\\'
        end
      )
      and (
        p_query is null or printing.id in (
          select match.printing_id
          from app_private.catalog_query_matching_printings(p_query) as match
        )
      )
  ), eligible as materialized (
    select
      (candidate.printing).id as eligible_printing_id,
      coalesce(
        (candidate.card).normalized_name,
        (candidate.printing).normalized_name,
        (candidate.face).first_normalized_name
      ) as eligible_sort_name,
      coalesce((candidate.printing).released_at, date '0001-01-01') as eligible_sort_release,
      coalesce(
        (candidate.card).first_printed_at,
        (candidate.printing).released_at,
        date '0001-01-01'
      ) as eligible_first_release,
      candidate.candidate_set_code as eligible_set_code,
      (candidate.printing).collector_number as eligible_collector_number,
      (candidate.card).mana_value as eligible_sort_mana,
      candidate.candidate_sort_price as eligible_sort_price,
      row_number() over (
        partition by coalesce((candidate.printing).card_id, (candidate.printing).id)
        order by
          (candidate.printing).is_default_browse desc,
          (candidate.printing).released_at desc nulls last,
          (candidate.printing).variation,
          (candidate.printing).promo,
          (candidate.printing).id
      ) as representative_rank
    from printing_candidates as candidate
    where app_private.catalog_projected_filter_matches(
      p_filters,
      candidate.printing,
      candidate.card,
      candidate.face,
      candidate.candidate_set_code
    )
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

comment on function app_private.catalog_filter_sort_keys(
  text, jsonb, text, text, boolean, boolean, boolean
) is
  'Builds catalog sort keys from projected documents, with safe direct-AND candidate pruning before complete logic-tree evaluation.';

notify pgrst, 'reload schema';
