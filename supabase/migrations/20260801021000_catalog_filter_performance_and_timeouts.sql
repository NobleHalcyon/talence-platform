-- Catalog filter performance hardening.
--
-- This migration is deliberately additive. It preserves every canonical
-- catalog, identity, and inventory row while adding derived projections that
-- can be rebuilt after each successful catalog promotion.

alter role authenticated set statement_timeout = '30s';

alter table public.catalog_cards
  add column first_printed_at date null,
  add column latest_printed_at date null;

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
  first_printed_at = printing_dates.first_printed_at,
  latest_printed_at = printing_dates.latest_printed_at
from printing_dates
where printing_dates.card_id = card.id;

create index catalog_cards_first_printed_idx
  on public.catalog_cards (first_printed_at, normalized_name, id);
create index catalog_cards_latest_printed_idx
  on public.catalog_cards (latest_printed_at desc, normalized_name, id);

create materialized view app_private.catalog_face_filter_documents
as
with face_base as (
  select
    face.printing_id,
    (array_agg(face.normalized_name order by face.face_index))[1] as first_normalized_name,
    lower(regexp_replace(
      coalesce(
        string_agg(face.oracle_text, E'\n' order by face.face_index)
          filter (where face.oracle_text is not null),
        ''
      ),
      '\s+',
      ' ',
      'g'
    )) as rules_text,
    coalesce(
      array_agg(face.power_numeric order by face.face_index)
        filter (where face.power_numeric is not null),
      '{}'::numeric[]
    ) as power_values,
    coalesce(
      array_agg(face.toughness_numeric order by face.face_index)
        filter (where face.toughness_numeric is not null),
      '{}'::numeric[]
    ) as toughness_values,
    coalesce(
      array_agg(face.loyalty_numeric order by face.face_index)
        filter (where face.loyalty_numeric is not null),
      '{}'::numeric[]
    ) as loyalty_values,
    bool_or(face.power is not null and face.power_numeric is null) as has_variable_power,
    bool_or(face.toughness is not null and face.toughness_numeric is null) as has_variable_toughness,
    bool_or(face.loyalty is not null and face.loyalty_numeric is null) as has_variable_loyalty
  from public.catalog_faces as face
  join public.catalog_printings as printing
    on printing.id = face.printing_id and printing.active
  group by face.printing_id
), face_attribute_values as (
  select
    face.printing_id,
    attribute.kind,
    lower(attribute_value) as attribute_value
  from public.catalog_faces as face
  join public.catalog_printings as printing
    on printing.id = face.printing_id and printing.active
  cross join lateral (
    values
      ('color'::text, face.colors),
      ('supertype'::text, face.supertypes),
      ('card_type'::text, face.card_types),
      ('subtype'::text, face.subtypes)
  ) as attribute(kind, values)
  cross join lateral unnest(attribute.values) as attribute_value
), face_attributes as (
  select
    printing_id,
    coalesce(
      array_agg(distinct attribute_value order by attribute_value)
        filter (where kind = 'color'),
      '{}'::text[]
    ) as colors,
    coalesce(
      array_agg(distinct attribute_value order by attribute_value)
        filter (where kind = 'supertype'),
      '{}'::text[]
    ) as supertypes,
    coalesce(
      array_agg(distinct attribute_value order by attribute_value)
        filter (where kind = 'card_type'),
      '{}'::text[]
    ) as card_types,
    coalesce(
      array_agg(distinct attribute_value order by attribute_value)
        filter (where kind = 'subtype'),
      '{}'::text[]
    ) as subtypes
  from face_attribute_values
  group by printing_id
)
select
  face_base.printing_id,
  face_base.first_normalized_name,
  face_base.rules_text,
  coalesce(face_attributes.colors, '{}'::text[]) as colors,
  coalesce(face_attributes.supertypes, '{}'::text[]) as supertypes,
  coalesce(face_attributes.card_types, '{}'::text[]) as card_types,
  coalesce(face_attributes.subtypes, '{}'::text[]) as subtypes,
  face_base.power_values,
  face_base.toughness_values,
  face_base.loyalty_values,
  face_base.has_variable_power,
  face_base.has_variable_toughness,
  face_base.has_variable_loyalty
from face_base
left join face_attributes using (printing_id);

create unique index catalog_face_filter_documents_printing_idx
  on app_private.catalog_face_filter_documents (printing_id);
