-- Global, system-written reference data, like the catalog. Human schedules stay workspace-owned.
alter table public.integration_schedules drop constraint integration_schedules_dataset_check;
alter table public.integration_schedules add constraint integration_schedules_dataset_check
  check (dataset in ('all_cards', 'sets', 'mtgjson_prices', 'tcgcsv_prices'));
alter table public.integration_schedules add constraint integration_schedules_price_cadence
  check (dataset in ('all_cards', 'sets') or (interval_hours >= 24 and not force));
alter table public.catalog_import_runs drop constraint catalog_import_runs_dataset_check;
alter table public.catalog_import_runs add constraint catalog_import_runs_dataset_check
  check (dataset in ('all_cards', 'sets', 'mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices'));
alter table public.catalog_import_runs add column price_source_key text
  check (price_source_key is null or length(price_source_key) between 1 and 200);
create index catalog_import_runs_price_source_idx
  on public.catalog_import_runs(dataset, price_source_key) where status = 'succeeded';

create table public.price_observations (
  id bigint generated always as identity primary key,
  printing_id uuid not null references public.catalog_printings(id) on delete restrict,
  feed text not null check (feed in ('scryfall', 'mtgjson', 'tcgcsv')),
  market text not null check (market ~ '^[a-z][a-z0-9_]{1,39}$'),
  price_kind text not null check (price_kind in ('estimate', 'retail', 'buylist', 'market', 'low', 'mid', 'high', 'direct_low')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  finish public.card_finish not null check (finish <> 'unknown'),
  amount numeric(14,4) not null check (amount >= 0 and amount <> 'NaN'::numeric),
  observed_at timestamptz not null check (isfinite(observed_at)),
  date_only boolean not null default false,
  ingested_at timestamptz not null default statement_timestamp(),
  import_run_id uuid references public.catalog_import_runs(id) on delete restrict,
  source_file_id uuid references public.catalog_source_files(id) on delete restrict,
  check (isfinite(ingested_at) and observed_at <= ingested_at),
  unique (printing_id, feed, market, price_kind, currency, finish, observed_at, amount)
);
create index price_observations_history_idx
  on public.price_observations(printing_id, observed_at desc, id desc);
create index price_observations_run_idx on public.price_observations(import_run_id) where import_run_id is not null;
create index price_observations_source_idx on public.price_observations(source_file_id) where source_file_id is not null;
alter table public.price_observations enable row level security;
revoke all on public.price_observations from public, anon, authenticated, service_role;
create policy price_observations_admitted_read on public.price_observations for select to authenticated using (
  app_api.is_admitted_user(auth.uid()) and exists (
    select 1 from public.catalog_printings p where p.id = printing_id and p.active
  )
);
-- Bounded RPC reads only, as for current_prices. No direct table grant.
create function app_private.price_observations_immutable()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  raise exception using errcode = '42501', message = 'talence_price_history_immutable';
end;
$$;
create trigger price_observations_immutable before update or delete on public.price_observations
  for each row execute function app_private.price_observations_immutable();

-- Capture the real observation date, not today's migration date. Earlier overwritten prices cannot be recovered.
insert into public.price_observations(printing_id, feed, market, price_kind, currency, finish, amount,
  observed_at, ingested_at, source_file_id)
select printing_id, 'scryfall', case currency when 'USD' then 'tcgplayer' when 'EUR' then 'cardmarket'
  when 'TIX' then 'cardhoarder' else 'scryfall' end, 'estimate', currency, finish, amount,
  observed_at, ingested_at, source_file_id from public.current_prices where provider = 'scryfall'
on conflict do nothing;

create function app_private.capture_scryfall_price_history()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  insert into public.price_observations(printing_id, feed, market, price_kind, currency, finish, amount,
    observed_at, ingested_at, source_file_id)
  select printing_id, 'scryfall', case currency when 'USD' then 'tcgplayer' when 'EUR' then 'cardmarket'
    when 'TIX' then 'cardhoarder' else 'scryfall' end, 'estimate', currency, finish, amount,
    observed_at, ingested_at, source_file_id from new_prices where provider = 'scryfall'
  on conflict do nothing;
  return null;
end;
$$;
create trigger current_prices_capture_insert after insert on public.current_prices
  referencing new table as new_prices for each statement execute function app_private.capture_scryfall_price_history();
create trigger current_prices_capture_update after update on public.current_prices
  referencing new table as new_prices for each statement execute function app_private.capture_scryfall_price_history();

create table app_private.price_import_stage (
  import_run_id uuid not null references public.catalog_import_runs(id) on delete cascade,
  printing_id uuid not null references public.catalog_printings(id) on delete restrict,
  feed text not null,
  market text not null check (market ~ '^[a-z][a-z0-9_]{1,39}$'),
  price_kind text not null check (price_kind in ('retail', 'buylist', 'market', 'low', 'mid', 'high', 'direct_low')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  finish public.card_finish not null check (finish <> 'unknown'),
  amount numeric(14,4) not null check (amount >= 0 and amount <> 'NaN'::numeric),
  observed_at timestamptz not null check (isfinite(observed_at)),
  date_only boolean not null,
  primary key (import_run_id, printing_id, market, price_kind, currency, finish, observed_at, amount)
);
revoke all on app_private.price_import_stage from public, anon, authenticated, service_role;

create function app_private.begin_price_import(p_run_id uuid, p_worker_version text)
returns void language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-import-worker', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  update public.catalog_import_runs set status = 'running', started_at = statement_timestamp(),
    worker_version = p_worker_version where id = p_run_id and status = 'queued'
    and dataset in ('mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices');
  if not found then raise exception using errcode = '55000', message = 'talence_price_import_not_claimable'; end if;
end;
$$;

create function app_private.prepare_price_import(p_run_id uuid, p_source_key text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare v_run public.catalog_import_runs%rowtype;
begin
  select * into strict v_run from public.catalog_import_runs where id = p_run_id and status = 'running'
    and dataset in ('mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices') for update;
  if p_source_key is null or length(p_source_key) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'talence_price_source_invalid';
  end if;
  update public.catalog_import_runs set price_source_key = p_source_key where id = p_run_id;
  if exists(select 1 from public.catalog_import_runs where dataset = v_run.dataset
    and price_source_key = p_source_key and status = 'succeeded') then
    update public.catalog_import_runs set status = 'succeeded', completed_at = statement_timestamp(),
      validation_summary = jsonb_build_object('noop', true) where id = p_run_id;
    return false;
  end if;
  return true;
end;
$$;

create function app_private.stage_price_import(p_run_id uuid, p_rows jsonb)
returns integer language plpgsql security definer set search_path = pg_catalog as $$
declare v_dataset text; v_count integer; v_matched integer;
begin
  if not (select sync_enabled from public.catalog_state where singleton_id = 1) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  select dataset into v_dataset from public.catalog_import_runs where id = p_run_id and status = 'running'
    and price_source_key is not null and dataset in ('mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices') for update;
  if v_dataset is null then raise exception using errcode = '55000', message = 'talence_price_import_not_running'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 4000
    or octet_length(p_rows::text) > 4194304 then
    raise exception using errcode = '22023', message = 'talence_price_batch_invalid';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as r(market text, price_kind text, amount numeric,
    observed_at timestamptz, date_only boolean, currency text, finish text, printing_id uuid)
    where r.market is null or r.price_kind is null or r.amount is null or r.amount < 0 or r.amount = 'NaN'::numeric
      or r.observed_at is null or not isfinite(r.observed_at) or r.observed_at > statement_timestamp()
      or r.date_only is null or r.currency is null or r.finish is null or r.printing_id is null
      or (v_dataset = 'tcgcsv_prices' and (r.market <> 'tcgplayer' or r.currency <> 'USD'
        or r.price_kind not in ('market', 'low', 'mid', 'high', 'direct_low')))
      or (v_dataset <> 'tcgcsv_prices' and r.price_kind not in ('retail', 'buylist'))) then
    raise exception using errcode = '22023', message = 'talence_price_row_invalid';
  end if;
  select count(*) into v_matched from jsonb_to_recordset(p_rows) as r(printing_id uuid, finish text)
    join public.catalog_printings p on p.id = r.printing_id and r.finish::public.card_finish = any(p.finishes);
  insert into app_private.price_import_stage(import_run_id, printing_id, feed, market, price_kind,
    currency, finish, amount, observed_at, date_only)
  select p_run_id, r.printing_id, case when v_dataset = 'tcgcsv_prices' then 'tcgcsv' else 'mtgjson' end,
    r.market, r.price_kind, r.currency, r.finish::public.card_finish, r.amount, r.observed_at, r.date_only
  from jsonb_to_recordset(p_rows) as r(printing_id uuid, market text, price_kind text, currency text,
    finish text, amount numeric, observed_at timestamptz, date_only boolean)
  join public.catalog_printings p on p.id = r.printing_id and r.finish::public.card_finish = any(p.finishes)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  update public.catalog_import_runs set records_seen = records_seen + jsonb_array_length(p_rows),
    records_rejected = records_rejected + jsonb_array_length(p_rows) - v_matched where id = p_run_id;
  return v_count;
end;
$$;

create function app_private.finish_price_import(p_run_id uuid)
returns bigint language plpgsql security definer set search_path = pg_catalog as $$
declare v_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('talence:catalog-import-worker', 0));
  if not (select sync_enabled from public.catalog_state where singleton_id = 1 for update) then
    raise exception using errcode = '55000', message = 'talence_catalog_sync_disabled';
  end if;
  perform 1 from public.catalog_import_runs where id = p_run_id and status = 'running'
    and dataset in ('mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices') for update;
  if not found or not exists(select 1 from app_private.price_import_stage where import_run_id = p_run_id) then
    raise exception using errcode = '55000', message = 'talence_price_import_empty_or_inactive';
  end if;
  insert into public.price_observations(printing_id, feed, market, price_kind, currency, finish,
    amount, observed_at, date_only, import_run_id)
  select printing_id, feed, market, price_kind, currency, finish, amount, observed_at, date_only, import_run_id
    from app_private.price_import_stage where import_run_id = p_run_id on conflict do nothing;
  get diagnostics v_count = row_count;
  update public.catalog_import_runs set status = 'succeeded', completed_at = statement_timestamp(),
    records_written = v_count, prices_written = v_count, validation_summary = jsonb_build_object('valid', true)
    where id = p_run_id;
  return v_count;
end;
$$;

create function app_private.cleanup_price_import_stage()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.dataset in ('mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices') then
    delete from app_private.price_import_stage where import_run_id = new.id;
  end if;
  return null;
end;
$$;
create trigger price_import_cleanup after update of status on public.catalog_import_runs for each row
  when (new.status in ('succeeded', 'failed', 'cancelled')) execute function app_private.cleanup_price_import_stage();

create function public.catalog_price_history(p_printing_id uuid, p_feed text default null,
  p_currency text default null, p_finish text default null, p_market text default null,
  p_price_kind text default null, p_from timestamptz default null, p_before bigint default null, p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare v_rows jsonb; v_before public.price_observations%rowtype;
begin
  if not app_api.is_admitted_user(auth.uid()) then
    raise exception using errcode = '42501', message = 'talence_admission_required';
  end if;
  if p_limit is null or p_limit not between 1 and 100 or (p_feed is not null and p_feed not in ('scryfall', 'mtgjson', 'tcgcsv'))
    or (p_currency is not null and p_currency !~ '^[A-Z]{3}$')
    or (p_finish is not null and p_finish not in ('nonfoil', 'foil', 'etched'))
    or (p_market is not null and p_market !~ '^[a-z][a-z0-9_]{1,39}$')
    or (p_price_kind is not null and p_price_kind not in ('estimate', 'retail', 'buylist', 'market', 'low', 'mid', 'high', 'direct_low'))
    or (p_from is not null and not isfinite(p_from)) then
    raise exception using errcode = '22023', message = 'talence_price_history_filters_invalid';
  end if;
  if not exists(select 1 from public.catalog_printings where id = p_printing_id and active) then
    return jsonb_build_object('observations', '[]'::jsonb);
  end if;
  if p_before is not null then
    select * into v_before from public.price_observations where id = p_before and printing_id = p_printing_id;
    if not found then raise exception using errcode = '22023', message = 'talence_price_history_cursor_invalid'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id::text, 'feed', r.feed, 'market', r.market,
    'price_kind', r.price_kind, 'currency', r.currency, 'finish', r.finish, 'amount', r.amount::text,
    'observed_at', r.observed_at, 'date_only', r.date_only, 'ingested_at', r.ingested_at,
    'stale_after', r.observed_at + interval '36 hours') order by r.observed_at desc, r.id desc), '[]'::jsonb) into v_rows
  from (select * from public.price_observations r where r.printing_id = p_printing_id
    and (p_feed is null or r.feed = p_feed) and (p_currency is null or r.currency = p_currency)
    and (p_finish is null or r.finish::text = p_finish) and (p_market is null or r.market = p_market)
    and (p_price_kind is null or r.price_kind = p_price_kind) and (p_from is null or r.observed_at >= p_from)
    and (p_before is null or (r.observed_at, r.id) < (v_before.observed_at, v_before.id))
    order by r.observed_at desc, r.id desc limit p_limit + 1) r;
  return jsonb_build_object('observations', v_rows);
