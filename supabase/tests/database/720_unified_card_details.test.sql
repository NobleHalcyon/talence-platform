begin;
select no_plan();

create temporary table card_test_actor(user_id uuid, workspace_id uuid);
grant select on card_test_actor to authenticated;
do $$
declare v_user uuid:=gen_random_uuid(); v_invite uuid:=gen_random_uuid();
begin
  insert into app_private.invited_users(id,email,expires_at) values(v_invite,'unified-card@example.test',now()+interval '1 day');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_user,'authenticated','authenticated','unified-card@example.test','',now(),
    '{"provider":"email","providers":["email"]}',jsonb_build_object('invited_user_id',v_invite::text),now(),now());
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform public.finalize_admitted_user();
  insert into card_test_actor select v_user,workspace_id from public.workspace_memberships where user_id=v_user;
  insert into public.platform_user_roles(user_id,role) values(v_user,'platform_admin');
end; $$;
create function pg_temp.card_id(p_n integer) returns uuid language sql immutable as $$
  select ('72000000-0000-4000-8000-'||lpad(p_n::text,12,'0'))::uuid;
$$;
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,digital,foil_only,nonfoil_only)
select pg_temp.card_id(10),id,'scryfall','unified-test-set','unifiedtest','Unified Test Set',false,false,false from public.games where code='mtg';
insert into public.catalog_cards(id,game_id,source_provider,source_id,name,normalized_name,mana_cost,mana_value,type_line,oracle_text,color_identity)
select pg_temp.card_id(1),id,'scryfall','unified-test-card','Unified Card','unified card','{1}{U}',2,'Creature — Wizard','Current Oracle wording.','{U}' from public.games where code='mtg';
insert into public.catalog_printings(id,game_id,card_id,set_id,source_provider,source_id,collector_number,language,printed_name,digital,finishes,is_default_browse)
select pg_temp.card_id(v.n),g.id,pg_temp.card_id(1),pg_temp.card_id(10),'scryfall','unified-test-'||v.n,v.num,v.lang,'Unified Card',false,v.finishes::public.card_finish[],v.lang='en'
from public.games g cross join (values
  (101,'1','en','{nonfoil,foil}'),(102,'1','ja','{nonfoil,foil}'),(103,'2','ja','{nonfoil}'),(104,'3','en','{nonfoil}')
) v(n,num,lang,finishes) where g.code='mtg';
insert into public.catalog_faces(id,printing_id,face_index,name,mana_cost,type_line,oracle_text)
select gen_random_uuid(),pg_temp.card_id(n),0,'Unified Card','{1}{U}','Creature — Wizard','Current Oracle wording.' from generate_series(101,104) n;
update public.catalog_faces set image_png_uri='https://cards.scryfall.io/png/front/test.png',
  image_normal_uri='https://cards.scryfall.io/normal/front/test.jpg' where printing_id=pg_temp.card_id(101);
insert into public.catalog_legalities(card_id,format_code,legality) values(pg_temp.card_id(1),'commander','legal');

select ok((select relrowsecurity from pg_class where oid='public.catalog_printed_faces'::regclass),'printed faces have RLS');
select ok(not has_table_privilege('authenticated','public.catalog_printed_faces','SELECT,INSERT,UPDATE,DELETE'),'human metadata access is RPC only');
select ok(not has_table_privilege('service_role','public.catalog_printed_faces','INSERT,UPDATE,DELETE'),'worker metadata writes require the staging functions');
select ok(not has_function_privilege('authenticated','app_private.stage_card_details(uuid,jsonb)','EXECUTE'),'humans cannot stage printed data');
select ok(not has_function_privilege('anon','public.catalog_unified_detail(uuid,uuid,text,text)','EXECUTE'),'anonymous detail access denied');
select ok(not has_function_privilege('anon','public.catalog_card_market_data(uuid,text,integer)','EXECUTE'),'anonymous market access denied');
select ok(not has_function_privilege('anon','public.catalog_card_all_prices(uuid,integer,integer)','EXECUTE'),'anonymous all-prices access denied');