create index catalog_face_filter_documents_colors_idx
  on app_private.catalog_face_filter_documents using gin (colors);
create index catalog_face_filter_documents_supertypes_idx
  on app_private.catalog_face_filter_documents using gin (supertypes);
create index catalog_face_filter_documents_card_types_idx
  on app_private.catalog_face_filter_documents using gin (card_types);
create index catalog_face_filter_documents_subtypes_idx
  on app_private.catalog_face_filter_documents using gin (subtypes);

create materialized view app_private.catalog_card_filter_documents
as
with legalities as (
  select
    legality.card_id,
    coalesce(
      array_agg(legality.format_code order by legality.format_code)
        filter (where legality.legality = 'legal'),
      '{}'::text[]
    ) as legal_formats,
    coalesce(
      array_agg(legality.format_code order by legality.format_code)
        filter (where legality.legality = 'restricted'),
      '{}'::text[]
    ) as restricted_formats,
    coalesce(
      array_agg(legality.format_code order by legality.format_code)
        filter (where legality.legality = 'banned'),
      '{}'::text[]
    ) as banned_formats,
    coalesce(
      array_agg(legality.format_code order by legality.format_code)
        filter (where legality.legality = 'not_legal'),
      '{}'::text[]
    ) as not_legal_formats
  from public.catalog_legalities as legality
  group by legality.card_id
)
select
  card.id as card_id,
  card.game_id,
  card.normalized_name,
  card.mana_value,
  lower(regexp_replace(coalesce(card.oracle_text, ''), '\s+', ' ', 'g')) as rules_text,
  array(select lower(value) from unnest(card.colors) as value order by lower(value)) as colors,
  array(select lower(value) from unnest(card.color_identity) as value order by lower(value)) as color_identity,
  array(select lower(value) from unnest(card.supertypes) as value order by lower(value)) as supertypes,
  array(select lower(value) from unnest(card.card_types) as value order by lower(value)) as card_types,
  array(select lower(value) from unnest(card.subtypes) as value order by lower(value)) as subtypes,
  array(select lower(value) from unnest(card.keywords) as value order by lower(value)) as keywords,
  coalesce(legalities.legal_formats, '{}'::text[]) as legal_formats,
  coalesce(legalities.restricted_formats, '{}'::text[]) as restricted_formats,
  coalesce(legalities.banned_formats, '{}'::text[]) as banned_formats,
  coalesce(legalities.not_legal_formats, '{}'::text[]) as not_legal_formats,
  card.first_printed_at,
  card.latest_printed_at
from public.catalog_cards as card
left join legalities on legalities.card_id = card.id
where card.active;

create unique index catalog_card_filter_documents_card_idx
  on app_private.catalog_card_filter_documents (card_id);
create index catalog_card_filter_documents_mana_idx
  on app_private.catalog_card_filter_documents (mana_value, normalized_name, card_id);
create index catalog_card_filter_documents_colors_idx
  on app_private.catalog_card_filter_documents using gin (colors);
create index catalog_card_filter_documents_identity_idx
  on app_private.catalog_card_filter_documents using gin (color_identity);
create index catalog_card_filter_documents_supertypes_idx
  on app_private.catalog_card_filter_documents using gin (supertypes);
create index catalog_card_filter_documents_card_types_idx
  on app_private.catalog_card_filter_documents using gin (card_types);
create index catalog_card_filter_documents_subtypes_idx
  on app_private.catalog_card_filter_documents using gin (subtypes);
create index catalog_card_filter_documents_keywords_idx
  on app_private.catalog_card_filter_documents using gin (keywords);

create materialized view app_private.catalog_printing_sort_prices
as
select
  price.printing_id,
  price.currency,
  min(price.amount) as amount
from public.current_prices as price
join public.catalog_printings as printing
  on printing.id = price.printing_id and printing.active
group by price.printing_id, price.currency;

create unique index catalog_printing_sort_prices_key
  on app_private.catalog_printing_sort_prices (printing_id, currency);
create index catalog_printing_sort_prices_amount_idx
  on app_private.catalog_printing_sort_prices (currency, amount, printing_id);

