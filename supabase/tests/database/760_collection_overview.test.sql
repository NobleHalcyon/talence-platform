begin;
select no_plan();

create temporary table overview_actors(name text, user_id uuid, workspace_id uuid);
grant select on overview_actors to authenticated;
do $$
declare v_name text; v_user uuid; v_invite uuid;
begin
  foreach v_name in array array['owner', 'other'] loop
    v_user := gen_random_uuid(); v_invite := gen_random_uuid();
    insert into app_private.invited_users(id, email, expires_at)
      values(v_invite, 'overview-' || v_name || '@example.test', now() + interval '1 day');
    insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
        'overview-' || v_name || '@example.test', '', now(), '{"provider":"email","providers":["email"]}',
        jsonb_build_object('invited_user_id', v_invite::text), now(), now());
    perform set_config('request.jwt.claim.sub', v_user::text, true);
    perform public.finalize_admitted_user();
    insert into overview_actors select v_name, v_user, default_workspace_id
      from public.profiles where user_id = v_user;
  end loop;
end;
$$;
create function pg_temp.actor_id(p_name text) returns uuid language sql as $$
  select user_id from overview_actors where name = p_name;
$$;
create function pg_temp.workspace_id(p_name text) returns uuid language sql as $$
  select workspace_id from overview_actors where name = p_name;
$$;
create function pg_temp.day_start() returns timestamptz language sql stable as $$
  select date_trunc('day', statement_timestamp() at time zone 'UTC') at time zone 'UTC';
$$;

create temporary table overview_cases(
  name text primary key, collection_id uuid default gen_random_uuid(), printing_id uuid default gen_random_uuid(),
  transaction_id uuid default gen_random_uuid(), quantity_before integer, quantity_after integer,
  previous_price numeric, current_price numeric, created_today boolean default false, provider text default 'scryfall'
);
insert into overview_cases(name, quantity_before, quantity_after, previous_price, current_price, created_today, provider) values
  ('rising', 2, 3, 10, 11, false, 'scryfall'),
  ('falling', 3, 1, 10, 9, false, 'scryfall'),
  ('unchanged', 2, 2, 10, 10, false, 'scryfall'),
  ('missing history', 2, 2, null, 11, false, 'scryfall'),
  ('unpriced now', 2, 2, 10, null, false, 'scryfall'),
  ('new collection', 0, 2, 10, 11, true, 'scryfall'),
  ('previously empty', 0, 2, null, 11, false, 'scryfall'),
  ('fallback feed', 2, 2, 10, 11, false, 'fixture');
grant select on overview_cases to authenticated;

insert into public.collections(id, workspace_id, game_id, name, slug, created_by_user_id, created_at)
select collection_id, pg_temp.workspace_id('owner'), (select id from public.games where code = 'mtg'), name, replace(name, ' ', '-'), pg_temp.actor_id('owner'),
  case when created_today then now() else pg_temp.day_start() - interval '2 days' end
from overview_cases;
insert into public.catalog_sets(id, game_id, source_provider, source_id, code, name, digital, foil_only, nonfoil_only)
select '76000000-0000-4000-8000-000000000010', id, 'scryfall', 'overview-test-set', 'ovrv', 'Overview Test', false, false, false
from public.games where code = 'mtg';
insert into public.catalog_printings(id, game_id, set_id, source_provider, source_id, collector_number, language, printed_name, digital, finishes, is_default_browse)
select scenario.printing_id, game.id, '76000000-0000-4000-8000-000000000010', 'scryfall', scenario.printing_id::text,
  row_number() over ()::text, 'en', scenario.name, false, '{nonfoil,foil}', true
from overview_cases as scenario cross join public.games as game where game.code = 'mtg';

-- Direct fixture insertion is restricted to the test's postgres role; every test rolls back.
-- Unchanged holdings have a historical commit; changed holdings have a deliberately
-- backdated occurred_at but a current committed_at, matching real manual adjustments.
insert into public.inventory_transactions(id, workspace_id, collection_id, source, actor_user_id, idempotency_key, occurred_at, committed_at)
select transaction_id, pg_temp.workspace_id('owner'), collection_id, 'manual', pg_temp.actor_id('owner'), transaction_id::text,
  pg_temp.day_start() - interval '2 days', case when quantity_before = quantity_after then pg_temp.day_start() - interval '1 day' else now() end
from overview_cases;
insert into public.inventory_transaction_lines(transaction_id, workspace_id, collection_id, line_number, client_line_ids,
  printing_id, finish, condition, quantity_delta, quantity_before, quantity_after)
