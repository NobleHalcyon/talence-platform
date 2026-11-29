-- Workspace-owned scheduling for the system-written global Scryfall catalog.
create table public.integration_schedules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  dataset text not null check (dataset in ('all_cards', 'sets')),
  interval_hours integer not null check (interval_hours in (12, 24, 168)),
  next_run_at timestamptz not null,
  enabled boolean not null default true,
  force boolean not null default false,
  created_by_user_id uuid not null references auth.users(id) on delete restrict,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp()
);
create index integration_schedules_workspace_idx on public.integration_schedules(workspace_id);
create index integration_schedules_actor_idx on public.integration_schedules(created_by_user_id);
create index integration_schedules_due_idx on public.integration_schedules(next_run_at) where enabled;
create trigger integration_schedules_updated_at before update on public.integration_schedules
  for each row execute function app_private.set_updated_at();
alter table public.integration_schedules enable row level security;
revoke all on public.integration_schedules from public, anon, authenticated;
grant select on public.integration_schedules to authenticated;
create policy integration_schedules_admin_read on public.integration_schedules
  for select to authenticated using (
    app_api.is_platform_admin() and app_api.has_workspace_role(workspace_id, 'editor')
  );

alter table public.catalog_import_runs
  add column dataset text not null default 'all_cards' check (dataset in ('all_cards', 'sets')),
  add column workspace_id uuid references public.workspaces(id) on delete restrict,
  add column schedule_id uuid references public.integration_schedules(id) on delete set null,
  add column scheduled_for timestamptz,
  add column dispatched_at timestamptz;
create index catalog_import_runs_workspace_idx on public.catalog_import_runs(workspace_id);
create index catalog_import_runs_schedule_idx on public.catalog_import_runs(schedule_id);
create index catalog_import_runs_dataset_history_idx
  on public.catalog_import_runs(dataset, created_at desc, id desc);
create unique index catalog_import_runs_schedule_occurrence_idx
  on public.catalog_import_runs(schedule_id, scheduled_for) where schedule_id is not null;

