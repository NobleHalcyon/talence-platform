begin;
select no_plan();

create function pg_temp.search_id(p_n integer) returns uuid language sql immutable as $$
  select ('73000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create temporary table search_names (n integer, name text);
insert into search_names values
  (1, 'Qzxesper Qzxsentinel'), (2, 'Qzxesper Warden'), (3, 'Qzxsentinel Warden');
insert into public.catalog_sets(id,game_id,source_provider,source_id,code,name,digital,foil_only,nonfoil_only)
select pg_temp.search_id(50),id,'scryfall','conjunctive-test-set','conjunctivetest','Conjunctive Test Set',false,false,false
from public.games where code='mtg';
insert into public.catalog_cards(id,game_id,source_provider,source_id,name,normalized_name)
select pg_temp.search_id(n),g.id,'scryfall','conjunctive-card-'||n,
  coalesce(s.name,'Neutral Card '||n),app_private.normalize_catalog_search_text(coalesce(s.name,'Neutral Card '||n))
from public.games g cross join generate_series(1,9) n left join search_names s using(n) where g.code='mtg';
insert into public.catalog_printings(id,game_id,card_id,set_id,source_provider,source_id,collector_number,language,printed_name,digital,finishes,is_default_browse)
select pg_temp.search_id(100+n),g.id,pg_temp.search_id(n),pg_temp.search_id(50),'scryfall','conjunctive-printing-'||n,n::text,'en',
  (select name from search_names where search_names.n=seq.n-3),false,'{nonfoil}',true
from public.games g cross join generate_series(1,9) seq(n) where g.code='mtg';
insert into public.catalog_faces(id,printing_id,face_index,name)
select pg_temp.search_id(200+seq.n),pg_temp.search_id(100+seq.n),0,s.name
from generate_series(7,9) seq(n) join search_names s on s.n=seq.n-6;

select results_eq(
  $$select printing_id from app_private.catalog_query_matching_printings('Qzxesper Qzxsentinel') order by 1$$,
  $$values (pg_temp.search_id(101)),(pg_temp.search_id(104)),(pg_temp.search_id(107))$$,
  'all words must match in Oracle, printed-name, and face searches; fuzzy one-word matches are excluded'
);
select results_eq(
  $$select printing_id from app_private.catalog_query_matching_printings('Qzxsentinel Qzxesper') order by 1$$,
  $$values (pg_temp.search_id(101)),(pg_temp.search_id(104)),(pg_temp.search_id(107))$$,
  'word order does not change full-text conjunction'
);
select results_eq(
  $$select printing_id from app_private.catalog_query_matching_printings('  QZXESPER   QZXSENTINEL  ') order by 1$$,
  $$values (pg_temp.search_id(101)),(pg_temp.search_id(104)),(pg_temp.search_id(107))$$,
  'multiword matching ignores case and extra whitespace'
);
select results_eq(
  $$select printing_id from app_private.catalog_query_matching_printings('Qzxesper Qzxsent') order by 1$$,
  $$values (pg_temp.search_id(101)),(pg_temp.search_id(104)),(pg_temp.search_id(107))$$,
  'name-prefix search still works as the final word is typed'
);
select ok(exists(select 1 from app_private.catalog_query_matching_printings('Qzxsentnel') where printing_id=pg_temp.search_id(103)),
  'single-word typo tolerance remains available');
select is((select count(*) from app_private.catalog_query_matching_printings(null)),0::bigint,'null search has no private matches');
select ok(not has_function_privilege('anon','app_private.catalog_query_matching_printings(text)','EXECUTE'),'anonymous users cannot invoke the matcher');
select ok(not has_function_privilege('authenticated','app_private.catalog_query_matching_printings(text)','EXECUTE'),'humans must use the admitted catalog RPC');

do $$
declare v_user uuid:=gen_random_uuid(); v_invite uuid:=gen_random_uuid();
begin
  insert into app_private.invited_users(id,email,expires_at) values(v_invite,'conjunctive-search@example.test',now()+interval '1 day');
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
  values('00000000-0000-0000-0000-000000000000',v_user,'authenticated','authenticated','conjunctive-search@example.test','',now(),
    '{"provider":"email","providers":["email"]}',jsonb_build_object('invited_user_id',v_invite::text),now(),now());
  perform set_config('request.jwt.claim.sub',v_user::text,true);
  perform public.finalize_admitted_user();
end; $$;
set local role authenticated;
select is((public.catalog_filter_search(p_query=>'Qzxesper Qzxsentinel')->>'total_count')::integer,3,
  'admitted browse RPC returns the exact conjunction count');
select is((public.catalog_filter_search(p_query=>'Qzxesper Qzxsentinel')->>'total_count')::integer,3,
  'cached counts agree with the narrower matching behavior');
reset role;
select * from finish();
rollback;