select transaction_id, pg_temp.workspace_id('owner'), collection_id, 1, array['fixture'], printing_id, 'nonfoil', 'near_mint',
  case when quantity_before = quantity_after then quantity_after else quantity_after - quantity_before end,
  case when quantity_before = quantity_after then 0 else quantity_before end, quantity_after
from overview_cases;
insert into public.inventory_balances(workspace_id, collection_id, printing_id, finish, condition, quantity, last_transaction_id)
select pg_temp.workspace_id('owner'), collection_id, printing_id, 'nonfoil', 'near_mint', quantity_after, transaction_id
from overview_cases;

insert into public.inventory_transaction_lines(transaction_id, workspace_id, collection_id, line_number, client_line_ids,
  printing_id, finish, condition, quantity_delta, quantity_before, quantity_after)
select scenario.transaction_id, pg_temp.workspace_id('owner'), scenario.collection_id, 2, array['second-fixture'],
  (select printing_id from overview_cases where name = 'rising'), 'nonfoil', 'near_mint',
  case when scenario.name = 'falling' then -2 else 1 end,
  case when scenario.name = 'falling' then 2 else 0 end,
  case when scenario.name = 'falling' then 0 else 1 end
from overview_cases as scenario where name in ('falling', 'unpriced now');
insert into public.inventory_balances(workspace_id, collection_id, printing_id, finish, condition, quantity, last_transaction_id)
select pg_temp.workspace_id('owner'), collection_id, (select printing_id from overview_cases where name = 'rising'),
  'nonfoil', 'near_mint', case when name = 'falling' then 0 else 1 end, transaction_id
from overview_cases where name in ('falling', 'unpriced now');

insert into public.price_observations(printing_id, feed, market, price_kind, currency, finish, amount, observed_at, ingested_at)
select printing_id, 'scryfall', 'tcgplayer', 'estimate', 'USD', 'nonfoil', previous_price,
  pg_temp.day_start() - interval '1 hour', now() from overview_cases where previous_price is not null;
-- An older price, another finish, currency, feed, kind, market and today's observation
-- must not overwrite yesterday's compatible series.
insert into public.price_observations(printing_id, feed, market, price_kind, currency, finish, amount, observed_at, ingested_at)
select scenario.printing_id, extra.feed, extra.market, extra.kind, extra.currency, extra.finish::public.card_finish, 999,
  pg_temp.day_start() + extra.offset_time, now()
from overview_cases as scenario cross join (values
  ('scryfall', 'tcgplayer', 'estimate', 'USD', 'nonfoil', interval '-2 days'),
  ('scryfall', 'tcgplayer', 'estimate', 'USD', 'foil', interval '-30 minutes'),
  ('scryfall', 'cardmarket', 'estimate', 'EUR', 'nonfoil', interval '-30 minutes'),
  ('mtgjson', 'tcgplayer', 'retail', 'USD', 'nonfoil', interval '-30 minutes'),
  ('scryfall', 'tcgplayer', 'retail', 'USD', 'nonfoil', interval '-30 minutes'),
  ('scryfall', 'other', 'estimate', 'USD', 'nonfoil', interval '-30 minutes'),
  ('scryfall', 'tcgplayer', 'estimate', 'USD', 'nonfoil', interval '0 seconds')
) as extra(feed, market, kind, currency, finish, offset_time) where scenario.name = 'rising';
insert into public.current_prices(printing_id, provider, currency, finish, amount, observed_at, ingested_at)
select printing_id, provider, 'USD', 'nonfoil', current_price, now(), now()
from overview_cases where current_price is not null;

select ok(not has_function_privilege('authenticated', 'app_private.collection_value_yesterday(uuid,text)', 'EXECUTE'), 'private valuation cannot be called by humans');
select ok(not has_function_privilege('anon', 'public.collection_list(uuid,boolean,text,integer,public.resource_status)', 'EXECUTE'), 'anonymous collection read denied');
select set_config('request.jwt.claim.sub', pg_temp.actor_id('owner')::text, true);
set local role authenticated;

create temporary table overview_result as select public.collection_list(pg_temp.workspace_id('owner')) as result;
create function pg_temp.item(p_name text) returns jsonb language sql as $$
  select item from overview_result, jsonb_array_elements(result -> 'items') as item where item ->> 'name' = p_name;
