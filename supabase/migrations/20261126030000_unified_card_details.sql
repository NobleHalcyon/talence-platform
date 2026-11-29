-- Supplemental printed wording/rulings from the existing MTGJSON identifier artifact.
-- Global catalog reference data remains system-written and is read only through bounded RPCs.
create table public.catalog_printed_faces (
  printing_id uuid not null references public.catalog_printings(id) on delete restrict,
  face_index integer not null check (face_index between 0 and 15),
  name text not null check (length(name) between 1 and 500),
  mana_cost text check (length(mana_cost) <= 200),
  mana_value numeric(10,3) check (mana_value >= 0 and mana_value < 10000000),
  type_line text check (length(type_line) <= 1000),
  rules_text text check (length(rules_text) <= 20000),
  rulings jsonb not null default '[]' check (jsonb_typeof(rulings) = 'array' and jsonb_array_length(rulings) <= 512),
  source text not null default 'mtgjson' check (source = 'mtgjson'),
  observed_at timestamptz not null check (isfinite(observed_at)),
  import_run_id uuid not null references public.catalog_import_runs(id) on delete restrict,
  primary key (printing_id, face_index)
);
alter table public.catalog_printed_faces enable row level security;
revoke all on public.catalog_printed_faces from public, anon, authenticated, service_role;
create policy catalog_printed_faces_admitted_read on public.catalog_printed_faces for select to authenticated
using (app_api.is_admitted_user(auth.uid()) and exists (
  select 1 from public.catalog_printings p where p.id = printing_id and p.active
));

create table app_private.card_details_stage (
  import_run_id uuid not null references public.catalog_import_runs(id) on delete cascade,
  printing_id uuid not null,
  face_index integer not null,
  payload jsonb not null,
  primary key (import_run_id, printing_id, face_index)
);
revoke all on app_private.card_details_stage from public, anon, authenticated, service_role;

create function app_private.stage_card_details(p_run_id uuid, p_rows jsonb)
returns integer language plpgsql security definer set search_path = pg_catalog as $$
declare v_count integer;
begin
  if not (select sync_enabled from public.catalog_state where singleton_id = 1) then
    raise exception using errcode='55000', message='talence_catalog_sync_disabled';
  end if;
  perform 1 from public.catalog_import_runs where id=p_run_id and status='running'
    and dataset in ('mtgjson_prices','mtgjson_history') and price_source_key is not null for update;
  if not found then raise exception using errcode='55000', message='talence_price_import_not_running'; end if;
  if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 500
    or octet_length(p_rows::text)>4194304 then
    raise exception using errcode='22023', message='talence_card_details_batch_invalid';
  end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r where
    jsonb_typeof(r)<>'object' or r->>'printing_id' is null
    or coalesce((r->>'face_index')::integer,-1) not between 0 and 15
    or coalesce(length(r->>'name'),0) not between 1 and 500
    or length(r->>'mana_cost')>200 or length(r->>'type_line')>1000 or length(r->>'rules_text')>20000
    or coalesce(jsonb_typeof(r->'rulings'),'null')<>'array' or jsonb_array_length(r->'rulings')>512
    or not isfinite((r->>'observed_at')::timestamptz) or r->>'observed_at' is null
    or (r->>'observed_at')::timestamptz>statement_timestamp()
    or ((r->>'mana_value')::numeric is not null and not ((r->>'mana_value')::numeric between 0 and 9999999.999))) then
    raise exception using errcode='22023', message='talence_card_details_row_invalid';
  end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r cross join lateral jsonb_array_elements(r->'rulings') ruling
    where coalesce(length(ruling->>'text'),0) not between 1 and 20000
    or ruling->>'date' is null or not isfinite((ruling->>'date')::date)) then
    raise exception using errcode='22023', message='talence_card_ruling_invalid';
  end if;
  insert into app_private.card_details_stage(import_run_id,printing_id,face_index,payload)
  select p_run_id,(r->>'printing_id')::uuid,(r->>'face_index')::integer,r
  from jsonb_array_elements(p_rows) r
  where exists(select 1 from public.catalog_faces f where f.printing_id=(r->>'printing_id')::uuid
    and f.face_index=(r->>'face_index')::integer)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  update public.catalog_import_runs set updated_at=statement_timestamp() where id=p_run_id;
  return v_count;