end;
$$;

revoke all on function app_private.price_observations_immutable() from public, anon, authenticated, service_role;
revoke all on function app_private.capture_scryfall_price_history() from public, anon, authenticated, service_role;
revoke all on function app_private.cleanup_price_import_stage() from public, anon, authenticated, service_role;
revoke all on function app_private.begin_price_import(uuid, text) from public, anon, authenticated;
revoke all on function app_private.prepare_price_import(uuid, text) from public, anon, authenticated;
revoke all on function app_private.stage_price_import(uuid, jsonb) from public, anon, authenticated;
revoke all on function app_private.finish_price_import(uuid) from public, anon, authenticated;
grant execute on function app_private.begin_price_import(uuid, text) to service_role;
grant execute on function app_private.prepare_price_import(uuid, text) to service_role;
grant execute on function app_private.stage_price_import(uuid, jsonb) to service_role;
grant execute on function app_private.finish_price_import(uuid) to service_role;
revoke all on function public.catalog_price_history(uuid, text, text, text, text, text, timestamptz, bigint, integer)
  from public, anon, service_role;
grant execute on function public.catalog_price_history(uuid, text, text, text, text, text, timestamptz, bigint, integer) to authenticated;


-- Extend existing auth-bound administration without changing its permission boundary.
create or replace function app_private.queue_integration_sync(
  p_dataset text, p_workspace_id uuid, p_actor_user_id uuid,
  p_force boolean default false, p_schedule_id uuid default null,
  p_scheduled_for timestamptz default null
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_run public.catalog_import_runs%rowtype;
begin
  if p_dataset is null or p_dataset not in ('all_cards', 'sets', 'mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices') then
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

create or replace function public.admin_save_integration_schedule(
  p_workspace_id uuid, p_dataset text, p_interval_hours integer,
  p_next_run_at timestamptz, p_enabled boolean, p_force boolean,
  p_schedule_id uuid default null, p_expected_revision integer default null
)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare v_id uuid;
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  if p_dataset is null or p_dataset not in ('all_cards', 'sets', 'mtgjson_prices', 'tcgcsv_prices')
    or p_interval_hours is null or p_interval_hours not in (12, 24, 168)
    or p_next_run_at is null or not isfinite(p_next_run_at)
    or p_next_run_at > statement_timestamp() + interval '2 years'
    or p_enabled is null or p_force is null
    or (p_dataset in ('mtgjson_prices', 'tcgcsv_prices') and (p_interval_hours < 24 or p_force)) then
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

create or replace function public.admin_integration_status(p_workspace_id uuid)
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
      where s.enabled and (s.dataset = d.dataset or (d.dataset = 'sets' and s.dataset = 'all_cards'))
        and s.workspace_id = p_workspace_id)
  ) order by d.dataset) into v_rows
  from (values ('all_cards'), ('sets'), ('mtgjson_prices'), ('mtgjson_history'), ('tcgcsv_prices')) as d(dataset)
  left join lateral (
    select r.* from public.catalog_import_runs r
    where (r.dataset = d.dataset or (d.dataset = 'sets' and r.dataset = 'all_cards')) and r.trigger_type <> 'fixture'
    order by (r.status in ('queued', 'running')) desc, r.created_at desc, r.id desc limit 1
  ) latest on true
  left join lateral (
    select r.completed_at from public.catalog_import_runs r
    where (r.dataset = d.dataset or (d.dataset = 'sets' and r.dataset = 'all_cards')) and r.status = 'succeeded'
      and r.trigger_type <> 'fixture' and not coalesce((r.validation_summary->>'noop')::boolean, false)
    order by r.completed_at desc, r.id desc limit 1
  ) successful on true;
  return jsonb_build_object('counts', v_catalog->'counts',
    'sync_enabled', v_catalog->'state'->'sync_enabled', 'integrations', v_rows);
end;
$$;

create or replace function public.admin_integration_logs(
  p_workspace_id uuid, p_dataset text default null, p_status text default null,
  p_trigger text default null, p_from timestamptz default null, p_to timestamptz default null,
  p_before uuid default null, p_limit integer default 50
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_rows jsonb; v_before public.catalog_import_runs%rowtype;
begin
  perform app_private.assert_integration_admin(p_workspace_id);
  if p_limit is null or p_limit not between 1 and 100
    or (p_dataset is not null and p_dataset not in ('all_cards', 'sets', 'mtgjson_prices', 'mtgjson_history', 'tcgcsv_prices'))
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
