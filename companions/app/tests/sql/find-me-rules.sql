-- TEST ONLY. Checks the "find me" database rules on plain Postgres (see find-me-rules.test.mjs).
\set ON_ERROR_STOP 1
insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','{"display_name":"Player A"}'),
 ('00000000-0000-0000-0000-0000000000b1','{"display_name":"Player B"}'),
 ('00000000-0000-0000-0000-0000000000c1','{"display_name":"Stranger C"}'),
 ('00000000-0000-0000-0000-0000000000d1','{"display_name":"GM D"}'),
 ('00000000-0000-0000-0000-0000000000e1','{"display_name":"GM E"}');
update profiles set role='gm' where id in ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000e1');
create or replace function pg_temp.as_(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, false) $$;
create temp table tt (k text primary key, v text);
grant all on tt to authenticated;
set role authenticated;

-- GM D makes a table code; A and B join it once.
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
insert into tt select 'table', code from create_link_code('table');
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
select redeem_link_code((select v from tt where k='table')) ->> 'kind';
insert into creatures (id, room, name) values ('30000000-0000-0000-0000-0000000000a1', 'genesis-egg', 'A egg'),
  ('30000000-0000-0000-0000-0000000000a2', 'apothecaria', 'A satchel'), ('30000000-0000-0000-0000-0000000000a3', 'arcane-forge', 'A forge');
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
insert into tt select 'table2', code from create_link_code('table');
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
select redeem_link_code((select v from tt where k='table2')) ->> 'kind';
select i_am_here();

-- A sees GM D (my_gm) and B (tablemate, here now), never stranger C or GM E.
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
do $$ begin
  if (select count(*) from my_people()) <> 2 then raise exception 'FAIL A people %', (select count(*) from my_people()); end if;
  if not (select my_gm from my_people() where display_name = 'GM D') then raise exception 'FAIL D not my GM'; end if;
  if not (select tablemate and here from my_people() where display_name = 'Player B') then raise exception 'FAIL B not tablemate/here'; end if;
  if exists (select 1 from my_people() where display_name in ('Stranger C','GM E')) then raise exception 'FAIL stranger listed'; end if;
  if (select count(*) from profiles where display_name = 'Player B') <> 1 then raise exception 'FAIL tablemate name hidden'; end if;
  if (select count(*) from profiles where display_name = 'Stranger C') <> 0 then raise exception 'FAIL stranger name visible'; end if;
  raise notice 'ok: A sees GM D and Player B (here now), never strangers';
end $$;
do $$ begin perform * from presence; raise exception 'FAIL presence readable'; exception when insufficient_privilege then raise notice 'ok: presence is not readable directly'; end $$;
-- A trades with tablemate B by name, no code.
do $$ begin if (trade_start('00000000-0000-0000-0000-0000000000b1') ->> 'code') is not null then raise exception 'FAIL picked trade got a code'; end if; raise notice 'ok: trade with a tablemate by name'; end $$;

-- Hand to GM: not to a GM whose table you haven't joined; not someone else's creature.
do $$ begin perform hand_to_gm('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000e1'); raise exception 'FAIL handed to GM E'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
do $$ begin perform hand_to_gm('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1'); raise exception 'FAIL B handed A''s'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
select hand_to_gm('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000d1') ->> 'gm_name';
do $$ begin if hand_all_to_gm('00000000-0000-0000-0000-0000000000d1') <> 2 then raise exception 'FAIL hand all count'; end if; raise notice 'ok: one tap hands the rest'; end $$;
-- The direct way is still closed.
do $$ begin update creatures set gm = null where id = '30000000-0000-0000-0000-0000000000a1'; raise exception 'FAIL direct gm change'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: GM link still changes only through functions'; end $$;

-- GM D now sees all three of A's things and A as a player.
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
do $$ begin
  if (select count(*) from creatures where gm = auth.uid()) <> 3 then raise exception 'FAIL GM sees %', (select count(*) from creatures where gm = auth.uid()); end if;
  if not (select my_player from my_people() where display_name = 'Player A') then raise exception 'FAIL A not my player'; end if;
  raise notice 'ok: GM D sees all of A''s things';
end $$;
-- GM D makes a god and reveals it to A (at the table); not to stranger C; only D can reveal it.
insert into custom_shrines (id, name, x, y) values ('40000000-0000-0000-0000-0000000000d1', 'Test God', 500, 500);
select reveal_custom_shrine('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', true);
do $$ begin perform reveal_custom_shrine('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000c1', true); raise exception 'FAIL revealed to stranger'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
do $$ begin if (select count(*) from custom_shrine_unlocks) <> 1 then raise exception 'FAIL GM sees % unlocks', (select count(*) from custom_shrine_unlocks); end if; raise notice 'ok: the GM sees who has their god'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
do $$ begin if (select count(*) from custom_shrines) <> 1 then raise exception 'FAIL A cannot see revealed god'; end if; raise notice 'ok: revealed god appears for A'; end $$;
do $$ begin perform reveal_custom_shrine('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', false); raise exception 'FAIL player hid god'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
do $$ begin if (select count(*) from custom_shrines) <> 0 or (select count(*) from custom_shrine_unlocks) <> 0 then raise exception 'FAIL B sees A''s god'; end if; raise notice 'ok: B does not see a god revealed only to A'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
select reveal_custom_shrine('40000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
do $$ begin if (select count(*) from custom_shrines) <> 0 then raise exception 'FAIL hidden god still visible'; end if; raise notice 'ok: hiding again takes it away'; end $$;
select 'ALL FIND ME RULES OK';
