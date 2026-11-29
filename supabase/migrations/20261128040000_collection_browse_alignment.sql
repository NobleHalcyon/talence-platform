-- Collection search shares Catalog's name, rules, type, set, prefix and multiword matcher.
-- Authorization stays in the existing public workspace-scoped RPCs; no new grants.
create or replace function app_private.collection_filtered_valued_rows(
  p_collection_id uuid,
  p_currency text,
  p_query text,
  p_filters jsonb
)
returns table (
  printing_id uuid, card_id uuid, set_id uuid, set_code text, set_name text,
  display_name text, normalized_name text, colors text[], color_identity text[],
  rarity text, finish public.card_finish, condition public.card_condition,
  quantity integer, last_transaction_id uuid, updated_at timestamptz,
  price_provider text, price_currency text, price_amount numeric,
  price_observed_at timestamptz, price_ingested_at timestamptz,
  price_stale_after timestamptz, price_is_stale boolean
)
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select row.*
  from app_private.collection_inventory_valued_rows(p_collection_id, p_currency) as row
  where (p_query is null or row.printing_id in (
    select matched.printing_id from app_private.catalog_query_matching_printings(p_query) as matched
  ))
    and app_private.catalog_filter_matches(
      p_filters, row.printing_id, row.card_id, row.finish, row.condition, row.quantity
    )
$$;


create or replace function app_private.catalog_filter_rule_matches(
  p_rule jsonb,
  p_printing_id uuid,
  p_card_id uuid,
  p_owned_finish public.card_finish default null,
  p_condition public.card_condition default null,
  p_quantity integer default null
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
  v_selected text[];
  v_actual text[];
  v_value jsonb := p_rule -> 'value';
  v_result boolean;
  v_document app_private.catalog_printing_filter_documents;
begin
  -- Catalog and collection metadata filters use the same indexed document evaluator.
  -- Ownership fields must still be evaluated against the exact balance row.
  if v_field not in ('finish', 'condition', 'ownedQuantity') then
    select document.* into v_document
    from app_private.catalog_printing_filter_documents as document
    where document.printing_id = p_printing_id;
    if found then return app_private.catalog_document_rule_matches(p_rule, v_document); end if;
  end if;
  -- New imports can precede projection refresh; retain the canonical-row fallback.
  if v_field in ('cardColor', 'colorIdentity') then
    select array_agg(upper(value) order by upper(value))
    into v_selected
    from jsonb_array_elements_text(v_value) as value;

    if v_field = 'cardColor' then
      select case
        when card.id is not null and cardinality(card.colors) > 0 then card.colors
        else coalesce((
          select array_agg(distinct color order by color)
          from public.catalog_faces as face
          cross join lateral unnest(face.colors) as color
          where face.printing_id = p_printing_id
        ), '{}'::text[])
      end into v_actual
      from public.catalog_printings as printing
      left join public.catalog_cards as card on card.id = printing.card_id
      where printing.id = p_printing_id;
    else
      select case when card.id is not null then card.color_identity else printing.color_identity end
      into v_actual
      from public.catalog_printings as printing
      left join public.catalog_cards as card on card.id = printing.card_id
      where printing.id = p_printing_id;
    end if;

    v_actual := array(select upper(value) from unnest(coalesce(v_actual, '{}'::text[])) as value);
    if 'C' = any(v_selected) then
      v_selected := array_remove(v_selected, 'C');
      if v_comparator = 'any' then
        return cardinality(v_actual) = 0 or v_actual && v_selected;
      elsif v_comparator in ('all', 'exactly') then
        return cardinality(v_selected) = 0 and cardinality(v_actual) = 0;
      elsif v_comparator = 'excludes' then
        return cardinality(v_actual) > 0 and not (v_actual && v_selected);
      end if;
    end if;
    return app_private.catalog_filter_array_matches(v_actual, v_comparator, v_selected);
  end if;

  if v_field = 'legality' then
    select bool_and(exists (
      select 1
      from public.catalog_legalities as legality
      where legality.card_id = p_card_id
        and legality.legality = v_value ->> 'state'
        and legality.format_code = lower(format_code)
    )) into v_result
    from jsonb_array_elements_text(v_value -> 'formats') as format_code;
    v_result := coalesce(v_result, false);
    return case when v_comparator = 'isNot' then not v_result else v_result end;
  end if;

  return app_private.catalog_filter_rule_matches_pre_hardening(
    p_rule, p_printing_id, p_card_id, p_owned_finish, p_condition, p_quantity
  );
end;
$$;


notify pgrst, 'reload schema';
