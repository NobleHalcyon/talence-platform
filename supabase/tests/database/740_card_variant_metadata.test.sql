begin;
select no_plan();

create temporary table card_test_actor(user_id uuid, workspace_id uuid);
grant select on card_test_actor to authenticated;
do $$
declare v_user uuid:=gen_random_uuid(); v_invite uuid:=gen_random_uuid();
begin
  insert into app_private.invited_users(id,email,expires_at) values(v_invite,'variant-card@example.test',now()+interval '1 day');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_user,'authenticated','authenticated','variant-card@example.test','',now(),
    '{"provider":"email","providers":["email"]}',jsonb_build_object('invited_user_id',v_invite::text),now(),now());
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform public.finalize_admitted_user();
  insert into card_test_actor select v_user,workspace_id from public.workspace_memberships where user_id=v_user;
  insert into public.platform_user_roles(user_id,role) values(v_user,'platform_admin');
end; $$;
create function pg_temp.card_id(p_n integer) returns uuid language sql immutable as $$
  select ('74000000-0000-4000-8000-'||lpad(p_n::text,12,'0'))::uuid;
$$;
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,digital,foil_only,nonfoil_only)
select pg_temp.card_id(10),id,'scryfall','variant-test-set','varianttest','Unified Test Set',false,false,false from public.games where code='mtg';
insert into public.catalog_cards(id,game_id,source_provider,source_id,name,normalized_name,mana_cost,mana_value,type_line,oracle_text,color_identity)
select pg_temp.card_id(1),id,'scryfall','variant-test-card','Unified Card','unified card','{1}{U}',2,'Creature — Wizard','Current Oracle wording.','{U}' from public.games where code='mtg';
insert into public.catalog_printings(id,game_id,card_id,set_id,source_provider,source_id,collector_number,language,printed_name,digital,finishes,is_default_browse)
select pg_temp.card_id(v.n),g.id,pg_temp.card_id(1),pg_temp.card_id(10),'scryfall','variant-test-'||v.n,v.num,v.lang,'Unified Card',false,v.finishes::public.card_finish[],v.lang='en'
from public.games g cross join (values
  (101,'1','en','{nonfoil,foil}'),(102,'1','ja','{nonfoil,foil}'),(103,'2','ja','{nonfoil}'),(104,'3','en','{nonfoil}')
) v(n,num,lang,finishes) where g.code='mtg';
insert into public.catalog_faces(id,printing_id,face_index,name,mana_cost,type_line,oracle_text)
select gen_random_uuid(),pg_temp.card_id(n),0,'Unified Card','{1}{U}','Creature — Wizard','Current Oracle wording.' from generate_series(101,104) n;
update public.catalog_faces set image_png_uri='https://cards.scryfall.io/png/front/test.png',
  image_normal_uri='https://cards.scryfall.io/normal/front/test.jpg' where printing_id=pg_temp.card_id(101);
insert into public.catalog_legalities(card_id,format_code,legality) values(pg_temp.card_id(1),'commander','legal');

update public.catalog_state set sync_enabled=true where singleton_id=1;
create temporary table variant_run(id uuid);
insert into variant_run select (public.admin_queue_integration_sync((select workspace_id from card_test_actor),'mtgjson_prices')->>'import_run_id')::uuid;
select app_private.begin_price_import((select id from variant_run),'variant-test');
select app_private.prepare_price_import((select id from variant_run),'variant-test-source');
create function pg_temp.variant_payload(p_n integer) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('printing_id',pg_temp.card_id(p_n),'face_index',0,'name','Unified Card',
    'mana_cost','{1}{U}','mana_value',2,'type_line',case when p_n<>101 then 'Summon Wizard' end,
    'rules_text',case when p_n<>101 then 'Original printed wording.' end,'rulings','[]'::jsonb,'observed_at','2026-07-02T00:00:00Z',
    'mtgjson_id',pg_temp.card_id(p_n+200),'illustration_id',pg_temp.card_id(900),
    'variation_ids',case when p_n=101 then jsonb_build_array(pg_temp.card_id(304)) else jsonb_build_array(pg_temp.card_id(301)) end,
    'promo_types',jsonb_build_array('galaxyfoil'),'is_textless',false,'is_full_art',false));
$$;
select throws_ok($$select app_private.stage_card_details((select id from variant_run),jsonb_set(pg_temp.variant_payload(101),'{0,mtgjson_id}','"not-a-uuid"'))$$,
  '22023','talence_card_variant_metadata_invalid','invalid provider UUID rejected before staging');
