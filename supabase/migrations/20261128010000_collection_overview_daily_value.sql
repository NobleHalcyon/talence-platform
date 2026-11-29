-- A collection's end-of-yesterday value uses its holdings at the UTC day boundary,
-- and the latest compatible price observation strictly before that boundary.
-- Inventory is reconstructed from current balances minus committed changes today.
create index inventory_transactions_collection_committed_idx
  on public.inventory_transactions (collection_id, committed_at);

create function app_private.collection_value_yesterday(p_collection_id uuid, p_currency text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_cutoff timestamptz := date_trunc('day', statement_timestamp() at time zone 'UTC') at time zone 'UTC';
  v_market text := case p_currency when 'USD' then 'tcgplayer' when 'EUR' then 'cardmarket'
    when 'TIX' then 'cardhoarder' else 'scryfall' end;
  v_result jsonb;
begin
  if not exists (
    select 1 from public.collections where id = p_collection_id and created_at < v_cutoff
  ) then return null; end if;

  with current_holdings as (
    select printing_id, finish, sum(quantity) as quantity
    from public.inventory_balances where collection_id = p_collection_id
    group by printing_id, finish
  ), changes_today as (
    select line.printing_id, line.finish, sum(line.quantity_delta) as delta
    from public.inventory_transactions as transaction
    join public.inventory_transaction_lines as line on line.transaction_id = transaction.id
      and line.collection_id = transaction.collection_id
    where transaction.collection_id = p_collection_id and transaction.committed_at >= v_cutoff
    group by line.printing_id, line.finish
  ), prior_holdings as (
    select coalesce(holding.printing_id, change.printing_id) as printing_id,
      coalesce(holding.finish, change.finish) as finish,
      coalesce(holding.quantity, 0) - coalesce(change.delta, 0) as quantity
    from current_holdings as holding
    full join changes_today as change using (printing_id, finish)
  ), valued as (
    select holding.quantity, price.amount, price.observed_at
    from prior_holdings as holding
    left join lateral (
      select observation.amount, observation.observed_at
      from public.price_observations as observation
      where observation.printing_id = holding.printing_id
        and observation.finish = holding.finish
        and observation.feed = 'scryfall' and observation.market = v_market
        and observation.price_kind = 'estimate' and observation.currency = p_currency
        and observation.observed_at < v_cutoff
      order by observation.observed_at desc, observation.id desc limit 1
    ) as price on holding.quantity > 0
    where holding.quantity <> 0
  )
  select case when count(*) filter (where quantity < 0 or amount is null) > 0 then null
    else jsonb_build_object(
      'amount', coalesce(sum(quantity * amount), 0)::text,
      'currency', p_currency,
      'as_of', v_cutoff,
      'oldest_price_observed_at', min(observed_at),
      'latest_price_observed_at', max(observed_at)
    ) end into v_result from valued;
  return v_result;
end;
$$;

revoke all on function app_private.collection_value_yesterday(uuid, text)
  from public, anon, authenticated, service_role;

create or replace function public.collection_list(
  p_workspace_id uuid,
  p_include_archived boolean default false,
  p_after text default null,
  p_limit integer default 40,
  p_status public.resource_status default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_result jsonb;
  v_items jsonb;
begin
  -- This bounded read checks admission, workspace membership, filters and cursor scope.
  v_result := app_private.collection_list(p_workspace_id, p_include_archived, p_after, p_limit, p_status);

  select coalesce(jsonb_agg(
    (case when exists (
      select 1 from public.deck_inventory_sources as source
      join public.decks as deck on deck.id = source.deck_id
      where source.collection_id = (item.value ->> 'collection_id')::uuid
        and deck.status <> 'deleted'::public.resource_status
    ) then jsonb_set(item.value, '{permissions,can_delete}', 'false'::jsonb, true)
      else item.value end)
    || jsonb_build_object('value_yesterday', case
      -- Never compare a partial estimate or mix today's fallback feed with Scryfall history.
      when (item.value ->> 'estimated_value') is not null
        and (item.value ->> 'unpriced_quantity')::bigint = 0
        and item.value -> 'price_providers' = '["scryfall"]'::jsonb
      then app_private.collection_value_yesterday(
        (item.value ->> 'collection_id')::uuid, item.value ->> 'currency')
      else null end)
    order by item.ordinality), '[]'::jsonb)
  into v_items
  from jsonb_array_elements(v_result -> 'items') with ordinality as item(value, ordinality);

  return jsonb_set(v_result, '{items}', v_items, true);
end;
$$;

revoke all on function public.collection_list(uuid, boolean, text, integer, public.resource_status)
  from public, anon, authenticated, service_role;
grant execute on function public.collection_list(uuid, boolean, text, integer, public.resource_status)
  to authenticated;

notify pgrst, 'reload schema';
