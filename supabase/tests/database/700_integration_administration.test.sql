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
      values(v_invite, 'integrations-' || v_name || '@example.test', now() + interval '1 day');
    insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
        'integrations-' || v_name || '@example.test', '', now(), '{"provider":"email","providers":["email"]}',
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

select ok((select relrowsecurity from pg_class where oid = 'public.integration_schedules'::regclass), 'schedule RLS enabled');
select ok(not has_table_privilege('anon', 'public.integration_schedules', 'SELECT'), 'anonymous table access denied');
select ok(not has_table_privilege('authenticated', 'public.integration_schedules', 'INSERT,UPDATE,DELETE'), 'direct schedule writes denied');
select ok(not has_function_privilege('anon', 'public.admin_integration_status(uuid)', 'EXECUTE'), 'anonymous status denied');
select ok(not has_function_privilege('authenticated', 'app_private.dispatch_integration_schedules()', 'EXECUTE'), 'humans cannot dispatch worker work');
select ok(not has_function_privilege('authenticated', 'app_private.next_integration_job()', 'EXECUTE'), 'humans cannot claim worker work');
select ok(not has_function_privilege('authenticated', 'app_private.finish_set_integration(uuid,jsonb)', 'EXECUTE'), 'humans cannot write catalog sets');

select pg_temp.as_actor('member');
set local role authenticated;
select throws_ok($$select public.admin_integration_status(pg_temp.actor_workspace('member'))$$, '42501', 'talence_integration_admin_required', 'workspace owner is not platform admin');
select throws_ok($$select public.admin_queue_integration_sync(pg_temp.actor_workspace('member'), 'sets')$$, '42501', 'talence_integration_admin_required', 'ordinary users cannot queue');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('member'), 'sets', 24, now(), true, false)$$, '42501', 'talence_integration_admin_required', 'ordinary users cannot schedule');
reset role;

select pg_temp.as_actor('admin_a');
set local role authenticated;
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_b'), 'sets', 24, now(), true, false)$$, '42501', 'talence_integration_admin_required', 'admin cannot write a nonmember workspace');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'unknown', 24, now(), true, false)$$, '22023', 'talence_integration_schedule_invalid', 'unknown provider scope denied');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'sets', 1, now(), true, false)$$, '22023', 'talence_integration_schedule_invalid', 'unbounded cadence denied');
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'sets', 24, 'infinity', true, false)$$, '22023', 'talence_integration_schedule_invalid', 'infinite schedule date denied');
select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'sets', 24, now() - interval '3 days', true, false);
select is((select count(*)::integer from public.integration_schedules), 1, 'admin reads own schedule');
reset role;
select pg_temp.as_actor('admin_b');
set local role authenticated;
select is((select count(*)::integer from public.integration_schedules), 0, 'second admin cannot read other workspace schedules');
reset role;
select pg_temp.as_actor('admin_a');
set local role authenticated;
select throws_ok($$select public.admin_save_integration_schedule(pg_temp.actor_workspace('admin_a'), 'sets', 24, now(), false, false,
  (select id from public.integration_schedules limit 1), 999)$$, '40001', 'talence_integration_schedule_stale', 'stale edit rejected');
select throws_ok($$select public.admin_delete_integration_schedule(pg_temp.actor_workspace('admin_a'), (select id from public.integration_schedules limit 1), 999)$$, '40001', 'talence_integration_schedule_stale', 'stale delete rejected');
reset role;

