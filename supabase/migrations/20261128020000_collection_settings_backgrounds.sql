-- Published backgrounds are site-owned configuration. Only privileged deployment
-- tooling writes this private registry; members choose an ID on their collection.
create table app_private.collection_backgrounds (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  image_path text not null check (image_path ~ '^/backgrounds/[A-Za-z0-9/_-]+\.(avif|webp|png|jpg|jpeg|svg)$'),
  published_at timestamptz not null default statement_timestamp(),
  active boolean not null default true
);
alter table app_private.collection_backgrounds enable row level security;
revoke all on app_private.collection_backgrounds from public, anon, authenticated, service_role;

alter table public.collections
  add column background_kind text not null default 'default',
  add column background_site_id text references app_private.collection_backgrounds(id) on delete restrict,
  add column background_printing_id uuid references public.catalog_printings(id) on delete restrict,
  add column background_face_index smallint,
  add constraint collections_background_valid check (
    (background_kind = 'default' and background_site_id is null and background_printing_id is null and background_face_index is null)
    or (background_kind = 'site' and background_site_id is not null and background_printing_id is null and background_face_index is null)
    or (background_kind = 'printing' and background_site_id is null and background_printing_id is not null and background_face_index is not null and background_face_index between 0 and 15)
  );

create function app_private.collection_background_json(p_collection_id uuid)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object(
    'kind', collection.background_kind,
    'site_id', collection.background_site_id,
    'printing_id', collection.background_printing_id,
    'face_index', collection.background_face_index,
    'label', case collection.background_kind when 'site' then site.name when 'printing' then face.name else 'Default Talence' end,
    'image_url', case collection.background_kind when 'site' then site.image_path
      when 'printing' then coalesce(
        case when face.art_crop_uri like 'https://cards.scryfall.io/%' then face.art_crop_uri end,
        case when face.image_normal_uri like 'https://cards.scryfall.io/%' then face.image_normal_uri end
      ) else null end
  )
  from public.collections as collection
  left join app_private.collection_backgrounds as site on site.id = collection.background_site_id
    and site.active and site.published_at <= statement_timestamp()
  left join public.catalog_printings as printing on printing.id = collection.background_printing_id and printing.active
  left join public.catalog_faces as face on face.printing_id = printing.id and face.face_index = collection.background_face_index
  where collection.id = p_collection_id;
$$;
revoke all on function app_private.collection_background_json(uuid) from public, anon, authenticated, service_role;

create function public.collection_settings_update(
  p_workspace_id uuid,
  p_collection_id uuid,
  p_name text,
  p_description text,
  p_background_kind text,
  p_background_site_id text,
  p_background_printing_id uuid,
  p_background_face_index integer,
  p_expected_updated_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_collection public.collections;
begin
  perform app_private.assert_human_collection_role(p_collection_id, 'editor', true);
  select * into v_collection from public.collections where id = p_collection_id for update;
  if p_workspace_id is null or v_collection.workspace_id <> p_workspace_id then
    raise exception using errcode = '42501', message = 'talence_collection_access_denied';
  end if;
  if v_collection.status <> 'active' then
    raise exception using errcode = '55000', message = 'talence_collection_not_active';
  end if;
  if p_expected_updated_at is null or v_collection.updated_at <> p_expected_updated_at then
    raise exception using errcode = '40001', message = 'talence_collection_stale';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120
    or char_length(p_description) > 4000 then
    raise exception using errcode = '22023', message = 'talence_collection_input_invalid';
  end if;
  if p_background_kind = 'default' and p_background_site_id is null
    and p_background_printing_id is null and p_background_face_index is null then
    null;
  elsif p_background_kind = 'site' and p_background_site_id is not null
    and p_background_printing_id is null and p_background_face_index is null then
    perform 1 from app_private.collection_backgrounds where id = p_background_site_id
      and active and published_at <= statement_timestamp() for share;
    if not found then
      raise exception using errcode = '22023', message = 'talence_collection_background_invalid';
    end if;
  elsif p_background_kind = 'printing' and p_background_site_id is null
    and p_background_printing_id is not null and p_background_face_index between 0 and 15 then
    perform 1 from public.catalog_printings as printing
      join public.catalog_faces as face on face.printing_id = printing.id
      where printing.id = p_background_printing_id and printing.active
        and face.face_index = p_background_face_index
        and (face.art_crop_uri like 'https://cards.scryfall.io/%' or face.image_normal_uri like 'https://cards.scryfall.io/%')
      for share of printing, face;
    if not found then
      raise exception using errcode = '22023', message = 'talence_collection_background_invalid';
    end if;
  else
    raise exception using errcode = '22023', message = 'talence_collection_background_invalid';
  end if;

  update public.collections set name = btrim(p_name), description = nullif(btrim(p_description), ''),
    background_kind = p_background_kind, background_site_id = p_background_site_id,
    background_printing_id = p_background_printing_id, background_face_index = p_background_face_index
  where id = p_collection_id;
  return jsonb_build_object('collection', app_private.collection_mutation_json(p_collection_id),
    'background', app_private.collection_background_json(p_collection_id));
end;
$$;
revoke all on function public.collection_settings_update(uuid,uuid,text,text,text,text,uuid,integer,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.collection_settings_update(uuid,uuid,text,text,text,text,uuid,integer,timestamptz)
  to authenticated;

create or replace function public.collection_detail(p_collection_id uuid, p_currency text default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
declare v_result jsonb; v_backgrounds jsonb; v_summary jsonb;
begin
  v_result := app_private.collection_detail(p_collection_id, p_currency);
  if exists (
    select 1 from public.deck_inventory_sources as source join public.decks as deck on deck.id = source.deck_id
    where source.collection_id = p_collection_id and deck.status <> 'deleted'::public.resource_status
  ) then v_result := jsonb_set(v_result, '{permissions,can_delete}', 'false'::jsonb, true); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', site.id, 'name', site.name, 'image_url', site.image_path)
    order by site.name, site.id), '[]'::jsonb) into v_backgrounds
  from (select id, name, image_path from app_private.collection_backgrounds
    where active and published_at <= statement_timestamp() order by name, id limit 100) as site;
  v_summary := v_result -> 'summary';
  return v_result || jsonb_build_object(
    'background', app_private.collection_background_json(p_collection_id),
    'site_backgrounds', v_backgrounds,
    'value_yesterday', case when v_summary ->> 'estimated_value' is not null
      and (v_summary ->> 'unpriced_quantity')::bigint = 0
      and v_summary -> 'price_providers' = '["scryfall"]'::jsonb
      then app_private.collection_value_yesterday(p_collection_id, v_summary ->> 'currency') else null end
  );
end;
$$;

notify pgrst, 'reload schema';