end;
$$;
revoke all on function app_private.stage_card_details(uuid,jsonb) from public,anon,authenticated;
grant execute on function app_private.stage_card_details(uuid,jsonb) to service_role;

-- Runs in the same transaction as successful price publication. A failure rolls both back.
create function app_private.publish_card_details()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.status='succeeded' then
    insert into public.catalog_printed_faces(printing_id,face_index,name,mana_cost,mana_value,type_line,rules_text,rulings,observed_at,import_run_id)
    select printing_id,face_index,payload->>'name',payload->>'mana_cost',(payload->>'mana_value')::numeric,
      payload->>'type_line',payload->>'rules_text',payload->'rulings',(payload->>'observed_at')::timestamptz,new.id
    from app_private.card_details_stage where import_run_id=new.id
    on conflict(printing_id,face_index) do update set name=excluded.name,mana_cost=excluded.mana_cost,
      mana_value=excluded.mana_value,type_line=excluded.type_line,rules_text=excluded.rules_text,
      rulings=excluded.rulings,observed_at=excluded.observed_at,import_run_id=excluded.import_run_id
    where excluded.observed_at>=catalog_printed_faces.observed_at;
  end if;
  delete from app_private.card_details_stage where import_run_id=new.id;
  return null;
end;
$$;
revoke all on function app_private.publish_card_details() from public,anon,authenticated,service_role;
create trigger publish_card_details after update of status on public.catalog_import_runs for each row
when(new.status in ('succeeded','failed','cancelled')) execute function app_private.publish_card_details();

create index price_observations_series_idx on public.price_observations
 (printing_id,feed,market,price_kind,currency,finish,observed_at desc,id desc)
 include(amount,ingested_at,date_only);

create function app_private.card_market_prices(p_printing_id uuid,p_finish public.card_finish,p_compare boolean default false)
returns jsonb language sql stable set search_path = pg_catalog as $$
  select coalesce(jsonb_object_agg(d.provider,case when latest.id is null then 'null'::jsonb else
    jsonb_build_object('amount',latest.amount::text,'observed_at',latest.observed_at,'refreshed_at',latest.ingested_at,
      'date_only',latest.date_only,'previous_amount',baseline.amount::text,'previous_at',baseline.observed_at) end),'{}'::jsonb)
  from (values ('tcgplayer','tcgcsv','tcgplayer','market'),('cardkingdom','mtgjson','cardkingdom','retail'),
    ('scryfall','scryfall','tcgplayer','estimate')) d(provider,feed,market,kind)
  left join lateral (select o.* from public.price_observations o where o.printing_id=p_printing_id and o.feed=d.feed
    and o.market=d.market and o.price_kind=d.kind and o.currency='USD' and o.finish=p_finish
    order by o.observed_at desc,o.id desc limit 1) latest on true
  left join lateral (select o.observed_at from public.price_observations o where p_compare and o.printing_id=p_printing_id
    and o.feed=d.feed and o.market=d.market and o.price_kind=d.kind and o.currency='USD' and o.finish=p_finish
    and o.observed_at<latest.observed_at order by o.observed_at desc,o.id desc limit 1) prior on true
  left join lateral (select o.amount,o.observed_at from public.price_observations o where p_compare and o.printing_id=p_printing_id
    and o.feed=d.feed and o.market=d.market and o.price_kind=d.kind and o.currency='USD' and o.finish=p_finish
    and o.observed_at<=least(latest.observed_at-interval '1 day',prior.observed_at)
    order by o.observed_at desc,o.id desc limit 1) baseline on true;
