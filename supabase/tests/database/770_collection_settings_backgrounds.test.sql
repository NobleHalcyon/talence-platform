begin;
select no_plan();

create temporary table settings_actors(name text, user_id uuid, workspace_id uuid);
grant select on settings_actors to authenticated;
do $$
declare v_name text; v_user uuid; v_invite uuid;
begin
  foreach v_name in array array['owner', 'viewer', 'other'] loop
    v_user := gen_random_uuid(); v_invite := gen_random_uuid();
    insert into app_private.invited_users(id, email, expires_at)
      values(v_invite, 'collection-settings-' || v_name || '@example.test', now() + interval '1 day');
    insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated',
        'collection-settings-' || v_name || '@example.test', '', now(), '{"provider":"email","providers":["email"]}',
        jsonb_build_object('invited_user_id', v_invite::text), now(), now());
    perform set_config('request.jwt.claim.sub', v_user::text, true);
    perform public.finalize_admitted_user();
    insert into settings_actors select v_name, v_user, default_workspace_id
      from public.profiles where user_id = v_user;
  end loop;
end;
$$;
create function pg_temp.actor_id(p_name text) returns uuid language sql as $$
  select user_id from settings_actors where name = p_name;
$$;
create function pg_temp.workspace_id(p_name text) returns uuid language sql as $$
  select workspace_id from settings_actors where name = p_name;
$$;
insert into public.workspace_memberships(workspace_id, user_id, role, created_by_user_id)
values(pg_temp.workspace_id('owner'), pg_temp.actor_id('viewer'), 'viewer', pg_temp.actor_id('owner'));

insert into public.catalog_sets(id, game_id, source_provider, source_id, code, name, digital, foil_only, nonfoil_only)
select '77000000-0000-4000-8000-000000000010', id, 'scryfall', 'collection-settings-set', 'cset', 'Settings Test', false, false, false
from public.games where code = 'mtg';
insert into public.catalog_printings(id, game_id, set_id, source_provider, source_id, collector_number, language, printed_name, digital, finishes, active, is_default_browse)
select fixture.id, game.id, '77000000-0000-4000-8000-000000000010', 'scryfall', fixture.id::text,
  fixture.number, 'en', fixture.name, false, '{nonfoil}', fixture.active, true
from (values
  ('77000000-0000-4000-8000-000000000011'::uuid, '1', 'Two faces', true),
  ('77000000-0000-4000-8000-000000000012'::uuid, '2', 'Retired printing', false),
  ('77000000-0000-4000-8000-000000000013'::uuid, '3', 'Unsafe image', true)
) as fixture(id, number, name, active) cross join public.games as game where game.code = 'mtg';
insert into public.catalog_faces(id, printing_id, face_index, name, art_crop_uri, image_normal_uri) values
  (gen_random_uuid(), '77000000-0000-4000-8000-000000000011', 0, 'Front artwork', 'https://cards.scryfall.io/art_crop/front/fixture.jpg', null),
  (gen_random_uuid(), '77000000-0000-4000-8000-000000000011', 1, 'Back artwork', null, 'https://cards.scryfall.io/normal/back/fixture.jpg'),
  (gen_random_uuid(), '77000000-0000-4000-8000-000000000012', 0, 'Retired artwork', 'https://cards.scryfall.io/art_crop/retired.jpg', null),
  (gen_random_uuid(), '77000000-0000-4000-8000-000000000013', 0, 'Unsafe artwork', 'https://attacker.example/art.jpg', null);
insert into public.collections(id, workspace_id, game_id, name, slug, created_by_user_id, cover_printing_id)
select '77000000-0000-4000-8000-000000000001', pg_temp.workspace_id('owner'), id,
  'Original collection', 'settings-test', pg_temp.actor_id('owner'), '77000000-0000-4000-8000-000000000011'
from public.games where code = 'mtg';
insert into app_private.collection_backgrounds(id, name, image_path, published_at, active) values
  ('settings-published', 'Published test', '/backgrounds/test.webp', now() - interval '1 day', true),
  ('settings-retired', 'Retired test', '/backgrounds/retired.webp', now() - interval '1 day', false),
  ('settings-future', 'Future test', '/backgrounds/future.webp', now() + interval '1 day', true);