select throws_ok($$select app_private.stage_card_details((select id from variant_run),jsonb_set(pg_temp.variant_payload(101),'{0,promo_types}','[42]'))$$,
  '22023','talence_card_variant_metadata_invalid','non-string treatment rejected');
select throws_ok($$select app_private.stage_card_details((select id from variant_run),jsonb_set(pg_temp.variant_payload(101),'{0,is_textless}','"false"'))$$,
  '22023','talence_card_variant_metadata_invalid','boolean metadata is not coerced from text');
select is(app_private.stage_card_details((select id from variant_run),pg_temp.variant_payload(101)||pg_temp.variant_payload(102)||jsonb_set(pg_temp.variant_payload(104),'{0,promo_types}','["playtest"]')),3,
  'exact face metadata stages with variation links');
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),0,'variant metadata stays invisible until success');
select is((select is_default_browse from public.catalog_printings where id=pg_temp.card_id(104)),true,'staged playtest evidence does not change browse scope');
select app_private.stage_price_import((select id from variant_run),jsonb_build_array(jsonb_build_object('printing_id',pg_temp.card_id(101),
  'market','cardkingdom','price_kind','retail','currency','USD','finish','nonfoil','amount','2.00','observed_at','2026-07-02T00:00:00Z','date_only',true)));
select lives_ok($$select app_private.finish_price_import((select id from variant_run))$$,'metadata publishes on successful import');
select is((select is_default_browse from public.catalog_printings where id=pg_temp.card_id(104)),false,'new playtest tags change browse scope on successful publication');
select is((select promo_types from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),'{galaxyfoil}'::text[],'provider treatments survive atomic publication');
select is((select rules_text from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),null,'recovery never overwrites the exact provider record');
set local role authenticated;
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text','Original printed wording.','linked identical-art variant supplies the missing original text');
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'sourcePrintingId',pg_temp.card_id(104)::text,'original text source is explicit');
select is((select v->'promo_types' from jsonb_array_elements(public.catalog_unified_detail(pg_temp.card_id(101))->'variants') v where v->>'id'=pg_temp.card_id(101)::text),'["galaxyfoil"]'::jsonb,'admitted detail exposes the treatment');
reset role;

update public.catalog_printed_faces set variation_ids='{}' where printing_id=pg_temp.card_id(104);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'one-way variation link cannot supply wording');
update public.catalog_printed_faces set variation_ids=array[pg_temp.card_id(301)],illustration_id=pg_temp.card_id(901) where printing_id=pg_temp.card_id(104);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'different artwork cannot supply wording');
update public.catalog_printed_faces set illustration_id=pg_temp.card_id(900) where printing_id=pg_temp.card_id(104);
update public.catalog_printings set language='fr' where id=pg_temp.card_id(104);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'a foreign variant cannot supply English printed wording');
update public.catalog_printings set language='en',active=false where id=pg_temp.card_id(104);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'inactive variants cannot supply wording');
update public.catalog_printings set active=true where id=pg_temp.card_id(104);
update public.catalog_printed_faces set is_textless=true where printing_id=pg_temp.card_id(101);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'textless cards do not inherit text from another variant');
update public.catalog_printed_faces set is_textless=false,variation_ids=array[pg_temp.card_id(304),pg_temp.card_id(302)] where printing_id=pg_temp.card_id(101);
update public.catalog_printings set language='en' where id=pg_temp.card_id(102);
update public.catalog_printed_faces set rules_text='Different original wording.' where printing_id=pg_temp.card_id(102);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text',null,'conflicting same-art variations do not invent an original text');
update public.catalog_printed_faces set rules_text='Original printed wording.' where printing_id=pg_temp.card_id(102);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text','Original printed wording.','multiple agreeing variations can supply original text');
update public.catalog_printed_faces set type_line='Exact original type',rules_text='Exact original text' where printing_id=pg_temp.card_id(101);
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text','Exact original text','exact text always takes priority');
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'sourcePrintingId',null,'exact wording has no borrowed provenance');

truncate variant_run;
insert into variant_run select (public.admin_queue_integration_sync((select workspace_id from card_test_actor),'mtgjson_prices')->>'import_run_id')::uuid;
select app_private.begin_price_import((select id from variant_run),'variant-test-failed');
select app_private.prepare_price_import((select id from variant_run),'variant-failed-source');
select app_private.stage_card_details((select id from variant_run),jsonb_set(pg_temp.variant_payload(101),'{0,promo_types}','["playtest"]'));
select app_private.catalog_fail_import((select id from variant_run),'fixture_failure','Expected test failure.');
select is((select is_default_browse from public.catalog_printings where id=pg_temp.card_id(101)),true,'failed metadata publication cannot hide a card');
select * from finish();
rollback;