$$;
revoke all on function app_private.card_market_prices(uuid,public.card_finish,boolean) from public,anon,authenticated,service_role;

create function public.catalog_card_market_data(p_printing_id uuid,p_finish text default 'nonfoil',p_days integer default 90)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare v_print public.catalog_printings%rowtype; v_history_id uuid; v_points jsonb;
begin
  perform app_private.assert_catalog_reader();
  if p_finish is null or p_finish not in ('nonfoil','foil','etched') or p_days is null or p_days not in (30,90,365) then
    raise exception using errcode='22023',message='talence_card_market_filters_invalid'; end if;
  select * into v_print from public.catalog_printings where id=p_printing_id and active;
  if not found then return null; end if;
  v_history_id:=p_printing_id;
  if v_print.language<>'en' then
    select id into v_history_id from public.catalog_printings where active and language='en'
      and card_id is not distinct from v_print.card_id and set_id=v_print.set_id and collector_number=v_print.collector_number
      and p_finish::public.card_finish=any(finishes) order by variation,promo,id limit 1;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('provider',provider,'at',observed_at,'amount',amount::text)
    order by observed_at,provider),'[]'::jsonb) into v_points
  from (
    select distinct on (d.provider,(o.observed_at at time zone 'UTC')::date)
      d.provider,o.observed_at,o.amount
    from (values ('tcgplayer','tcgcsv','tcgplayer','market'),('cardkingdom','mtgjson','cardkingdom','retail'),
      ('scryfall','scryfall','tcgplayer','estimate')) d(provider,feed,market,kind)
    join public.price_observations o on o.printing_id=v_history_id and o.feed=d.feed and o.market=d.market
      and o.price_kind=d.kind and o.currency='USD' and o.finish=p_finish::public.card_finish
      and o.observed_at>=statement_timestamp()-make_interval(days=>p_days)
    order by d.provider,(o.observed_at at time zone 'UTC')::date,o.observed_at desc,o.id desc
  ) points;
  return jsonb_build_object('prices',app_private.card_market_prices(p_printing_id,p_finish::public.card_finish,true),
    'history_printing_id',v_history_id,'english_history',v_print.language<>'en','points',v_points);
end;
$$;
revoke all on function public.catalog_card_market_data(uuid,text,integer) from public,anon,service_role;
grant execute on function public.catalog_card_market_data(uuid,text,integer) to authenticated;

