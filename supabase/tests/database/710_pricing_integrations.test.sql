begin;
select no_plan();

create temporary table integration_test_actors (name text primary key, user_id uuid, workspace_id uuid);
grant select on integration_test_actors to authenticated;
do $$
declare v_name text; v_user uuid; v_invite uuid; v_context jsonb;
begin
  foreach v_name in array array['admin_a', 'admin_b', 'member'] loop
    v_user := gen_random_uuid(); v_invite := gen_random_uuid();
    insert into app_private.invited_users(id, email, expires_at)
      values(v_invite, 'pricing-' || v_name || '@example.test', now() + interval '1 day');
    insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
        'pricing-' || v_name || '@example.test', '', now(), '{"provider":"email","providers":["email"]}',
        jsonb_build_object('invited_user_id', v_invite::text), now(), now());
    perform set_config('request.jwt.claim.sub', v_user::text, true);
    v_context := public.finalize_admitted_user();
    insert into integration_test_actors select v_name, v_user, m.workspace_id
      from public.workspace_memberships m where m.user_id = v_user;
    if v_name <> 'member' then
      insert into public.platform_user_roles(user_id, role) values(v_user, 'platform_admin');
    end if;
  end loop;
end;
$$;
create function pg_temp.actor_workspace(p_name text) returns uuid language sql as $$
  select workspace_id from integration_test_actors where name = p_name;
$$;
create function pg_temp.as_actor(p_name text) returns text language sql as $$
  select set_config('request.jwt.claim.sub', user_id::text, true)
    from integration_test_actors where name = p_name;
$$;


insert into public.catalog_sets(id, game_id, source_provider, source_id, code, name, digital, foil_only, nonfoil_only)
select '71000000-0000-4000-8000-000000000010', id, 'scryfall', 'price-history-test-set', 'prch', 'Price Test', false, false, false from public.games where code = 'mtg';
insert into public.catalog_printings(id, game_id, set_id, source_provider, source_id, collector_number, language, printed_name, digital, finishes, is_default_browse)
select '71000000-0000-4000-8000-000000000001', id, '71000000-0000-4000-8000-000000000010', 'scryfall', 'price-history-test-printing', '1', 'en', 'Price Test', false, '{nonfoil,foil,etched}', true from public.games where code = 'mtg';

select ok((select relrowsecurity from pg_class where oid='public.price_observations'::regclass), 'history RLS enabled');
select ok(not has_table_privilege('authenticated', 'public.price_observations', 'SELECT,INSERT,UPDATE,DELETE'), 'humans have no raw history privileges');
select ok(not has_table_privilege('service_role', 'public.price_observations', 'INSERT,UPDATE,DELETE'), 'worker cannot bypass ingestion functions');
select ok(not has_function_privilege('anon', 'public.catalog_price_history(uuid,text,text,text,text,text,timestamptz,bigint,integer)', 'EXECUTE'), 'anonymous history RPC denied');
select ok(not has_function_privilege('authenticated', 'app_private.stage_price_import(uuid,jsonb)', 'EXECUTE'), 'humans cannot stage prices');
select ok(not has_function_privilege('authenticated', 'app_private.finish_price_import(uuid)', 'EXECUTE'), 'humans cannot promote prices');

