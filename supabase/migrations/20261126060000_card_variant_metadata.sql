-- Preserve provider treatment and variation metadata alongside exact printed faces.
-- No new public write surface; publication remains atomic with MTGJSON imports.
alter table public.catalog_printed_faces
  add column mtgjson_id uuid,
  add column illustration_id uuid,
  add column variation_ids uuid[] not null default '{}',
  add column promo_types text[] not null default '{}',
  add column is_full_art boolean not null default false,
  add column is_textless boolean not null default false,
  add constraint catalog_printed_variations_bound check(cardinality(variation_ids)<=1024),
  add constraint catalog_printed_promo_types_bound check(cardinality(promo_types)<=64);
create index catalog_printed_faces_mtgjson_idx on public.catalog_printed_faces(mtgjson_id,face_index)
  where mtgjson_id is not null;

create or replace function app_private.stage_card_details(p_run_id uuid, p_rows jsonb)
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
  if exists(select 1 from jsonb_array_elements(p_rows) r where
    jsonb_typeof(coalesce(r->'variation_ids','[]'))<>'array'
    or jsonb_array_length(coalesce(r->'variation_ids','[]'))>1024
    or jsonb_typeof(coalesce(r->'promo_types','[]'))<>'array'
    or jsonb_array_length(coalesce(r->'promo_types','[]'))>64
    or jsonb_typeof(coalesce(r->'is_full_art','false'))<>'boolean'
    or jsonb_typeof(coalesce(r->'is_textless','false'))<>'boolean'
    or (r->>'mtgjson_id' is not null and r->>'mtgjson_id' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
    or (r->>'illustration_id' is not null and r->>'illustration_id' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')) then
    raise exception using errcode='22023',message='talence_card_variant_metadata_invalid';
  end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r
    cross join lateral jsonb_array_elements(coalesce(r->'variation_ids','[]')) v
    where jsonb_typeof(v)<>'string' or v#>>'{}' !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
    or exists(select 1 from jsonb_array_elements(p_rows) r
    cross join lateral jsonb_array_elements(coalesce(r->'promo_types','[]')) v
    where jsonb_typeof(v)<>'string' or length(v#>>'{}') not between 1 and 80) then
    raise exception using errcode='22023',message='talence_card_variant_metadata_invalid';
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


create or replace function app_private.publish_card_details()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.status='succeeded' then
    insert into public.catalog_printed_faces(printing_id,face_index,name,mana_cost,mana_value,type_line,rules_text,rulings,observed_at,import_run_id,mtgjson_id,illustration_id,variation_ids,promo_types,is_full_art,is_textless)
    select printing_id,face_index,payload->>'name',payload->>'mana_cost',(payload->>'mana_value')::numeric,
      payload->>'type_line',payload->>'rules_text',payload->'rulings',(payload->>'observed_at')::timestamptz,new.id,
      (payload->>'mtgjson_id')::uuid,(payload->>'illustration_id')::uuid,
      array(select jsonb_array_elements_text(coalesce(payload->'variation_ids','[]')))::uuid[],
      array(select jsonb_array_elements_text(coalesce(payload->'promo_types','[]'))),
      coalesce((payload->>'is_full_art')::boolean,false),coalesce((payload->>'is_textless')::boolean,false)
    from app_private.card_details_stage where import_run_id=new.id
    on conflict(printing_id,face_index) do update set name=excluded.name,mana_cost=excluded.mana_cost,
      mana_value=excluded.mana_value,type_line=excluded.type_line,rules_text=excluded.rules_text,
      rulings=excluded.rulings,observed_at=excluded.observed_at,import_run_id=excluded.import_run_id,
      mtgjson_id=excluded.mtgjson_id,illustration_id=excluded.illustration_id,
      variation_ids=excluded.variation_ids,promo_types=excluded.promo_types,
      is_full_art=excluded.is_full_art,is_textless=excluded.is_textless
    where excluded.observed_at>=catalog_printed_faces.observed_at;
  end if;
  delete from app_private.card_details_stage where import_run_id=new.id;
  return null;
end;
$$;
revoke all on function app_private.publish_card_details() from public,anon,authenticated,service_role;

create or replace function public.catalog_unified_detail(p_printing_id uuid default null,p_card_id uuid default null,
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
  from (select p.id,p.collector_number,p.language,p.finishes,p.frame_effects,p.border_color,p.variation,p.oversized,p.artist,
      coalesce(f.promo_types,'{}') promo_types,coalesce(f.is_full_art,false) is_full_art,coalesce(f.is_textless,false) is_textless
    from public.catalog_printings p left join public.catalog_printed_faces f on f.printing_id=p.id and f.face_index=0
    where p.active and p.set_id=v_print.set_id and ((v_print.card_id is not null and p.card_id=v_print.card_id) or p.id=v_print.id)
    order by (p.id=v_print.id) desc,p.collector_number,p.language,p.id limit 1000) p;
  select coalesce(jsonb_agg(jsonb_build_object('formatCode',format_code,'legality',legality) order by format_code),'[]'::jsonb)
    into v_legalities from public.catalog_legalities where card_id=v_print.card_id;
  -- Recover missing wording only through reciprocal provider variation IDs,
  -- identical illustration, language, set, Oracle identity, face and agreed text.
  -- Original rows remain unmodified and the source printing is returned explicitly.
  with candidates as materialized (
    select exact.face_index target_face, source.*, p.collector_number
    from public.catalog_printed_faces exact
    join public.catalog_printed_faces source on source.mtgjson_id=any(exact.variation_ids)
      and exact.mtgjson_id=any(source.variation_ids) and source.face_index=exact.face_index
      and source.illustration_id=exact.illustration_id and source.name=exact.name
      and not source.is_textless and source.type_line is not null and source.rules_text is not null
      and (exact.type_line is null or exact.type_line=source.type_line)
      and (exact.rules_text is null or exact.rules_text=source.rules_text)
      and (exact.mana_cost is null or exact.mana_cost=source.mana_cost)
      and (exact.mana_value is null or exact.mana_value=source.mana_value)
    join public.catalog_printings p on p.id=source.printing_id and p.active
      and p.card_id=v_print.card_id and p.set_id=v_print.set_id and p.language=v_print.language
    where exact.printing_id=v_print.id and not exact.is_textless
      and (exact.type_line is null or exact.rules_text is null)
  ), consensus as (
    select target_face,min(printing_id::text)::uuid source_id from candidates group by target_face
    having count(distinct jsonb_build_array(name,mana_cost,mana_value,type_line,rules_text))=1
  )
  select coalesce(jsonb_agg(jsonb_build_object('faceIndex',exact.face_index,'name',exact.name,
    'manaCost',exact.mana_cost,'manaValue',exact.mana_value,
    'typeLine',coalesce(exact.type_line,source.type_line),'text',coalesce(exact.rules_text,source.rules_text),
    'sourcePrintingId',source.printing_id,'sourceCollectorNumber',source.collector_number)
    order by exact.face_index),'[]'::jsonb) into v_printed
  from public.catalog_printed_faces exact left join consensus c on c.target_face=exact.face_index
    left join candidates source on source.target_face=exact.face_index and source.printing_id=c.source_id
  where exact.printing_id=v_print.id;
  select f.rulings into v_rulings from public.catalog_printed_faces f join public.catalog_printings p on p.id=f.printing_id
    where p.active and ((v_print.card_id is not null and p.card_id=v_print.card_id) or p.id=v_print.id)
    and jsonb_array_length(f.rulings)>0 order by f.observed_at desc,f.printing_id,f.face_index limit 1;
  return jsonb_build_object('printing',app_private.catalog_printing_to_json(v_print.id,'USD'),
    'sets',v_sets,'variants',v_variants,'legalities',v_legalities,'printed',v_printed,'rulings',coalesce(v_rulings,'[]'::jsonb));
end;
$$;
revoke all on function public.catalog_unified_detail(uuid,uuid,text,text) from public,anon,service_role;
grant execute on function public.catalog_unified_detail(uuid,uuid,text,text) to authenticated;