$$;
select is((pg_temp.item('rising')->>'estimated_value')::numeric, 33::numeric, 'current value uses current quantity and price');
select is((pg_temp.item('rising')#>>'{value_yesterday,amount}')::numeric, 20::numeric, 'baseline reverses additions committed today and uses latest compatible old observation');
select is((public.collection_detail((select collection_id from overview_cases where name='rising'))#>>'{value_yesterday,amount}')::numeric,
  20::numeric, 'detail header uses the same complete daily valuation as the overview');
select is(public.collection_detail((select collection_id from overview_cases where name='unpriced now'))->'value_yesterday',
  'null'::jsonb, 'detail header suppresses comparison for incomplete current prices');
select is((pg_temp.item('falling')#>>'{value_yesterday,amount}')::numeric, 50::numeric, 'baseline restores removals including a printing now at zero');
select is((pg_temp.item('unchanged')#>>'{value_yesterday,amount}')::numeric, 20::numeric, 'unchanged values remain equal');
select is((pg_temp.item('rising')#>>'{value_yesterday,as_of}')::timestamptz, pg_temp.day_start(), 'day boundary is explicitly UTC');
select ok(pg_temp.item('missing history')->'value_yesterday' = 'null'::jsonb, 'missing history is unavailable, never zero');
select is((pg_temp.item('unpriced now')->>'estimated_value')::numeric, 11::numeric, 'fixture has a partial current estimate');
select ok(pg_temp.item('unpriced now')->'value_yesterday' = 'null'::jsonb, 'partial current prices suppress comparison');
select ok(pg_temp.item('new collection')->'value_yesterday' = 'null'::jsonb, 'new collections have no previous-day comparison');
select is((pg_temp.item('previously empty')#>>'{value_yesterday,amount}')::numeric, 0::numeric, 'known empty prior holdings have a real zero value');
select ok(pg_temp.item('fallback feed')->'value_yesterday' = 'null'::jsonb, 'different current and historical feeds are not compared');
select ok(pg_temp.item('rising')->>'oldest_price_observed_at' is not null, 'price provenance is retained');
select is(jsonb_array_length(public.collection_list(pg_temp.workspace_id('owner'), false, null, 1)->'items'), 1, 'comparison preserves bounded pagination');
select throws_ok($$select public.collection_list(pg_temp.workspace_id('other'))$$, '42501', null, 'cross-workspace read remains denied');

select lives_ok($$update public.profiles set default_collection_id = (select collection_id from overview_cases where name = 'rising')
  where user_id = pg_temp.actor_id('owner')$$, 'own active collection can become personal default');
select is((select default_collection_id from public.profiles where user_id = pg_temp.actor_id('owner')),
  (select collection_id from overview_cases where name = 'rising'), 'default is persisted');
reset role;
select set_config('test.other_collection', (select default_collection_id::text from public.profiles where user_id = pg_temp.actor_id('other')), true);
set local role authenticated;
select throws_ok($$update public.profiles set default_collection_id = current_setting('test.other_collection')::uuid
  where user_id = pg_temp.actor_id('owner')$$, '23514', null, 'default cannot cross workspaces');
select is((select count(*) from public.profiles where user_id = pg_temp.actor_id('other')), 0::bigint, 'other personal defaults stay private');
with attempted as (
  update public.profiles set default_collection_id = (select collection_id from overview_cases where name = 'rising')
  where user_id = pg_temp.actor_id('other') returning user_id
) select is((select count(*) from attempted), 0::bigint, 'another member cannot change the personal default');
reset role;

update public.collections set status = 'archived', archived_at = now()
where id = (select collection_id from overview_cases where name = 'unchanged');
set local role authenticated;
select throws_ok($$update public.profiles set default_collection_id = (select collection_id from overview_cases where name = 'unchanged')
  where user_id = pg_temp.actor_id('owner')$$, '23514', null, 'archived collections cannot become the default');
reset role;
insert into public.workspace_memberships(workspace_id, user_id, role, created_by_user_id)
values(pg_temp.workspace_id('owner'), pg_temp.actor_id('other'), 'viewer', pg_temp.actor_id('owner'));
select set_config('request.jwt.claim.sub', pg_temp.actor_id('other')::text, true);
set local role authenticated;
select lives_ok($$update public.profiles set default_workspace_id = pg_temp.workspace_id('owner'),
  default_collection_id = (select collection_id from overview_cases where name = 'falling')
  where user_id = pg_temp.actor_id('other')$$, 'admitted viewers can choose their own active collection default');
select is((select default_collection_id from public.profiles where user_id = pg_temp.actor_id('other')),
  (select collection_id from overview_cases where name = 'falling'), 'viewer default is persisted');
reset role;

select * from finish();
rollback;