create function app_private.assert_integration_admin(p_workspace_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
begin
  if not coalesce(app_api.is_platform_admin(), false)
    or not coalesce(app_api.has_workspace_role(p_workspace_id, 'editor'), false) then
    raise exception using errcode = '42501', message = 'talence_integration_admin_required';
  end if;
end;
$$;

-- All queue writers share the existing queue lock. Repeated clicks coalesce.
create function app_private.queue_integration_sync(
  p_dataset text, p_workspace_id uuid, p_actor_user_id uuid,
  p_force boolean default false, p_schedule_id uuid default null,
  p_scheduled_for timestamptz default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_run public.catalog_import_runs%rowtype;
begin
  if p_dataset is null or p_dataset not in ('all_cards', 'sets') then
    raise exception using errcode = '22023', message = 'talence_integration_dataset_invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-admin-queue', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  select * into v_run from public.catalog_import_runs
    where dataset = p_dataset and status in ('queued', 'running')
    order by created_at, id limit 1 for update;
  if found then
    if p_force and v_run.status = 'queued' then
      update public.catalog_import_runs set requested_force = true where id = v_run.id;
    end if;
    return jsonb_build_object('import_run_id', v_run.id, 'replayed', true);
  end if;
  insert into public.catalog_import_runs (
    dataset, workspace_id, requested_by_user_id, requested_force,
    trigger_type, schedule_id, scheduled_for
  ) values (
    p_dataset, p_workspace_id, p_actor_user_id, coalesce(p_force, false),
    case when p_schedule_id is null then 'manual' else 'scheduled' end,
    p_schedule_id, p_scheduled_for
  ) returning * into v_run;
  return jsonb_build_object('import_run_id', v_run.id, 'replayed', false);
end;
$$;

create function public.admin_queue_integration_sync(p_workspace_id uuid, p_dataset text)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  return app_private.queue_integration_sync(p_dataset, p_workspace_id, auth.uid());
end;
$$;

create function public.admin_save_integration_schedule(
  p_workspace_id uuid, p_dataset text, p_interval_hours integer,
  p_next_run_at timestamptz, p_enabled boolean, p_force boolean,
  p_schedule_id uuid default null, p_expected_revision integer default null
)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid;
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  if p_dataset is null or p_dataset not in ('all_cards', 'sets')
    or p_interval_hours is null or p_interval_hours not in (12, 24, 168)
    or p_next_run_at is null or not isfinite(p_next_run_at)
    or p_next_run_at > statement_timestamp() + interval '2 years'
    or p_enabled is null or p_force is null then
    raise exception using errcode = '22023', message = 'talence_integration_schedule_invalid';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('talence:integration-schedules:' || p_workspace_id::text, 0));
  if p_schedule_id is null then
    if (select count(*) from public.integration_schedules where workspace_id = p_workspace_id) >= 20 then
      raise exception using errcode = '22023', message = 'talence_integration_schedule_limit';
    end if;
    insert into public.integration_schedules (
      workspace_id, dataset, interval_hours, next_run_at, enabled, force, created_by_user_id
    ) values (
      p_workspace_id, p_dataset, p_interval_hours, p_next_run_at, p_enabled, p_force, auth.uid()
    ) returning id into v_id;
  else
    update public.integration_schedules set dataset = p_dataset, interval_hours = p_interval_hours,
      next_run_at = p_next_run_at, enabled = p_enabled, force = p_force, revision = revision + 1,
      created_by_user_id = auth.uid()
    where id = p_schedule_id and workspace_id = p_workspace_id and revision = p_expected_revision
    returning id into v_id;
    if v_id is null then
      raise exception using errcode = '40001', message = 'talence_integration_schedule_stale';
    end if;
  end if;
  perform app_private.record_audit_event(auth.uid(), 'integration.schedule_saved', 'saved',
    p_workspace_id, 'integration_schedule', v_id, gen_random_uuid());
  return v_id;
end;
$$;

create function public.admin_delete_integration_schedule(
  p_workspace_id uuid, p_schedule_id uuid, p_expected_revision integer
)
returns void language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  delete from public.integration_schedules
    where id = p_schedule_id and workspace_id = p_workspace_id and revision = p_expected_revision;
  if not found then
    raise exception using errcode = '40001', message = 'talence_integration_schedule_stale';
  end if;
  perform app_private.record_audit_event(auth.uid(), 'integration.schedule_deleted', 'deleted',
    p_workspace_id, 'integration_schedule', p_schedule_id, gen_random_uuid());
end;
$$;

-- Transactional dispatch: missed intervals coalesce to one occurrence, never a backlog burst.
create function app_private.dispatch_integration_schedules()
returns integer language plpgsql security definer set search_path = pg_catalog as $$
declare v_schedule public.integration_schedules%rowtype; v_count integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-admin-queue', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    return 0;
  end if;
  for v_schedule in select * from public.integration_schedules
    where enabled and next_run_at <= statement_timestamp()
    order by next_run_at, id limit 100 for update skip locked
  loop
    if not app_api.is_admitted_user(v_schedule.created_by_user_id)
      or not exists (select 1 from public.platform_user_roles
        where user_id = v_schedule.created_by_user_id and role = 'platform_admin')
      or not exists (select 1 from public.workspace_memberships m
        join public.workspaces w on w.id = m.workspace_id
        where m.user_id = v_schedule.created_by_user_id and m.workspace_id = v_schedule.workspace_id
          and m.status = 'active' and w.status = 'active' and m.role in ('owner', 'admin', 'editor')) then
      update public.integration_schedules set enabled = false, revision = revision + 1
        where id = v_schedule.id;
      continue;
    end if;
    perform app_private.queue_integration_sync(v_schedule.dataset, v_schedule.workspace_id,
      v_schedule.created_by_user_id, v_schedule.force, v_schedule.id, v_schedule.next_run_at);
    update public.integration_schedules set next_run_at = v_schedule.next_run_at
      + make_interval(hours => v_schedule.interval_hours) *
        (floor(extract(epoch from (statement_timestamp() - v_schedule.next_run_at)) /
          (v_schedule.interval_hours * 3600)) + 1), revision = revision + 1
      where id = v_schedule.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function public.admin_integration_status(p_workspace_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_catalog jsonb; v_rows jsonb;
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  v_catalog := public.admin_catalog_status(auth.uid());
  select jsonb_agg(jsonb_build_object(
    'dataset', d.dataset, 'last_updated', successful.completed_at,
    'last_attempt', coalesce(latest.dispatched_at, latest.started_at, latest.created_at),
    'status', latest.status,
    'next_sync', (select min(next_run_at) from public.integration_schedules s
      where s.enabled and (s.dataset = d.dataset or d.dataset = 'sets')
        and s.workspace_id = p_workspace_id)
  ) order by d.dataset) into v_rows
  from (values ('all_cards'), ('sets')) as d(dataset)
  left join lateral (
    select r.* from public.catalog_import_runs r
    where (r.dataset = d.dataset or d.dataset = 'sets') and r.trigger_type <> 'fixture'
    order by (r.status in ('queued', 'running')) desc, r.created_at desc, r.id desc limit 1
  ) latest on true
  left join lateral (
    select r.completed_at from public.catalog_import_runs r
    where (r.dataset = d.dataset or d.dataset = 'sets') and r.status = 'succeeded'
      and r.trigger_type <> 'fixture' and not coalesce((r.validation_summary->>'noop')::boolean, false)
    order by r.completed_at desc, r.id desc limit 1
  ) successful on true;
  return jsonb_build_object('counts', v_catalog->'counts',
    'sync_enabled', v_catalog->'state'->'sync_enabled', 'integrations', v_rows);
end;
$$;

create function public.admin_integration_logs(
  p_workspace_id uuid, p_dataset text default null, p_status text default null,
  p_trigger text default null, p_from timestamptz default null, p_to timestamptz default null,
  p_before uuid default null, p_limit integer default 50
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_rows jsonb; v_before public.catalog_import_runs%rowtype;
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  if p_limit is null or p_limit not between 1 and 100
    or (p_dataset is not null and p_dataset not in ('all_cards', 'sets'))
    or (p_status is not null and p_status not in ('in_progress', 'succeeded', 'failed', 'cancelled'))
    or (p_trigger is not null and p_trigger not in ('manual', 'scheduled', 'live', 'fixture'))
    or (p_from is not null and (not isfinite(p_from) or p_from >= p_to))
    or (p_to is not null and not isfinite(p_to)) then
    raise exception using errcode = '22023', message = 'talence_integration_log_filters_invalid';
  end if;
  if p_before is not null then
    select * into v_before from public.catalog_import_runs where id = p_before;
    if not found then
      raise exception using errcode = '22023', message = 'talence_integration_log_cursor_invalid';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'dataset', r.dataset, 'status', r.status, 'trigger', r.trigger_type,
    'created_at', r.created_at, 'started_at', coalesce(r.dispatched_at, r.started_at),
    'completed_at', r.completed_at, 'records_seen', r.records_seen,
    'records_written', r.records_written, 'records_rejected', r.records_rejected,
    'error_code', r.error_code, 'error_summary', left(r.error_summary, 500),
    'unchanged', coalesce((r.validation_summary->>'noop')::boolean, false),
    'worker_version', r.worker_version, 'catalog_version', r.catalog_version
  ) order by r.created_at desc, r.id desc), '[]'::jsonb) into v_rows
  from (
    select * from public.catalog_import_runs r
    where (p_dataset is null or r.dataset = p_dataset)
      and (p_status is null or (p_status = 'in_progress' and r.status in ('queued', 'running'))
        or r.status::text = p_status)
      and (p_trigger is null or r.trigger_type = p_trigger)
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at < p_to)
      and (p_before is null or (r.created_at, r.id) < (v_before.created_at, v_before.id))
    order by r.created_at desc, r.id desc limit p_limit + 1
  ) r;
  return jsonb_build_object('attempts', v_rows);
