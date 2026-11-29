begin;
select no_plan();
create function pg_temp.scope_id(p_n integer) returns uuid language sql immutable as $$
  select ('75000000-0000-4000-8000-'||lpad(p_n::text,12,'0'))::uuid;
$$;
create temporary table scope_cards(n integer,name text,layout text,default_browse boolean);
insert into scope_cards values
  (1,'Qzxsupplemental Qzxscope Ordinary','normal',true),
  (2,'Qzxsupplemental Qzxscope Playtest','normal',false),
  (3,'Qzxsupplemental Qzxscope Playable Unfinity','normal',true),
  (4,'Qzxsupplemental Qzxscope Art Insert','art_series',false),
  (5,'Qzxsupplemental Qzxscope Pack Front','front_card',false),
  (6,'Qzxsupplemental Qzxscope Silver Border','normal',false),
  (7,'Qzxsupplemental Qzxscope Oversized','normal',false),
  (8,'Qzxsupplemental Qzxscope Banned Normal','normal',true);
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,set_type,digital,foil_only,nonfoil_only)
select pg_temp.scope_id(50),id,'scryfall','supplemental-test-set','supplementaltest','Supplemental Test Set','funny',false,false,false
from public.games where code='mtg';
insert into public.catalog_cards(id,game_id,source_provider,source_id,name,normalized_name)
select pg_temp.scope_id(n),g.id,'scryfall','supplemental-card-'||n,s.name,app_private.normalize_catalog_search_text(s.name)
from public.games g cross join scope_cards s where g.code='mtg';
insert into public.catalog_printings(id,game_id,card_id,set_id,source_provider,source_id,collector_number,language,layout,digital,finishes,is_default_browse)
select pg_temp.scope_id(100+n),g.id,pg_temp.scope_id(n),pg_temp.scope_id(50),'scryfall','supplemental-printing-'||n,n::text,'en',s.layout,false,'{nonfoil}',s.default_browse
from public.games g cross join scope_cards s where g.code='mtg';
insert into public.catalog_legalities(card_id,format_code,legality) values
  (pg_temp.scope_id(3),'commander','legal'),(pg_temp.scope_id(8),'modern','banned');
do $$
declare v_user uuid:=gen_random_uuid(); v_invite uuid:=gen_random_uuid();
begin
  insert into app_private.invited_users(id,email,expires_at) values(v_invite,'supplemental-scope@example.test',now()+interval '1 day');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_user,'authenticated','authenticated','supplemental-scope@example.test','',now(),
    '{"provider":"email","providers":["email"]}',jsonb_build_object('invited_user_id',v_invite::text),now(),now());
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform public.finalize_admitted_user();
end; $$;
set local role authenticated;
select is((public.catalog_filter_search(p_query=>'Qzxsupplemental Qzxscope')->>'total_count')::integer,3,
  'default results retain ordinary, playable Unfinity, and banned normal cards');
select is((public.catalog_filter_search(p_query=>'Qzxsupplemental Qzxscope',p_include_nondefault=>true)->>'total_count')::integer,8,
  'the supplemental toggle restores all retained records');
select is((public.catalog_filter_search(p_query=>'Qzxsupplemental Qzxscope')->>'total_count')::integer,3,
  'opt-in counts do not contaminate default cached counts');
select is((public.catalog_filter_search(p_query=>'Qzxsupplemental Qzxscope Playtest')->>'total_count')::integer,0,
  'search does not implicitly unhide supplemental cards');
select is((public.catalog_filter_search(p_query=>'Qzxsupplemental Qzxscope Playtest',p_include_nondefault=>true)->>'total_count')::integer,1,
  'explicit search and supplemental toggle compose');
select isnt(public.catalog_unified_detail(pg_temp.scope_id(102)),null::jsonb,
  'direct printing details remain addressable when hidden from default browse');
reset role;
select * from finish();
rollback;