update public.catalog_state set sync_enabled=true where singleton_id=1;
create temporary table card_test_runs(kind text,id uuid);
insert into card_test_runs select 'good',(public.admin_queue_integration_sync((select workspace_id from card_test_actor),'mtgjson_prices')->>'import_run_id')::uuid;
create function pg_temp.card_run(p_kind text) returns uuid language sql as $$ select id from card_test_runs where kind=p_kind $$;
create function pg_temp.printed_payload(p_n integer,p_name text default 'Printed name') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('printing_id',pg_temp.card_id(p_n),'face_index',0,'name',p_name,'mana_cost','{1}{U}','mana_value','2',
    'type_line','Summon Wizard','rules_text','Original printed wording.','rulings',jsonb_build_array(jsonb_build_object('date','2026-07-01','text','A ruling.')),
    'observed_at','2026-07-02T00:00:00Z'));
$$;
select app_private.begin_price_import(pg_temp.card_run('good'),'card-test');
select app_private.prepare_price_import(pg_temp.card_run('good'),'unified-test-details');
select throws_ok($$select app_private.stage_card_details(pg_temp.card_run('good'),'[]')$$,'22023','talence_card_details_batch_invalid','empty batch rejected');
select throws_ok($$select app_private.stage_card_details(pg_temp.card_run('good'),pg_temp.printed_payload(101,''))$$,'22023','talence_card_details_row_invalid','invalid face rejected');
select is(app_private.stage_card_details(pg_temp.card_run('good'),pg_temp.printed_payload(199)),0,'unknown printing never matched by name');
select is(app_private.stage_card_details(pg_temp.card_run('good'),pg_temp.printed_payload(101)),1,'exact printing face is staged');
select is(app_private.stage_card_details(pg_temp.card_run('good'),jsonb_set(pg_temp.printed_payload(104),'{0,mana_value}','1000000')),1,'million-mana cards such as Gleemax remain supported');
select lives_ok($$select app_private.stage_card_details(pg_temp.card_run('good'),jsonb_set(pg_temp.printed_payload(104),'{0,rulings,0,date}',to_jsonb((current_date+7)::text)))$$,'provider ruling effective dates may be in the future');
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),0,'staged metadata is invisible');
select app_private.stage_price_import(pg_temp.card_run('good'),jsonb_build_array(jsonb_build_object('printing_id',pg_temp.card_id(101),
  'market','cardkingdom','price_kind','retail','currency','USD','finish','nonfoil','amount','2.00','observed_at','2026-07-02T00:00:00Z','date_only',true)));
update public.catalog_state set sync_enabled=false where singleton_id=1;
select throws_ok($$select app_private.finish_price_import(pg_temp.card_run('good'))$$,'55000','talence_catalog_sync_disabled','kill switch blocks metadata and prices together');
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),0,'blocked publication leaves metadata unchanged');
update public.catalog_state set sync_enabled=true where singleton_id=1;
select lives_ok($$select app_private.finish_price_import(pg_temp.card_run('good'))$$,'prices and metadata publish in one transaction');
select is((select name from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),'Printed name','original metadata published');
select is((select mana_value from public.catalog_printed_faces where printing_id=pg_temp.card_id(104)),1000000::numeric,'million-mana printed value publishes without clipping');
select is((select count(*)::integer from app_private.card_details_stage where import_run_id=pg_temp.card_run('good')),0,'successful metadata stage purged');
insert into card_test_runs select 'failed',(public.admin_queue_integration_sync((select workspace_id from card_test_actor),'mtgjson_prices')->>'import_run_id')::uuid;
select app_private.begin_price_import(pg_temp.card_run('failed'),'card-test');
select app_private.prepare_price_import(pg_temp.card_run('failed'),'unified-test-failed');
select app_private.stage_card_details(pg_temp.card_run('failed'),pg_temp.printed_payload(101,'Unpublished name'));
select app_private.catalog_fail_import(pg_temp.card_run('failed'),'fixture_failure','Expected test failure.');
select is((select count(*)::integer from app_private.card_details_stage where import_run_id=pg_temp.card_run('failed')),0,'failed metadata stage purged');
select is((select name from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),'Printed name','failed metadata cannot replace published wording');

