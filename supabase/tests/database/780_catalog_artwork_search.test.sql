begin;
select no_plan();
create function pg_temp.art_id(p_n integer) returns uuid language sql immutable as $$
  select ('78000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,digital,foil_only,nonfoil_only)
select pg_temp.art_id(50),id,'scryfall','artwork-test-set','arttest','Qzxjace Duel Decks',false,false,false
from public.games where code='mtg';
create temporary table art_names(n integer, name text, language text default 'en', active boolean default true);
insert into art_names(n,name,language,active) values
  (1,'Qzxjace','en',true), (2,'Qzxjace Mind Sculptor','en',true),
  (3,'Qzxjace Mind Sculptor','ja',true), (4,'Qzxjace Mind Sculptor','en',true),
  (5,'Other Qzxjace','en',true), (6,'Unrelated Slime','en',true),
  (7,'Qzxjace Retired','en',false), (8,'Qzxjace No image','en',true),
  (9,'Qzxjace Unsafe image','en',true), (10,'Qzxjace Split','en',true);
insert into public.catalog_printings(id,game_id,set_id,source_provider,source_id,collector_number,language,printed_name,digital,finishes,active,is_default_browse)
select pg_temp.art_id(n),game.id,pg_temp.art_id(50),'scryfall','artwork-test-'||n,n::text,fixture.language,fixture.name,false,'{nonfoil}',fixture.active,true
from art_names fixture cross join public.games game where game.code='mtg';
insert into public.catalog_faces(id,printing_id,face_index,name,oracle_text,art_crop_uri)
select gen_random_uuid(),pg_temp.art_id(n),0,name,'Qzxjace appears in these rules.',
  case when n=8 then null when n=9 then 'https://attacker.example/image.jpg'
  else 'https://cards.scryfall.io/art_crop/test-'||n||'.jpg' end from art_names;
insert into public.catalog_faces(id,printing_id,face_index,name,image_normal_uri)
values(gen_random_uuid(),pg_temp.art_id(10),1,'Qzxtelepath Back','https://cards.scryfall.io/normal/test-back.jpg');
insert into public.catalog_import_runs(id,trigger_type,status,completed_at)
values(pg_temp.art_id(99),'fixture','cancelled',now());
insert into public.catalog_printed_faces(printing_id,face_index,name,illustration_id,observed_at,import_run_id)
select pg_temp.art_id(n),0,name,case when n in (2,3) then pg_temp.art_id(200) else pg_temp.art_id(201) end,now(),pg_temp.art_id(99)
from art_names where n in (2,3,4);

select ok(not has_function_privilege('anon','public.catalog_artwork_search(text,integer,integer)','EXECUTE'), 'anonymous artwork search denied');
select ok(not has_function_privilege('service_role','public.catalog_artwork_search(text,integer,integer)','EXECUTE'), 'search has no privileged client bypass');
select set_config('request.jwt.claim.sub','',true);
set local role authenticated;
select throws_ok($$select public.catalog_artwork_search('Qzxjace')$$,'42501','talence_admitted_user_required','unauthenticated calls fail closed');
reset role;
do $$
declare v_user uuid:=gen_random_uuid(); v_invite uuid:=gen_random_uuid();
begin
  insert into app_private.invited_users(id,email,expires_at) values(v_invite,'artwork-search@example.test',now()+interval '1 day');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_user,'authenticated','authenticated','artwork-search@example.test','',now(),
    '{"provider":"email","providers":["email"]}',jsonb_build_object('invited_user_id',v_invite::text),now(),now());
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform public.finalize_admitted_user();
end; $$;
set local role authenticated;
create temporary table artwork_result as select public.catalog_artwork_search('Qzxjace') as result;
select is((select result#>>'{items,0,name}' from artwork_result),'Qzxjace','exact names rank first');
select is((select result#>>'{items,1,name}' from artwork_result),'Qzxjace Mind Sculptor','name prefixes precede contained words');
select is((select jsonb_array_length(result->'items') from artwork_result),6,'same illustrations are grouped, different artwork and both faces remain');
select ok(not exists(select 1 from artwork_result,jsonb_array_elements(result->'items') item where item->>'name'='Unrelated Slime'),
  'set names and rules text cannot admit unrelated artwork');
select ok(not exists(select 1 from artwork_result,jsonb_array_elements(result->'items') item where item->>'printing_id'=pg_temp.art_id(3)::text),
  'English printing represents repeated multilingual illustration');
select ok(exists(select 1 from artwork_result,jsonb_array_elements(result->'items') item where item->>'printing_id'=pg_temp.art_id(4)::text),
  'distinct alternate art for the same named card stays selectable');
select is(public.catalog_artwork_search('  QZXJACE,   mind sculpt  ')->'items',public.catalog_artwork_search('qzxjace mind sculpt')->'items',
  'case, punctuation and repeated whitespace normalize consistently');
select is(public.catalog_artwork_search('mind qzxjace')->'items',public.catalog_artwork_search('qzxjace mind')->'items',
  'every typed name token must match regardless of word order');
select is(jsonb_array_length(public.catalog_artwork_search('Qzxjace unknown')->'items'),0,'an unmatched word does not broaden results');
select is(public.catalog_artwork_search('Qzxjace Split')#>>'{items,1,face_index}','1','other face is included when its card matches');
select is(public.catalog_artwork_search('Qzxtelepath')#>>'{items,1,face_index}','0','searching a back-face name can find the card and both images');
select is(public.catalog_artwork_search('Qzxjace',0,2)->>'next_offset','2','bounded continuation starts after returned artworks');
select is(public.catalog_artwork_search('Qzxjace',4,2)->>'next_offset',null::text,'last batch has no continuation');
select is((select count(distinct item->>'artwork_key') from jsonb_array_elements(
  (public.catalog_artwork_search('Qzxjace',0,2)->'items') || (public.catalog_artwork_search('Qzxjace',2,2)->'items') ||
  (public.catalog_artwork_search('Qzxjace',4,2)->'items')) item),6::bigint,'pagination cannot repeat an illustration across pages');
select throws_ok($$select public.catalog_artwork_search('q')$$,'22023','talence_catalog_artwork_query_invalid','one-character searches rejected');
select throws_ok($$select public.catalog_artwork_search('%%')$$,'22023','talence_catalog_artwork_query_invalid','punctuation cannot become a match-all request');
select throws_ok($$select public.catalog_artwork_search(repeat('q',121))$$,'22023','talence_catalog_artwork_query_invalid','overlong searches rejected');
select throws_ok($$select public.catalog_artwork_search('qzx',-1)$$,'22023','talence_catalog_artwork_query_invalid','negative offset rejected');
select throws_ok($$select public.catalog_artwork_search('qzx',481)$$,'22023','talence_catalog_artwork_query_invalid','unbounded offset rejected');
select throws_ok($$select public.catalog_artwork_search('qzx',0,49)$$,'22023','talence_catalog_artwork_query_invalid','oversized page rejected');
reset role;
select * from finish();
rollback;