create function public.catalog_unified_detail(p_printing_id uuid default null,p_card_id uuid default null,
  p_set_code text default null,p_language text default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare v_print public.catalog_printings%rowtype; v_sets jsonb; v_variants jsonb; v_legalities jsonb; v_printed jsonb; v_rulings jsonb;
begin
  perform app_private.assert_catalog_reader();
  if (p_printing_id is null)=(p_card_id is null) or length(p_set_code)>32 or length(p_language)>16 then
    raise exception using errcode='22023',message='talence_card_detail_arguments_invalid'; end if;
  select p.* into v_print from public.catalog_printings p join public.catalog_sets s on s.id=p.set_id and s.active
  where p.active and ((p_printing_id is not null and p.id=p_printing_id) or
    (p_card_id is not null and p.card_id=p_card_id and (p_set_code is null or s.code=p_set_code)))
  order by (p.language=coalesce(p_language,'en')) desc,(p.language='en') desc,p.is_default_browse desc,
    p.released_at desc nulls last,p.variation,p.promo,p.id limit 1;
  if not found then return null; end if;
  select coalesce(jsonb_agg(to_jsonb(s)-'selected' order by s.released_at desc nulls last,s.code),'[]'::jsonb) into v_sets
  from (select distinct s.id,s.code,s.name,s.released_at,(s.id=v_print.set_id) selected from public.catalog_printings p
    join public.catalog_sets s on s.id=p.set_id and s.active
    where p.active and ((v_print.card_id is not null and p.card_id=v_print.card_id) or p.id=v_print.id)
    order by selected desc,s.released_at desc nulls last,s.code,s.id,s.name limit 512) s;
  select coalesce(jsonb_agg(row_to_json(p) order by p.collector_number,p.language,p.id),'[]'::jsonb) into v_variants
  from (select id,collector_number,language,finishes from public.catalog_printings where active
    and set_id=v_print.set_id and ((v_print.card_id is not null and card_id=v_print.card_id) or id=v_print.id)
    order by (id=v_print.id) desc,collector_number,language,id limit 1000) p;
  select coalesce(jsonb_agg(jsonb_build_object('formatCode',format_code,'legality',legality) order by format_code),'[]'::jsonb)
    into v_legalities from public.catalog_legalities where card_id=v_print.card_id;
  select coalesce(jsonb_agg(jsonb_build_object('faceIndex',face_index,'name',name,'manaCost',mana_cost,'manaValue',mana_value,
    'typeLine',type_line,'text',rules_text) order by face_index),'[]'::jsonb) into v_printed
    from public.catalog_printed_faces where printing_id=v_print.id;
  select f.rulings into v_rulings from public.catalog_printed_faces f join public.catalog_printings p on p.id=f.printing_id
    where p.active and ((v_print.card_id is not null and p.card_id=v_print.card_id) or p.id=v_print.id)
    and jsonb_array_length(f.rulings)>0 order by f.observed_at desc,f.printing_id,f.face_index limit 1;
  return jsonb_build_object('printing',app_private.catalog_printing_to_json(v_print.id,'USD'),
    'sets',v_sets,'variants',v_variants,'legalities',v_legalities,'printed',v_printed,'rulings',coalesce(v_rulings,'[]'::jsonb));
end;
$$;
revoke all on function public.catalog_unified_detail(uuid,uuid,text,text) from public,anon,service_role;
grant execute on function public.catalog_unified_detail(uuid,uuid,text,text) to authenticated;

create function public.catalog_card_all_prices(p_printing_id uuid,p_offset integer default 0,p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare v_print public.catalog_printings%rowtype; v_rows jsonb;
begin
  perform app_private.assert_catalog_reader();
  if p_offset is null or p_offset not between 0 and 100000 or p_limit is null or p_limit not between 1 and 100 then
    raise exception using errcode='22023',message='talence_card_prices_page_invalid'; end if;
  select * into v_print from public.catalog_printings where id=p_printing_id and active;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'setName',p.set_name,'setCode',p.set_code,
    'collectorNumber',p.collector_number,'language',p.language,'rarity',p.rarity,'finish',p.finish,
    'prices',app_private.card_market_prices(p.id,p.finish,true)) order by p.released_at desc nulls last,p.set_name,p.collector_number,p.language,p.id,p.finish),'[]'::jsonb)
  into v_rows from (
    select p.id,s.name set_name,s.code set_code,p.collector_number,p.language,p.rarity,s.released_at,f.finish
    from public.catalog_printings p join public.catalog_sets s on s.id=p.set_id and s.active
    cross join lateral unnest(p.finishes) f(finish)
    where p.active and ((v_print.card_id is not null and p.card_id=v_print.card_id) or p.id=v_print.id)
      and (p.language='en' or not exists(select 1 from public.catalog_printings e where e.active and e.language='en'
        and e.card_id is not distinct from p.card_id and e.set_id=p.set_id and e.collector_number=p.collector_number))
    order by s.released_at desc nulls last,s.name,p.collector_number,p.language,p.id,f.finish
    limit p_limit+1 offset p_offset
  ) p;
  return jsonb_build_object('rows',v_rows);
end;
$$;
revoke all on function public.catalog_card_all_prices(uuid,integer,integer) from public,anon,service_role;
grant execute on function public.catalog_card_all_prices(uuid,integer,integer) to authenticated;