-- Three refreshes inside 24h must compare to the older daily observation, not the previous refresh.
insert into public.price_observations(printing_id,feed,market,price_kind,currency,finish,amount,observed_at)
select pg_temp.card_id(101),'tcgcsv','tcgplayer','market','USD','nonfoil',v.amount,now()-v.age
from (values (10,interval '3 days'),(11,interval '1 day 2 hours'),(15,interval '2 hours'),(12,interval '1 hour')) v(amount,age);
insert into public.price_observations(printing_id,feed,market,price_kind,currency,finish,amount,observed_at)
select pg_temp.card_id(101),'mtgjson','cardkingdom','retail','USD','nonfoil',v.amount,now()-v.age
from (values (30,interval '4 days'),(20,interval '1 hour')) v(amount,age);
insert into public.price_observations(printing_id,feed,market,price_kind,currency,finish,amount,observed_at) values
  (pg_temp.card_id(101),'tcgcsv','tcgplayer','low','USD','nonfoil',1,now()),
  (pg_temp.card_id(101),'mtgjson','tcgplayer','retail','USD','nonfoil',2,now()),
  (pg_temp.card_id(101),'mtgjson','cardkingdom','buylist','USD','nonfoil',3,now()),
  (pg_temp.card_id(101),'scryfall','tcgplayer','estimate','USD','nonfoil',13,now()),
  (pg_temp.card_id(101),'tcgcsv','tcgplayer','market','USD','foil',40,now()),
  (pg_temp.card_id(102),'tcgcsv','tcgplayer','market','USD','nonfoil',99,now()),
  (pg_temp.card_id(104),'tcgcsv','tcgplayer','market','USD','nonfoil',0,now());

