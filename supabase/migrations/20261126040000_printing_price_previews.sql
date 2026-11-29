-- Keep price-row previews on the same admitted, active-printing read surface.
create or replace function public.catalog_card_all_prices(p_printing_id uuid,p_offset integer default 0,p_limit integer default 50)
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
    'imageUri',(select coalesce(f.image_png_uri,f.image_normal_uri,f.image_large_uri,f.image_small_uri)
      from public.catalog_faces f where f.printing_id=p.id order by f.face_index limit 1),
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