create table app_private.catalog_filter_count_cache (
  scope_hash text primary key,
  catalog_version text null,
  search_index_version text null,
  total_count bigint not null,
  computed_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  constraint catalog_filter_count_cache_scope_shape check (
    scope_hash ~ '^[a-f0-9]{64}$'
  ),
  constraint catalog_filter_count_cache_count_nonnegative check (total_count >= 0),
  constraint catalog_filter_count_cache_expiry_order check (expires_at > computed_at)
);

revoke all privileges on table app_private.catalog_face_filter_documents,
  app_private.catalog_card_filter_documents,
  app_private.catalog_printing_sort_prices,
  app_private.catalog_filter_count_cache
from public, anon, authenticated, service_role;

create function app_private.catalog_refresh_filter_projections()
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
    first_printed_at = printing_dates.first_printed_at,
    latest_printed_at = printing_dates.latest_printed_at
  from (
    select
      card_date.id as card_id,
      printing_dates.first_printed_at,
      printing_dates.latest_printed_at
    from public.catalog_cards as card_date
    left join printing_dates on printing_dates.card_id = card_date.id
  ) as printing_dates
  where printing_dates.card_id = card.id
    and (
      card.first_printed_at is distinct from printing_dates.first_printed_at
      or card.latest_printed_at is distinct from printing_dates.latest_printed_at
    );

  refresh materialized view app_private.catalog_face_filter_documents;
  refresh materialized view app_private.catalog_card_filter_documents;
  refresh materialized view app_private.catalog_printing_sort_prices;
end;
$$;

revoke all on function app_private.catalog_refresh_filter_projections()
  from public, anon, authenticated, service_role;

create function app_private.catalog_refresh_filter_projections_after_promotion()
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
  end if;
  return new;
end;
$$;

revoke all on function app_private.catalog_refresh_filter_projections_after_promotion()
  from public, anon, authenticated, service_role;

create trigger catalog_state_refresh_filter_projections
after update of active_catalog_version, current_search_index_version
on public.catalog_state
for each row execute function app_private.catalog_refresh_filter_projections_after_promotion();

create function app_private.catalog_projected_array_matches(
  p_actual text[],
  p_comparator text,
  p_selected text[]
)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select case p_comparator
    when 'is' then coalesce(p_actual, '{}'::text[]) && p_selected
    when 'any' then coalesce(p_actual, '{}'::text[]) && p_selected
    when 'isNot' then not (coalesce(p_actual, '{}'::text[]) && p_selected)
    when 'excludes' then not (coalesce(p_actual, '{}'::text[]) && p_selected)
    when 'all' then coalesce(p_actual, '{}'::text[]) @> p_selected
    when 'exactly' then coalesce(p_actual, '{}'::text[]) @> p_selected
      and p_selected @> coalesce(p_actual, '{}'::text[])
    else false
  end
$$;

revoke all on function app_private.catalog_projected_array_matches(text[], text, text[])
  from public, anon, authenticated;