set local role authenticated;
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printing'->>'printing_id',pg_temp.card_id(101)::text,'detail resolves requested printing');
select is(public.catalog_unified_detail(pg_temp.card_id(101))->'printed'->0->>'text','Original printed wording.','printed wording remains distinct');
select is(jsonb_array_length(public.catalog_unified_detail(pg_temp.card_id(102))->'printed'),0,'foreign printed wording not substituted from English');
select is(jsonb_array_length(public.catalog_unified_detail(pg_temp.card_id(102))->'rulings'),1,'Oracle rulings shared across printings');
select is(jsonb_array_length(public.catalog_unified_detail(pg_temp.card_id(101))->'variants'),4,'set choices include available collector numbers and languages');
select is(public.catalog_unified_detail(p_card_id=>pg_temp.card_id(1),p_set_code=>'unifiedtest',p_language=>'ja')->'printing'->>'language','ja','set navigation honors preferred language');
select throws_ok($$select public.catalog_unified_detail()$$,'22023','talence_card_detail_arguments_invalid','ambiguous or missing identity rejected');
select throws_ok($$select public.catalog_card_market_data(pg_temp.card_id(101),'foil',10000)$$,'22023','talence_card_market_filters_invalid','chart ranges bounded');
select throws_ok($$select public.catalog_card_all_prices(pg_temp.card_id(101),-1)$$,'22023','talence_card_prices_page_invalid','negative pagination rejected');
select is((public.catalog_card_market_data(pg_temp.card_id(101))->'prices'->'tcgplayer'->>'amount')::numeric,12::numeric,'TCGplayer quote uses market, not retail or low');
select is((public.catalog_card_market_data(pg_temp.card_id(101))->'prices'->'tcgplayer'->>'previous_amount')::numeric,11::numeric,'frequent refresh compares to at least 24h earlier');
select is((public.catalog_card_market_data(pg_temp.card_id(101))->'prices'->'cardkingdom'->>'previous_amount')::numeric,30::numeric,'sparse refresh uses older previous observation');
select is((public.catalog_card_market_data(pg_temp.card_id(101))->'prices'->'cardkingdom'->>'amount')::numeric,20::numeric,'Card Kingdom uses retail, not buylist');
select is(public.catalog_card_market_data(pg_temp.card_id(101))->'prices'->'scryfall'->>'previous_amount',null,'single observation has no invented trend');
select is((public.catalog_card_market_data(pg_temp.card_id(101),'foil')->'prices'->'tcgplayer'->>'amount')::numeric,40::numeric,'foil series is distinct');
select is((public.catalog_card_market_data(pg_temp.card_id(104))->'prices'->'tcgplayer'->>'amount')::numeric,0::numeric,'real zero price retained');
select is(public.catalog_card_market_data(pg_temp.card_id(104))->'prices'->'cardkingdom','null'::jsonb,'missing price remains null');
select is(public.catalog_card_market_data(pg_temp.card_id(102))->>'history_printing_id',pg_temp.card_id(101)::text,'foreign history uses same set and collector English printing');
select is((public.catalog_card_market_data(pg_temp.card_id(102))->'prices'->'tcgplayer'->>'amount')::numeric,99::numeric,'foreign header price stays exact');
select is(public.catalog_card_market_data(pg_temp.card_id(102))->'points',public.catalog_card_market_data(pg_temp.card_id(101))->'points','English fallback has the same history series');
select is(public.catalog_card_market_data(pg_temp.card_id(103))->>'history_printing_id',null,'missing English counterpart never falls back to a different number');
select is(jsonb_array_length(public.catalog_card_market_data(pg_temp.card_id(103))->'points'),0,'missing English counterpart has no invented chart');
select is(jsonb_array_length(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows'),4,'all-prices expands finishes and suppresses foreign equivalents');
select is((select r->>'imageUri' from jsonb_array_elements(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows') r where r->>'id'=pg_temp.card_id(101)::text and r->>'finish'='nonfoil'),
  'https://cards.scryfall.io/png/front/test.png','preview image belongs to the exact printing and prefers transparent PNG');
select is((select r->>'imageUri' from jsonb_array_elements(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows') r where r->>'id'=pg_temp.card_id(103)::text),null,'missing preview remains missing');
select is((select (r->'prices'->'tcgplayer'->>'previous_amount')::numeric from jsonb_array_elements(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows') r where r->>'id'=pg_temp.card_id(101)::text and r->>'finish'='nonfoil'),11::numeric,'all-prices rows share the genuine daily comparison baseline');
select is((select count(*)::integer from jsonb_array_elements(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows') r where r->>'id'=pg_temp.card_id(102)::text),0,'translated equivalent omitted');
select is((select count(*)::integer from jsonb_array_elements(public.catalog_card_all_prices(pg_temp.card_id(101))->'rows') r where r->>'id'=pg_temp.card_id(103)::text),1,'foreign-only collector number retained');
select is(jsonb_array_length(public.catalog_card_all_prices(pg_temp.card_id(101),0,1)->'rows'),2,'all-prices uses bounded lookahead');
reset role;
-- Even heavily reprinted cards retain the selected old set within the bounded selector.
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,digital,released_at)
select pg_temp.card_id(n),g.id,'scryfall','selector-set-'||n,'sel'||n,'Selector Set '||n,false,current_date
from public.games g cross join generate_series(2000,2512) n where g.code='mtg';
insert into public.catalog_printings(id,game_id,card_id,set_id,source_provider,source_id,collector_number,language,digital,finishes,is_default_browse)
select pg_temp.card_id(n+1000),g.id,pg_temp.card_id(1),pg_temp.card_id(n),'scryfall','selector-print-'||n,'1','en',false,'{nonfoil}',true
from public.games g cross join generate_series(2000,2512) n where g.code='mtg';
set local role authenticated;
select is(jsonb_array_length(public.catalog_unified_detail(pg_temp.card_id(101))->'sets'),512,'set selector remains bounded');
select is((select count(*)::integer from jsonb_array_elements(public.catalog_unified_detail(pg_temp.card_id(101))->'sets') s where s->>'id'=pg_temp.card_id(10)::text),1,'selected old set remains in a heavily reprinted card selector');
reset role;
grant select on public.catalog_printed_faces to authenticated;
set local role authenticated;
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),1,'RLS permits admitted reference-data reads');
reset role;
update public.catalog_printings set active=false where id=pg_temp.card_id(101);
set local role authenticated;
select is(public.catalog_unified_detail(pg_temp.card_id(101)),null,'inactive detail hidden');
select is(public.catalog_card_market_data(pg_temp.card_id(101)),null,'inactive market hidden');
select is(public.catalog_card_all_prices(pg_temp.card_id(101)),null,'inactive all-prices hidden');
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),0,'RLS hides inactive printing metadata');
reset role;
update public.catalog_printings set active=true where id=pg_temp.card_id(101);
update public.profiles set status='suspended' where user_id=(select user_id from card_test_actor);
set local role authenticated;
select is((select count(*)::integer from public.catalog_printed_faces where printing_id=pg_temp.card_id(101)),0,'RLS denies suspended readers');
select throws_ok($$select public.catalog_unified_detail(pg_temp.card_id(101))$$,'42501','talence_admitted_user_required','suspended detail denied');
select throws_ok($$select public.catalog_card_market_data(pg_temp.card_id(101))$$,'42501','talence_admitted_user_required','suspended market denied');
select throws_ok($$select public.catalog_card_all_prices(pg_temp.card_id(101))$$,'42501','talence_admitted_user_required','suspended all-prices denied');
reset role;
select * from finish();
rollback;
