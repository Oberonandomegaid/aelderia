-- TEST ONLY. Checks the Annals of History database rules on plain Postgres (see annals-rules.test.mjs).
\set ON_ERROR_STOP 1
-- users: gm, player (at table via code), outsider (not at table), gm2
insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','{"display_name":"GM A"}'),
 ('00000000-0000-0000-0000-00000000000b','{"display_name":"Player B"}'),
 ('00000000-0000-0000-0000-00000000000c','{"display_name":"Outsider C"}'),
 ('00000000-0000-0000-0000-00000000000d','{"display_name":"Creature owner D"}');
update profiles set role='gm' where id='00000000-0000-0000-0000-00000000000a';
create or replace function pg_temp.as_(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, false) $$;
set role authenticated;

-- player B cannot write lore (not GM)
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin insert into lore_entries(title) values ('x'); raise exception 'FAIL player wrote lore'; exception when insufficient_privilege then raise notice 'ok: player cannot write lore'; end $$;
-- player cannot make a table code
do $$ begin perform create_link_code('table'); raise exception 'FAIL'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: player cannot make table code'; end $$;

-- GM writes two entries, makes table code
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
insert into lore_entries(id, title, body, kind) values ('10000000-0000-0000-0000-000000000001','Sealed one','secret text','history'), ('10000000-0000-0000-0000-000000000002','Another','more','discovery');
create temp table code_t as select code from create_link_code('table');
grant select on code_t to authenticated;
-- GM cannot reveal to outsider C or B yet (not at table)
do $$ begin insert into lore_reveals(entry_id, player) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b'); raise exception 'FAIL revealed to non-member'; exception when insufficient_privilege then raise notice 'ok: cannot reveal before player joins'; end $$;

-- B joins with code
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
select redeem_link_code((select code from code_t)) ->> 'kind' as joined;
-- B sees no lore yet
do $$ begin if (select count(*) from lore_entries) <> 0 then raise exception 'FAIL B sees unrevealed'; end if; raise notice 'ok: unrevealed invisible'; end $$;
-- B can see GM's profile now
do $$ begin if (select count(*) from profiles where id='00000000-0000-0000-0000-00000000000a') <> 1 then raise exception 'FAIL B cannot see GM name'; end if; raise notice 'ok: table member sees GM name'; end $$;

-- GM reveals entry 1 to B (tries flipped=true, ignored)
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
insert into lore_reveals(entry_id, player, flipped) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b', true);
do $$ begin if (select flipped from lore_reveals where player='00000000-0000-0000-0000-00000000000b') then raise exception 'FAIL GM flipped'; end if; raise notice 'ok: GM cannot flip for the player'; end $$;
do $$ begin insert into lore_reveals(entry_id, player) values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000c'); raise exception 'FAIL outsider'; exception when insufficient_privilege then raise notice 'ok: cannot reveal to outsider'; end $$;

-- B sees only entry 1; C sees none
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin if (select array_agg(title)::text from lore_entries) <> '{"Sealed one"}' then raise exception 'FAIL B sees wrong set'; end if; raise notice 'ok: B sees only revealed entry'; end $$;
-- B cannot edit lore or reveal to self or change revealed
update lore_entries set title='hacked';
do $$ begin if (select title from lore_entries) <> 'Sealed one' then raise exception 'FAIL B edited'; end if; raise notice 'ok: player cannot edit lore'; end $$;
do $$ begin insert into lore_reveals(entry_id, player) values ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b'); raise exception 'FAIL self reveal'; exception when insufficient_privilege then raise notice 'ok: player cannot reveal to self'; end $$;
update lore_reveals set flipped=true;
do $$ begin if (select flipped from lore_reveals) then raise exception 'FAIL direct flip'; end if; raise notice 'ok: direct flip blocked'; end $$;
select flip_lore('10000000-0000-0000-0000-000000000001');
do $$ begin if not (select flipped from lore_reveals) then raise exception 'FAIL flip_lore'; end if; raise notice 'ok: player turns card over'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000c');
do $$ begin if (select count(*) from lore_entries) + (select count(*) from lore_reveals) <> 0 then raise exception 'FAIL outsider sees'; end if; raise notice 'ok: outsider sees nothing'; end $$;

-- GM hides again -> B loses it, flipped reset
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
update lore_reveals set revealed=false where entry_id='10000000-0000-0000-0000-000000000001';
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin if (select count(*) from lore_entries) <> 0 then raise exception 'FAIL hidden still visible'; end if; raise notice 'ok: hide again works'; end $$;

-- creature-linked player D counts as at the table
reset role;
insert into creatures(id, owner, name) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000d','Pet');
set ys.linking = 'on'; update creatures set gm='00000000-0000-0000-0000-00000000000a'; reset ys.linking;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
insert into lore_reveals(entry_id, player) values ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000d');
do $$ begin raise notice 'ok: creature-linked player can receive lore'; end $$;
-- B leaves table; GM can no longer re-reveal to B
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
delete from table_members where player='00000000-0000-0000-0000-00000000000b';
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
do $$ begin update lore_reveals set revealed=true where player='00000000-0000-0000-0000-00000000000b'; raise exception 'FAIL re-revealed after leaving'; exception when insufficient_privilege then raise notice 'ok: cannot re-reveal after the player leaves'; end $$;
select 'ALL ANNALS RULES OK' as done;