create function app_private.catalog_projected_rule_matches(
  p_rule jsonb,
  p_printing public.catalog_printings,
  p_card app_private.catalog_card_filter_documents,
  p_face app_private.catalog_face_filter_documents,
  p_set_code text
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
    v_actual := array[lower(p_set_code)];
  elsif v_field = 'language' then
    v_actual := array[lower(p_printing.language)];
  elsif v_field = 'rarity' then
    v_actual := case when p_printing.rarity is null
      then '{}'::text[] else array[lower(p_printing.rarity)] end;
  elsif v_field = 'finish' then
    v_actual := array(
      select lower(value::text)
      from unnest(p_printing.finishes) as value
      order by lower(value::text)
    );
  elsif v_field = 'artist' then
    v_actual := array(
      select lower(value)
      from unnest(p_printing.artists) as value
      order by lower(value)
    );
  elsif v_field = 'cardColor' then
    v_actual := case
      when p_card.card_id is not null and cardinality(p_card.colors) > 0 then p_card.colors
      else coalesce(p_face.colors, '{}'::text[])
    end;
  elsif v_field = 'colorIdentity' then
    v_actual := case
      when p_card.card_id is not null then p_card.color_identity
      else array(
        select lower(value) from unnest(p_printing.color_identity) as value order by lower(value)
      )
    end;
  elsif v_field in ('supertype', 'cardType', 'subtype') then
    v_actual := case v_field
      when 'supertype' then case
        when p_card.card_id is not null and cardinality(p_card.supertypes) > 0
          then p_card.supertypes else coalesce(p_face.supertypes, '{}'::text[]) end
      when 'cardType' then case
        when p_card.card_id is not null and cardinality(p_card.card_types) > 0
          then p_card.card_types else coalesce(p_face.card_types, '{}'::text[]) end
      else case
        when p_card.card_id is not null and cardinality(p_card.subtypes) > 0
          then p_card.subtypes else coalesce(p_face.subtypes, '{}'::text[]) end
    end;
  elsif v_field = 'keyword' then
    v_actual := coalesce(p_card.keywords, '{}'::text[]);
  elsif v_field = 'manaValue' then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    return p_card.card_id is not null
      and (v_min is null or p_card.mana_value >= v_min)
      and (v_max is null or p_card.mana_value <= v_max);
  elsif v_field in ('power', 'toughness', 'loyalty') then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    v_include_variable := coalesce((v_value ->> 'includeVariable')::boolean, false);
    if v_field = 'power' then
      v_numeric_values := coalesce(p_face.power_values, '{}'::numeric[]);
      v_has_variable := coalesce(p_face.has_variable_power, false);
    elsif v_field = 'toughness' then
      v_numeric_values := coalesce(p_face.toughness_values, '{}'::numeric[]);
      v_has_variable := coalesce(p_face.has_variable_toughness, false);
    else
      v_numeric_values := coalesce(p_face.loyalty_values, '{}'::numeric[]);
      v_has_variable := coalesce(p_face.has_variable_loyalty, false);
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
      when 'legal' then coalesce(p_card.legal_formats, '{}'::text[])
      when 'restricted' then coalesce(p_card.restricted_formats, '{}'::text[])
      when 'banned' then coalesce(p_card.banned_formats, '{}'::text[])
      else coalesce(p_card.not_legal_formats, '{}'::text[])
    end;
    v_result := v_actual @> v_selected;
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  elsif v_field = 'rulesText' then
    v_phrase := lower(regexp_replace(v_value #>> '{}', '\s+', ' ', 'g'));
    if v_comparator = 'contains' then
      select bool_and(
        coalesce(nullif(p_card.rules_text, ''), p_face.rules_text, '')
          like '%' || app_private.catalog_escape_like(lower(term)) || '%' escape E'\\'
      )
      into v_result
      from regexp_split_to_table(v_phrase, '\s+') as term;
    else
      v_result := coalesce(nullif(p_card.rules_text, ''), p_face.rules_text, '')
        like '%' || app_private.catalog_escape_like(v_phrase) || '%' escape E'\\';
      if v_comparator = 'doesNotContain' then v_result := not v_result; end if;
    end if;
    return coalesce(v_result, false);
  elsif v_field = 'releasedAt' then
    v_min := nullif(v_value ->> 'min', '')::numeric;
    v_max := nullif(v_value ->> 'max', '')::numeric;
    return (v_min is null or p_printing.released_at >=
      (to_timestamp(v_min / 1000) at time zone 'UTC')::date)
      and (v_max is null or p_printing.released_at <=
      (to_timestamp(v_max / 1000) at time zone 'UTC')::date);
  elsif v_field = 'digital' then
    v_result := p_printing.digital = (v_value #>> '{}')::boolean;
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  elsif v_field = 'defaultObject' then
    v_result := p_printing.is_default_browse = (v_value #>> '{}')::boolean;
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

revoke all on function app_private.catalog_projected_rule_matches(
  jsonb,
  public.catalog_printings,
  app_private.catalog_card_filter_documents,
  app_private.catalog_face_filter_documents,
  text
) from public, anon, authenticated;

create function app_private.catalog_projected_filter_matches(
  p_node jsonb,
  p_printing public.catalog_printings,
  p_card app_private.catalog_card_filter_documents,
  p_face app_private.catalog_face_filter_documents,
  p_set_code text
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
      v_child_result := app_private.catalog_projected_filter_matches(
        v_child, p_printing, p_card, p_face, p_set_code
      );
      if p_node ->> 'operator' = 'and' then
        v_result := v_result and v_child_result;
        exit when not v_result;
      else
        v_result := v_result or v_child_result;
        exit when v_result;
      end if;
    end loop;
  else
    v_result := app_private.catalog_projected_rule_matches(
      p_node, p_printing, p_card, p_face, p_set_code
    );
  end if;

  if coalesce((p_node ->> 'negated')::boolean, false) then
    v_result := not v_result;
  end if;

  return v_result;
end;
$$;

revoke all on function app_private.catalog_projected_filter_matches(
  jsonb,
  public.catalog_printings,
  app_private.catalog_card_filter_documents,
  app_private.catalog_face_filter_documents,
  text
) from public, anon, authenticated;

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
      app_private.catalog_filter_contains_field(p_filters, 'language') as contains_language
  ), printing_candidates as materialized (
    select printing, catalog_set.code as candidate_set_code
    from constraints
    join public.catalog_printings as printing on true
    join public.catalog_sets as catalog_set
      on catalog_set.id = printing.set_id and catalog_set.active
    join public.games as game on game.id = printing.game_id and game.active
    where printing.active
      and game.code = p_game_code
      and (p_include_digital or not printing.digital)
      and (p_include_nondefault or printing.is_default_browse)
      and (cardinality(constraints.sets) = 0 or catalog_set.code = any(constraints.sets))
      and (cardinality(constraints.languages) = 0 or printing.language = any(constraints.languages))
      and (cardinality(constraints.rarities) = 0 or printing.rarity = any(constraints.rarities))
      and (cardinality(constraints.finishes) = 0 or printing.finishes::text[] && constraints.finishes)
      and (constraints.contains_language or printing.language = 'en')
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
        card.normalized_name,
        (candidate.printing).normalized_name,
        face.first_normalized_name
      ) as eligible_sort_name,
      coalesce((candidate.printing).released_at, date '0001-01-01') as eligible_sort_release,
      coalesce(
        card.first_printed_at,
        (candidate.printing).released_at,
        date '0001-01-01'
      ) as eligible_first_release,
      candidate.candidate_set_code as eligible_set_code,
      (candidate.printing).collector_number as eligible_collector_number,
      card.mana_value as eligible_sort_mana,
      price.amount as eligible_sort_price,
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
    left join app_private.catalog_card_filter_documents as card
      on card.card_id = (candidate.printing).card_id
    left join app_private.catalog_face_filter_documents as face
      on face.printing_id = (candidate.printing).id
    left join app_private.catalog_printing_sort_prices as price
      on price.printing_id = (candidate.printing).id and price.currency = p_currency
    where ((candidate.printing).card_id is null or card.card_id is not null)
      and app_private.catalog_projected_filter_matches(
        p_filters,
        candidate.printing,
        card,
        face,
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
volatile
security definer
set search_path = pg_catalog
as $$
declare
  v_query text := nullif(btrim(p_query), '');
  v_game_code text := lower(nullif(btrim(p_game_code), ''));
  v_sort text := lower(nullif(btrim(p_sort), ''));
  v_currency text;
  v_scope text;
  v_count_scope text;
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
  v_cached_total bigint;
  v_total_count bigint;
  v_page_rows jsonb := '[]'::jsonb;
  v_items jsonb := '[]'::jsonb;
  v_has_more boolean := false;
  v_page_row jsonb;
  v_last_row jsonb;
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
  then
    raise exception using errcode = '22023', message = 'talence_catalog_filter_invalid';
  end if;

  v_currency := app_private.current_catalog_currency(p_currency);
  select active_catalog_version, current_search_index_version
  into v_catalog_version, v_search_index_version
  from public.catalog_state where singleton_id = 1;

  v_scope := encode(extensions.digest(jsonb_build_object(
    'query', v_query, 'filters', p_filters, 'game', v_game_code, 'currency', v_currency,
    'digital', p_include_digital, 'nondefault', p_include_nondefault,
    'variants', p_return_all_variants, 'sort', v_sort,
    'catalog', v_catalog_version, 'search', v_search_index_version
  )::text, 'sha256'), 'hex');
  v_count_scope := encode(extensions.digest(jsonb_build_object(
    'query', v_query, 'filters', p_filters, 'game', v_game_code,
    'digital', p_include_digital, 'nondefault', p_include_nondefault,
    'variants', p_return_all_variants,
    'catalog', v_catalog_version, 'search', v_search_index_version
  )::text, 'sha256'), 'hex');

  if p_after is not null then
    v_cursor := app_private.catalog_decode_cursor(p_after);
    begin
      v_cursor_id := (v_cursor ->> 'id')::uuid;
      v_cursor_name := v_cursor ->> 'name';
      v_cursor_release := (v_cursor ->> 'release')::date;
      v_cursor_first_release := (v_cursor ->> 'first_release')::date;
      v_cursor_set := v_cursor ->> 'set';
      v_cursor_collector := v_cursor ->> 'collector';
      v_cursor_mana := nullif(v_cursor ->> 'mana', '')::numeric;
      v_cursor_price := nullif(v_cursor ->> 'price', '')::numeric;
    exception when others then
      raise exception using errcode = '22023', message = 'talence_catalog_cursor_invalid';
    end;
    if v_cursor ->> 'v' <> '4'
      or v_cursor ->> 'scope' is distinct from v_scope
      or v_cursor_name is null
      or v_cursor_release is null
      or v_cursor_first_release is null
      or v_cursor_set is null
      or v_cursor_collector is null
    then
      raise exception using errcode = '22023', message = 'talence_catalog_cursor_invalid';
    end if;
  end if;

  select cache.total_count
  into v_cached_total
  from app_private.catalog_filter_count_cache as cache
  where cache.scope_hash = v_count_scope
    and cache.expires_at > statement_timestamp();

  with keys as materialized (
    select key_row.*
    from app_private.catalog_filter_sort_keys(
      v_query, p_filters, v_game_code, v_currency, p_include_digital,
      p_include_nondefault, p_return_all_variants
    ) as key_row
  ), stats as materialized (
    select coalesce(v_cached_total, (select count(*) from keys))::bigint as total_count
  ), page as materialized (
    select
      key_row.*,
      row_number() over (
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
      ) as page_ordinal
    from keys as key_row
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
  )
  select
    stats.total_count,
    coalesce(
      jsonb_agg(to_jsonb(page) order by page.page_ordinal)
        filter (where page.printing_id is not null and page.page_ordinal <= p_limit),
      '[]'::jsonb
    ),
    count(page.printing_id) > p_limit
  into v_total_count, v_page_rows, v_has_more
  from stats
  left join page on true
  group by stats.total_count;

  if v_cached_total is null then
    insert into app_private.catalog_filter_count_cache (
      scope_hash,
      catalog_version,
      search_index_version,
      total_count,
      computed_at,
      expires_at
    ) values (
      v_count_scope,
      v_catalog_version,
      v_search_index_version,
      v_total_count,
      statement_timestamp(),
      statement_timestamp() + interval '5 minutes'
    )
    on conflict (scope_hash) do update
    set
      catalog_version = excluded.catalog_version,
      search_index_version = excluded.search_index_version,
      total_count = excluded.total_count,
      computed_at = excluded.computed_at,
      expires_at = excluded.expires_at;
  end if;

  for v_page_row in select value from jsonb_array_elements(v_page_rows) loop
    v_items := v_items || jsonb_build_array(
      app_private.catalog_printing_to_json(
        (v_page_row ->> 'printing_id')::uuid,
        v_currency,
        null
      )
    );
  end loop;

  if jsonb_array_length(v_page_rows) > 0 then
    v_last_row := v_page_rows -> (jsonb_array_length(v_page_rows) - 1);
  end if;

  return jsonb_build_object(
    'items', v_items,
    'total_count', v_total_count,
    'result_count', jsonb_array_length(v_items),
    'next_cursor', case when v_has_more then app_private.catalog_encode_cursor(
      jsonb_build_object(
        'v', 4,
        'scope', v_scope,
        'id', v_last_row ->> 'printing_id',
        'name', v_last_row ->> 'sort_name',
        'release', v_last_row ->> 'sort_release',
        'first_release', v_last_row ->> 'sort_first_release',
        'set', v_last_row ->> 'set_code',
        'collector', v_last_row ->> 'collector_number',
        'mana', v_last_row -> 'sort_mana',
        'price', v_last_row -> 'sort_price'
      )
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

comment on column public.catalog_cards.first_printed_at is
  'Derived earliest active printing date, refreshed after successful catalog promotion.';
comment on table app_private.catalog_filter_count_cache is
  'Short-lived exact catalog counts keyed by normalized filter scope and catalog version.';
comment on function public.catalog_filter_search(
  text, jsonb, text, text, boolean, boolean, boolean, text, text, integer
) is
  'Admitted-user catalog filter search with projected rule evaluation, one key materialization, exact-count caching, and v4 self-contained cursors.';

notify pgrst, 'reload config';