end;
$$;

-- A focused sets refresh cannot change printings, prices, or the active catalog pointer.
create function app_private.begin_set_integration(p_run_id uuid, p_worker_version text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-import-worker', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  update public.catalog_import_runs set status = 'running', started_at = statement_timestamp(),
    worker_version = p_worker_version
    where id = p_run_id and dataset = 'sets' and status = 'queued';
  if not found then
    raise exception using errcode = '55000', message = 'talence_integration_not_claimable';
  end if;
end;
$$;

create function app_private.finish_set_integration(p_run_id uuid, p_sets jsonb)
returns integer language plpgsql security definer set search_path = pg_catalog as $$
declare v_game_id uuid; v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-import-worker', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  perform 1 from public.catalog_import_runs where id = p_run_id and dataset = 'sets'
    and status = 'running' for update;
  if not found then
    raise exception using errcode = '55000', message = 'talence_integration_not_running';
  end if;
  if p_sets is null or jsonb_typeof(p_sets) <> 'array' or jsonb_array_length(p_sets) not between 1 and 10000
    or octet_length(p_sets::text) > 8388608 then
    raise exception using errcode = '22023', message = 'talence_integration_sets_invalid';
  end if;
  select id into strict v_game_id from public.games where code = 'mtg';
  insert into public.catalog_sets (
    id, game_id, source_provider, source_id, code, name, set_type, released_at,
    parent_set_id, card_count, digital, foil_only, nonfoil_only, icon_svg_uri, source_updated_at
  ) select set_id, v_game_id, 'scryfall', set_id::text, code, name, set_type, released_at,
    parent_set_id, card_count, digital, foil_only, nonfoil_only, icon_svg_uri, statement_timestamp()
  from jsonb_to_recordset(p_sets) as s(set_id uuid, code text, name text, set_type text,
    released_at date, parent_set_id uuid, card_count integer, digital boolean,
    foil_only boolean, nonfoil_only boolean, icon_svg_uri text)
  on conflict (id) do update set name = excluded.name, set_type = excluded.set_type,
    released_at = excluded.released_at, parent_set_id = excluded.parent_set_id,
    card_count = excluded.card_count, digital = excluded.digital, foil_only = excluded.foil_only,
    nonfoil_only = excluded.nonfoil_only, icon_svg_uri = excluded.icon_svg_uri,
    source_updated_at = excluded.source_updated_at;
  get diagnostics v_count = row_count;
  update public.catalog_import_runs set status = 'succeeded', completed_at = statement_timestamp(),
    records_seen = v_count, records_written = v_count, sets_written = v_count,
    validation_summary = jsonb_build_object('valid', true)
    where id = p_run_id;
  return v_count;
end;
$$;

revoke all on function app_private.assert_integration_admin(uuid) from public, anon, authenticated;
revoke all on function app_private.queue_integration_sync(text, uuid, uuid, boolean, uuid, timestamptz)
  from public, anon, authenticated;
revoke all on function app_private.dispatch_integration_schedules() from public, anon, authenticated;
revoke all on function app_private.begin_set_integration(uuid, text) from public, anon, authenticated;
revoke all on function app_private.finish_set_integration(uuid, jsonb) from public, anon, authenticated;
grant execute on function app_private.dispatch_integration_schedules() to service_role;
grant execute on function app_private.begin_set_integration(uuid, text) to service_role;
grant execute on function app_private.finish_set_integration(uuid, jsonb) to service_role;

revoke all on function public.admin_queue_integration_sync(uuid, text) from public, anon, service_role;
revoke all on function public.admin_save_integration_schedule(uuid, text, integer, timestamptz, boolean, boolean, uuid, integer)
  from public, anon, service_role;
revoke all on function public.admin_delete_integration_schedule(uuid, uuid, integer) from public, anon, service_role;
revoke all on function public.admin_integration_status(uuid) from public, anon, service_role;
revoke all on function public.admin_integration_logs(uuid, text, text, text, timestamptz, timestamptz, uuid, integer)
  from public, anon, service_role;
grant execute on function public.admin_queue_integration_sync(uuid, text) to authenticated;
grant execute on function public.admin_save_integration_schedule(uuid, text, integer, timestamptz, boolean, boolean, uuid, integer)
  to authenticated;
grant execute on function public.admin_delete_integration_schedule(uuid, uuid, integer) to authenticated;
grant execute on function public.admin_integration_status(uuid) to authenticated;
grant execute on function public.admin_integration_logs(uuid, text, text, text, timestamptz, timestamptz, uuid, integer)
  to authenticated;

create function app_private.next_integration_job()
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_run public.catalog_import_runs%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-import-worker', 0));
  update public.catalog_import_runs set status = 'failed', completed_at = statement_timestamp(),
    error_code = 'worker_heartbeat_expired',
    error_summary = 'The worker stopped before this attempt completed.'
    where (status = 'running' or (status = 'queued' and dispatched_at is not null))
      and updated_at < statement_timestamp() - interval '30 minutes';
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update)
    or exists(select 1 from public.catalog_import_runs where status = 'running'
      or (status = 'queued' and dispatched_at is not null)) then
    return jsonb_build_object('job', null);
  end if;
  update public.catalog_import_runs set dispatched_at = statement_timestamp()
    where id = (select id from public.catalog_import_runs
      where status = 'queued' and dispatched_at is null
      order by created_at, id limit 1 for update skip locked)
    returning * into v_run;
  return jsonb_build_object('job', case when v_run.id is null then null else jsonb_build_object(
    'id', v_run.id, 'dataset', v_run.dataset, 'trigger', v_run.trigger_type, 'force', v_run.requested_force
  ) end);
end;
$$;
revoke all on function app_private.next_integration_job() from public, anon, authenticated;
grant execute on function app_private.next_integration_job() to service_role;