update public.catalog_state set sync_enabled = true where singleton_id = 1;
select is(app_private.dispatch_integration_schedules(), 1, 'due schedule dispatched');
select is((select count(*)::integer from public.catalog_import_runs where workspace_id = pg_temp.actor_workspace('admin_a')), 1, 'missed intervals produce only one attempt');
select ok((select next_run_at > now() and next_run_at <= now() + interval '24 hours' from public.integration_schedules where workspace_id = pg_temp.actor_workspace('admin_a')), 'cadence advances beyond now');
select is(app_private.dispatch_integration_schedules(), 0, 'dispatch replay does not duplicate');
set local role authenticated;
select is((public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'), 'sets')->>'replayed')::boolean, true, 'manual request coalesces scheduled work');
select is((public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'), 'all_cards')->>'replayed')::boolean, false, 'different scope gets own job');
select is((public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'), 'all_cards')->>'replayed')::boolean, true, 'double click does not duplicate work');
select is(jsonb_array_length(public.admin_integration_status(pg_temp.actor_workspace('admin_a'))->'integrations'), 5, 'all integrations included');
select is(jsonb_array_length(public.admin_integration_logs(pg_temp.actor_workspace('admin_a'), p_dataset => 'sets', p_status => 'in_progress', p_from => now() - interval '1 minute')->'attempts'), 1, 'dataset and active status filters apply');
select throws_ok($$select public.admin_integration_logs(pg_temp.actor_workspace('admin_a'), p_limit => 1000)$$, '22023', 'talence_integration_log_filters_invalid', 'log result bounds enforced');
reset role;

select ok(app_private.next_integration_job()->'job' <> 'null'::jsonb, 'worker claims one queued attempt');
select is((select count(*)::integer from public.catalog_import_runs where workspace_id = pg_temp.actor_workspace('admin_a') and dispatched_at is not null), 1, 'claim stamps exactly one attempt');
select is(app_private.next_integration_job()->'job', 'null'::jsonb, 'second claim cannot dispatch overlapping work');
update public.catalog_import_runs set dispatched_at = null where workspace_id = pg_temp.actor_workspace('admin_a');

update public.catalog_state set sync_enabled = false where singleton_id = 1;
select is(app_private.next_integration_job()->'job', 'null'::jsonb, 'worker claim honors database switch');
set local role authenticated;
select throws_ok($$select public.admin_queue_integration_sync(pg_temp.actor_workspace('admin_a'), 'sets')$$, '55000', 'talence_catalog_sync_disabled', 'manual sync honors database switch');
reset role;
update public.integration_schedules set next_run_at = now() - interval '1 hour' where workspace_id = pg_temp.actor_workspace('admin_a');
select is(app_private.dispatch_integration_schedules(), 0, 'scheduler honors database switch');
update public.catalog_state set sync_enabled = true where singleton_id = 1;

create temporary table integration_test_state as select active_import_id, active_catalog_version from public.catalog_state;
select app_private.begin_set_integration((select id from public.catalog_import_runs where dataset = 'sets' and workspace_id = pg_temp.actor_workspace('admin_a')), 'test-worker');
select throws_ok($$select app_private.finish_set_integration((select id from public.catalog_import_runs where dataset = 'sets' and workspace_id = pg_temp.actor_workspace('admin_a')), '[]')$$, '22023', 'talence_integration_sets_invalid', 'empty provider sets cannot commit');
select throws_ok($$select app_private.finish_set_integration((select id from public.catalog_import_runs where dataset = 'sets' and workspace_id = pg_temp.actor_workspace('admin_a')), '[
  {"set_id":"70000000-0000-4000-8000-000000000001","code":"integrationtest","name":"Integration Test","digital":false,"foil_only":false,"nonfoil_only":false},
  {"set_id":"70000000-0000-4000-8000-000000000002","code":"INVALID","name":"Bad","digital":false,"foil_only":false,"nonfoil_only":false}
]')$$, '23514', null, 'invalid batch rolls back atomically');
select is((select count(*)::integer from public.catalog_sets where id = '70000000-0000-4000-8000-000000000001'), 0, 'valid prefix of failed batch was not committed');
select is(app_private.finish_set_integration((select id from public.catalog_import_runs where dataset = 'sets' and workspace_id = pg_temp.actor_workspace('admin_a')), '[
  {"set_id":"70000000-0000-4000-8000-000000000001","code":"integrationtest","name":"Integration Test","digital":false,"foil_only":false,"nonfoil_only":false}
]'), 1, 'set-only import commits normalized set');
select ok((select s.active_import_id is not distinct from t.active_import_id and s.active_catalog_version is not distinct from t.active_catalog_version from public.catalog_state s cross join integration_test_state t), 'set refresh preserves active full catalog');
select is((select status::text from public.catalog_import_runs where dataset = 'sets' and workspace_id = pg_temp.actor_workspace('admin_a')), 'succeeded', 'set success recorded');

insert into public.catalog_import_runs(dataset, workspace_id, trigger_type, status, completed_at, created_at)
select 'sets', pg_temp.actor_workspace('admin_a'), 'manual', 'failed', now(), now() - make_interval(mins => n)
from generate_series(2, 7) n;
set local role authenticated;
select is(jsonb_array_length(public.admin_integration_logs(pg_temp.actor_workspace('admin_a'), p_status => 'failed', p_dataset => 'sets', p_from => now() - interval '10 minutes', p_limit => 2)->'attempts'), 3, 'history returns a bounded lookahead for pagination');
select is(jsonb_array_length(public.admin_integration_logs(pg_temp.actor_workspace('admin_a'), p_status => 'failed', p_dataset => 'sets', p_from => now() - interval '10 minutes', p_before =>
  ((public.admin_integration_logs(pg_temp.actor_workspace('admin_a'), p_status => 'failed', p_dataset => 'sets', p_from => now() - interval '10 minutes', p_limit => 2)->'attempts'->1->>'id')::uuid), p_limit => 10)->'attempts'), 4, 'cursor reaches older matching attempts without repeating first page');
reset role;

update public.integration_schedules set next_run_at = now() - interval '1 minute' where workspace_id = pg_temp.actor_workspace('admin_a');
update public.profiles set status = 'suspended' where user_id = (select user_id from integration_test_actors where name = 'admin_a');
select is(app_private.dispatch_integration_schedules(), 0, 'suspended creator cannot dispatch');
select ok((select not enabled from public.integration_schedules where workspace_id = pg_temp.actor_workspace('admin_a')), 'unauthorized schedule paused');
update public.profiles set status = 'active' where user_id = (select user_id from integration_test_actors where name = 'admin_a');
set local role authenticated;
select public.admin_delete_integration_schedule(pg_temp.actor_workspace('admin_a'),
  (select id from public.integration_schedules limit 1), (select revision from public.integration_schedules limit 1));
select is((select count(*)::integer from public.integration_schedules), 0, 'owner admin can delete current schedule');
reset role;
select ok(exists(select 1 from public.catalog_import_runs where workspace_id = pg_temp.actor_workspace('admin_a') and trigger_type = 'scheduled' and schedule_id is null), 'deleting schedule preserves attempt history');

create temporary table integration_expiry_runs(kind text, id uuid default gen_random_uuid());
insert into integration_expiry_runs(kind) values ('dispatched'), ('running');
insert into public.catalog_import_runs(id, dataset, workspace_id, trigger_type, status, dispatched_at, updated_at)
select id, 'sets', pg_temp.actor_workspace('admin_b'), 'manual', 'queued', now() - interval '31 minutes', now() - interval '31 minutes'
from integration_expiry_runs where kind = 'dispatched';
select app_private.next_integration_job();
select is((select status::text from public.catalog_import_runs where id = (select id from integration_expiry_runs where kind = 'dispatched')), 'failed', 'abandoned pre-download claim expires');
insert into public.catalog_import_runs(id, dataset, workspace_id, trigger_type, status, started_at, updated_at)
select id, 'sets', pg_temp.actor_workspace('admin_b'), 'manual', 'running', now() - interval '31 minutes', now() - interval '31 minutes'
from integration_expiry_runs where kind = 'running';
select app_private.next_integration_job();
select is((select status::text from public.catalog_import_runs where id = (select id from integration_expiry_runs where kind = 'running')), 'failed', 'abandoned running attempt expires');
select is((select count(*)::integer from public.catalog_import_runs where id in (select id from integration_expiry_runs) and error_code = 'worker_heartbeat_expired'), 2, 'expired attempts retain safe failure history');

select * from finish();
rollback;