-- This helper executes as the caller, so every test still passes through the real auth guards.
create function pg_temp.save_settings(p_kind text, p_site text default null, p_printing uuid default null, p_face integer default null,
  p_name text default 'Updated collection', p_workspace uuid default null, p_version timestamptz default null)
returns jsonb language sql as $$
  select public.collection_settings_update(coalesce(p_workspace, pg_temp.workspace_id('owner')),
    '77000000-0000-4000-8000-000000000001', p_name, 'Saved description', p_kind, p_site, p_printing, p_face,
    coalesce(p_version, (select updated_at from public.collections where id = '77000000-0000-4000-8000-000000000001')));
$$;
create function pg_temp.overview_background() returns jsonb language sql as $$
  select item->'background' from jsonb_array_elements(public.collection_list(pg_temp.workspace_id('owner'))->'items') item
  where item->>'collection_id'='77000000-0000-4000-8000-000000000001';
$$;

select ok((select relrowsecurity from pg_class where oid = 'app_private.collection_backgrounds'::regclass), 'private registry has RLS');
select ok(not has_table_privilege('authenticated', 'app_private.collection_backgrounds', 'SELECT,INSERT,UPDATE,DELETE'), 'members cannot read or publish directly');
select ok(not has_table_privilege('service_role', 'app_private.collection_backgrounds', 'INSERT,UPDATE,DELETE'), 'service credentials cannot publish backgrounds');
select ok(not has_table_privilege('authenticated', 'public.collections', 'UPDATE'), 'direct collection updates remain denied');
select ok(not has_function_privilege('authenticated', 'app_private.collection_background_json(uuid)', 'EXECUTE'), 'private background lookup is inaccessible');
select ok(not has_function_privilege('anon', 'public.collection_settings_update(uuid,uuid,text,text,text,text,uuid,integer,timestamptz)', 'EXECUTE'), 'anonymous settings writes denied');
select throws_ok($$insert into app_private.collection_backgrounds(id,name,image_path) values('bad-image','Invalid','https://attacker.example/image.jpg')$$,
  '23514', null, 'published assets must use a safe local path');

select set_config('request.jwt.claim.sub', pg_temp.actor_id('owner')::text, true);
set local role authenticated;
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,kind}', 'default', 'existing collection starts with default background');
select is((select count(*) from jsonb_array_elements(public.collection_detail('77000000-0000-4000-8000-000000000001')->'site_backgrounds') as item
  where item->>'id' like 'settings-%'), 1::bigint, 'only active published site backgrounds are listed');
select lives_ok($$select pg_temp.save_settings('site', 'settings-published')$$, 'owner can save a published site background');
select is((select name from public.collections where id = '77000000-0000-4000-8000-000000000001'), 'Updated collection', 'name saved with background');
select is((select description from public.collections where id = '77000000-0000-4000-8000-000000000001'), 'Saved description', 'description saved atomically');
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,image_url}', '/backgrounds/test.webp', 'detail resolves persisted site background');
select is(pg_temp.overview_background(),public.collection_detail('77000000-0000-4000-8000-000000000001')->'background',
  'published backgrounds are identical on the detail page and overview card');
select is((select cover_printing_id::text from public.collections where id = '77000000-0000-4000-8000-000000000001'),
  '77000000-0000-4000-8000-000000000011', 'settings preserve existing cover printing');
select throws_ok($$select pg_temp.save_settings('site', 'settings-retired', p_name=>'Rejected')$$, '22023', 'talence_collection_background_invalid', 'retired backgrounds rejected');
select throws_ok($$select pg_temp.save_settings('site', 'settings-future')$$, '22023', 'talence_collection_background_invalid', 'unpublished future backgrounds rejected');
select throws_ok($$select pg_temp.save_settings('site', 'not-found')$$, '22023', 'talence_collection_background_invalid', 'unknown site backgrounds rejected');
select throws_ok($$select pg_temp.save_settings('default', 'settings-published')$$, '22023', 'talence_collection_background_invalid', 'mixed source fields rejected');
select throws_ok($$select pg_temp.save_settings('default', p_name=>'')$$, '22023', 'talence_collection_input_invalid', 'blank names rejected');
select throws_ok($$select pg_temp.save_settings('default', p_version=>now()-interval '1 day', p_name=>'Stale')$$,
  '40001', 'talence_collection_stale', 'stale edits rejected');
