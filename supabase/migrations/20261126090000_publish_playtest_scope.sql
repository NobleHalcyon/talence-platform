-- Keep browse scope current when MTGJSON discovers playtest tags after rollout.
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
    -- Apply newly published playtest evidence atomically with the metadata.
    -- Older skipped observations cannot change the current browse classification.
    update public.catalog_printings p set is_default_browse=false
    where p.is_default_browse and exists (
      select 1 from public.catalog_printed_faces f
      where f.printing_id=p.id and f.import_run_id=new.id
        and f.promo_types @> array['playtest']
    );
    if found then
      refresh materialized view app_private.catalog_printing_filter_documents;
      delete from app_private.catalog_filter_count_cache;
    end if;
  end if;
  delete from app_private.card_details_stage where import_run_id=new.id;
  return null;
end;
$$;
revoke all on function app_private.publish_card_details() from public,anon,authenticated,service_role;