insert into public.current_prices(printing_id, provider, currency, finish, amount, observed_at, ingested_at)
values('71000000-0000-4000-8000-000000000001', 'scryfall', 'USD', 'nonfoil', 10, now()-interval '1 day', now());
select is((select count(*)::integer from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001'), 1, 'Scryfall observation captured');
update public.current_prices set amount=11, observed_at=now()-interval '1 hour'
where printing_id='71000000-0000-4000-8000-000000000001';
update public.current_prices set amount=11 where printing_id='71000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001'), 2, 'new Scryfall value retained and replay deduplicated');
select throws_ok($$update public.price_observations set amount=0 where printing_id='71000000-0000-4000-8000-000000000001'$$, '42501', 'talence_price_history_immutable', 'history cannot be overwritten');
select throws_ok($$delete from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001'$$, '42501', 'talence_price_history_immutable', 'history cannot be deleted');

select pg_temp.as_actor('admin_a');
set local role authenticated;
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'mtgjson_history', 24, now(), true, false)$$, '22023', 'talence_integration_schedule_invalid', 'history backfill is manual only');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'tcgcsv_prices', 12, now(), true, false)$$, '22023', 'talence_integration_schedule_invalid', 'daily provider cannot be polled every twelve hours');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'mtgjson_prices', 24, now(), true, true)$$, '22023', 'talence_integration_schedule_invalid', 'pricing force cannot bypass provider cadence');
select lives_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'mtgjson_prices', 24, now()+interval '1 day', true, false)$$, 'daily pricing schedule accepted');
reset role;
update public.catalog_state set sync_enabled=true where singleton_id=1;
create temporary table price_test_runs(kind text, id uuid);
insert into price_test_runs select 'good', (public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'),'mtgjson_prices')->>'import_run_id')::uuid;
create function pg_temp.price_run(p_kind text) returns uuid language sql as $$ select id from price_test_runs where kind=p_kind $$;
select app_private.begin_price_import(pg_temp.price_run('good'), 'pricing-test');
select is(app_private.prepare_price_import(pg_temp.price_run('good'), 'first-generation'), true, 'new source imported');
select throws_ok($$select app_private.stage_price_import(pg_temp.price_run('good'), '[{"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":null,"observed_at":"2026-07-01T00:00:00Z","date_only":true}]')$$,
  '22023','talence_price_row_invalid','null price never becomes zero');
select throws_ok($$select app_private.stage_price_import(pg_temp.price_run('good'), '[{"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"low","currency":"USD","finish":"nonfoil","amount":1,"observed_at":"2026-07-01T00:00:00Z","date_only":true}]')$$,
  '22023','talence_price_row_invalid','MTGJSON retail and TCGCSV low prices are distinct');
select throws_ok($$select app_private.stage_price_import(pg_temp.price_run('good'), '[
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":20,"observed_at":"2026-07-01T00:00:00Z","date_only":true},
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"buylist","currency":"USD","finish":"nonfoil","amount":-1,"observed_at":"2026-07-01T00:00:00Z","date_only":true}
]')$$, '22023','talence_price_row_invalid','invalid row rejects the entire batch');
select is((select count(*)::integer from app_private.price_import_stage where import_run_id=pg_temp.price_run('good')), 0, 'invalid mixed batch leaves no staged prices');
select is(app_private.stage_price_import(pg_temp.price_run('good'), '[
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":20,"observed_at":"2026-07-01T00:00:00Z","date_only":true},
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"buylist","currency":"USD","finish":"nonfoil","amount":5,"observed_at":"2026-07-01T00:00:00Z","date_only":true},
 {"printing_id":"71000000-0000-4000-8000-000000000099","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":30,"observed_at":"2026-07-01T00:00:00Z","date_only":true}
]'), 2, 'known exact IDs staged, unmatched ID skipped');
select is((select records_rejected::integer from public.catalog_import_runs where id=pg_temp.price_run('good')), 1, 'unmatched printing counted');
select is((select count(*)::integer from public.price_observations where import_run_id=pg_temp.price_run('good')), 0, 'staged observations hidden');
update public.catalog_state set sync_enabled=false where singleton_id=1;
select throws_ok($$select app_private.finish_price_import(pg_temp.price_run('good'))$$, '55000','talence_catalog_sync_disabled','kill switch prevents publication');
update public.catalog_state set sync_enabled=true where singleton_id=1;
select is(app_private.finish_price_import(pg_temp.price_run('good')), 2::bigint, 'valid import published atomically');
select is((select count(*)::integer from app_private.price_import_stage where import_run_id=pg_temp.price_run('good')), 0, 'successful staging purged');
select is((select amount from public.current_prices where printing_id='71000000-0000-4000-8000-000000000001'), 11::numeric, 'external buylist never overwrites catalog estimate');
select is((select count(distinct price_kind)::integer from public.price_observations where import_run_id=pg_temp.price_run('good')), 2, 'retail and buylist retained separately');

insert into price_test_runs select 'noop', (public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'),'mtgjson_prices')->>'import_run_id')::uuid;
select app_private.begin_price_import(pg_temp.price_run('noop'), 'pricing-test');
select is(app_private.prepare_price_import(pg_temp.price_run('noop'), 'first-generation'), false, 'same successful source skips download');
select is((select status::text from public.catalog_import_runs where id=pg_temp.price_run('noop')), 'succeeded', 'unchanged check recorded');
insert into price_test_runs select 'history', (public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'),'mtgjson_history')->>'import_run_id')::uuid;
select app_private.begin_price_import(pg_temp.price_run('history'), 'pricing-test');
select app_private.prepare_price_import(pg_temp.price_run('history'), 'history-generation');
select app_private.stage_price_import(pg_temp.price_run('history'), '[
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":20,"observed_at":"2026-07-01T00:00:00Z","date_only":true},
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"buylist","currency":"USD","finish":"nonfoil","amount":5,"observed_at":"2026-07-01T00:00:00Z","date_only":true},
 {"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"retail","currency":"USD","finish":"nonfoil","amount":21,"observed_at":"2026-07-01T00:00:00Z","date_only":true}
]');
select is(app_private.finish_price_import(pg_temp.price_run('history')), 1::bigint, 'overlapping backfill deduplicates observations and appends provider correction');
select is((select count(*)::integer from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001' and feed='mtgjson' and price_kind='retail'), 2, 'original and corrected amounts both remain');
insert into price_test_runs select 'failed', (public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'),'tcgcsv_prices')->>'import_run_id')::uuid;
select app_private.begin_price_import(pg_temp.price_run('failed'), 'pricing-test');
select app_private.prepare_price_import(pg_temp.price_run('failed'), 'tcg-build');
select app_private.stage_price_import(pg_temp.price_run('failed'), '[{"printing_id":"71000000-0000-4000-8000-000000000001","market":"tcgplayer","price_kind":"market","currency":"USD","finish":"foil","amount":30,"observed_at":"2026-07-01T20:00:00Z","date_only":false}]');
select app_private.catalog_fail_import(pg_temp.price_run('failed'), 'fixture_failure', 'Expected test failure.');
select is((select count(*)::integer from app_private.price_import_stage where import_run_id=pg_temp.price_run('failed')), 0, 'failed staging purged');
select is((select count(*)::integer from public.price_observations where import_run_id=pg_temp.price_run('failed')), 0, 'failed run publishes nothing');

select pg_temp.as_actor('member');
set local role authenticated;
select is(jsonb_array_length(public.catalog_price_history('71000000-0000-4000-8000-000000000001')->'observations'), 5, 'admitted member can read price history');
select is(jsonb_array_length(public.catalog_price_history('71000000-0000-4000-8000-000000000001',p_feed=>'mtgjson',p_price_kind=>'buylist')->'observations'), 1, 'feed and price-type filters apply');
select is(jsonb_array_length(public.catalog_price_history('71000000-0000-4000-8000-000000000001',p_limit=>1)->'observations'), 2, 'history pagination includes bounded lookahead');
select is(jsonb_array_length(public.catalog_price_history('71000000-0000-4000-8000-000000000001',p_before=>((public.catalog_price_history('71000000-0000-4000-8000-000000000001',p_limit=>1)->'observations'->0->>'id')::bigint))->'observations'), 4, 'history cursor reaches older observations');
select throws_ok($$select public.catalog_price_history('71000000-0000-4000-8000-000000000001',p_limit=>1000)$$,'22023','talence_price_history_filters_invalid','history read bounds enforced');
reset role;
update public.catalog_printings set active=false where id='71000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(jsonb_array_length(public.catalog_price_history('71000000-0000-4000-8000-000000000001')->'observations'), 0, 'inactive printing prices hidden');
reset role;
update public.catalog_printings set active=true where id='71000000-0000-4000-8000-000000000001';
grant select on public.price_observations to authenticated;
set local role authenticated;
select is((select count(*)::integer from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001'), 5, 'RLS permits admitted active printing history');
reset role;
update public.profiles set status='suspended' where user_id=(select user_id from integration_test_actors where name='member');
set local role authenticated;
select is((select count(*)::integer from public.price_observations where printing_id='71000000-0000-4000-8000-000000000001'), 0, 'RLS denies suspended readers');
select throws_ok($$select public.catalog_price_history('71000000-0000-4000-8000-000000000001')$$,'42501','talence_admission_required','suspended RPC reader denied');
reset role;
select * from finish();
rollback;