select is((select name from public.collections where id = '77000000-0000-4000-8000-000000000001'), 'Updated collection', 'rejected edits cannot partially change metadata');
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,site_id}', 'settings-published', 'rejected edits preserve the saved background');
select throws_ok($$select pg_temp.save_settings('default', p_workspace=>pg_temp.workspace_id('other'))$$,
  '42501', 'talence_collection_access_denied', 'caller cannot substitute another workspace');
select lives_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000011', 1)$$, 'second face with normal image fallback can be selected');
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,image_url}',
  'https://cards.scryfall.io/normal/back/fixture.jpg', 'readback uses exact saved printing and face');
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,label}', 'Back artwork', 'readback labels the selected face');
select is(pg_temp.overview_background(),public.collection_detail('77000000-0000-4000-8000-000000000001')->'background',
  'saving an exact card face updates both authorized read surfaces');
select throws_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000011', null)$$, '22023', 'talence_collection_background_invalid', 'missing face rejected');
select throws_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000011', 2)$$, '22023', 'talence_collection_background_invalid', 'nonexistent face rejected');
select throws_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000012', 0)$$, '22023', 'talence_collection_background_invalid', 'inactive printing rejected');
select throws_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000013', 0)$$, '22023', 'talence_collection_background_invalid', 'untrusted catalog URL rejected');
reset role;

select set_config('request.jwt.claim.sub', pg_temp.actor_id('viewer')::text, true);
set local role authenticated;
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,label}', 'Back artwork', 'workspace viewers see the shared selection');
select throws_ok($$select pg_temp.save_settings('default')$$, '42501', null, 'viewers cannot change settings');
reset role;
update public.workspace_memberships set role='editor' where workspace_id=pg_temp.workspace_id('owner') and user_id=pg_temp.actor_id('viewer');
set local role authenticated;
select lives_ok($$select pg_temp.save_settings('printing', null, '77000000-0000-4000-8000-000000000011', 0)$$, 'workspace editor can change settings');
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,image_url}',
  'https://cards.scryfall.io/art_crop/front/fixture.jpg', 'art crop is preferred when present');
reset role;
select set_config('request.jwt.claim.sub', pg_temp.actor_id('other')::text, true);
set local role authenticated;
select throws_ok($$select public.collection_detail('77000000-0000-4000-8000-000000000001')$$, '42501', null, 'other workspace cannot read collection settings');
select throws_ok($$select pg_temp.save_settings('default')$$, '42501', null, 'other workspace cannot change collection settings');
reset role;

select set_config('request.jwt.claim.sub', pg_temp.actor_id('owner')::text, true);
update public.catalog_printings set active=false where id='77000000-0000-4000-8000-000000000011';
set local role authenticated;
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,image_url}', null::text, 'retired catalog art falls back without exposing a stale URL');
select lives_ok($$select pg_temp.save_settings('site', 'settings-published')$$, 'unavailable saved background can be replaced');
reset role;
update app_private.collection_backgrounds set active=false where id='settings-published';
set local role authenticated;
select is(public.collection_detail('77000000-0000-4000-8000-000000000001')#>>'{background,image_url}', null::text, 'withdrawn site backgrounds also fall back');
select is(pg_temp.overview_background()->>'image_url',null::text,'withdrawn backgrounds also disappear from overview cards');
select lives_ok($$select pg_temp.save_settings('default')$$, 'default background can be restored');
select ok((select background_kind='default' and background_site_id is null and background_printing_id is null and background_face_index is null
  from public.collections where id='77000000-0000-4000-8000-000000000001'), 'switching sources clears all previous references');
reset role;
update public.collections set status='archived', archived_at=now() where id='77000000-0000-4000-8000-000000000001';
set local role authenticated;
select throws_ok($$select pg_temp.save_settings('default')$$, '55000', null, 'archived collections cannot be edited');
reset role;

select * from finish();
rollback;
