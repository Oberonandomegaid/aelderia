-- TEST ONLY. Checks the Market (trades) database rules on plain Postgres (see market-rules.test.mjs).
\set ON_ERROR_STOP 1
insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','{"display_name":"Player A"}'),
 ('00000000-0000-0000-0000-0000000000b1','{"display_name":"Player B"}'),
 ('00000000-0000-0000-0000-0000000000c1','{"display_name":"Stranger C"}'),
 ('00000000-0000-0000-0000-0000000000d1','{"display_name":"GM D"}');
update profiles set role='gm' where id='00000000-0000-0000-0000-0000000000d1';
create or replace function pg_temp.as_(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, false) $$;
create temp table tt (k text primary key, v text);
grant all on tt to authenticated;
set role authenticated;

-- A's forger (linked to GM D) and B's apothecary.
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
insert into creatures (id, room, name, data) values ('20000000-0000-0000-0000-0000000000a1', 'arcane-forge', 'A forge', '{
  "v":2,"name":"A forge",
  "items":[{"id":"it1","name":"Test Blade","rarity":"Rare","attune":true,"attuned":true,"text":"Test words."},{"id":"it2","name":"Test Base","rarity":"Common"}],
  "equip":{"Main hand":"it1","Off hand":""},
  "materials":[{"id":"m1","origin":"Test claw","category":"Bone","rarity":"Uncommon","unit":"pieces","qty":4,"history":[]}],
  "projects":[{"id":"p1","status":"draft","use":{"m1":1},"baseId":"it2"}]}');
insert into tt select 'gmcode', code from create_link_code('gm', '20000000-0000-0000-0000-0000000000a1');
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
select redeem_link_code((select v from tt where k='gmcode')) ->> 'kind' as linked;
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
insert into creatures (id, room, name, data) values ('20000000-0000-0000-0000-0000000000b1', 'apothecaria', 'B satchel', '{
  "v":1,"name":"B satchel",
  "potions":[{"id":"po1","name":"Test Ointment","kind":"ointment","usesLeft":2,"used":true}],
  "herbs":[{"id":"h1","plant":"Test Herb","qty":3,"history":[]}],
  "binders":[],"brews":[{"id":"br1","status":"draft","pot":["Test Herb"],"binder":""}]}');

-- A starts a trade with a code; can't send one to a stranger; can't read codes from the table.
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
do $$ begin perform trade_start('00000000-0000-0000-0000-0000000000c1'); raise exception 'FAIL sent to stranger'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: cannot send a trade to a stranger'; end $$;
insert into tt select 'trade', trade_start() ->> 'id';
insert into tt select 'code', trade_code((select v::uuid from tt where k='trade'));
do $$ begin perform code from trades; raise exception 'FAIL code readable'; exception when insufficient_privilege then raise notice 'ok: trade codes are not readable'; end $$;
do $$ begin update trades set a_ok = true; raise exception 'FAIL direct update'; exception when insufficient_privilege then raise notice 'ok: trades change only through the functions'; end $$;

-- A's side: set-aside stock and an item in a project can't go.
do $$ begin perform trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000a1","list":"materials","id":"m1","qty":4}]'); raise exception 'FAIL traded reserved stock'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
do $$ begin perform trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000a1","list":"items","id":"it2"}]'); raise exception 'FAIL traded project base'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
do $$ begin perform trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000b1","list":"potions","id":"po1"}]'); raise exception 'FAIL traded someone else''s'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: cannot offer what is not yours'; end $$;
select trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000a1","list":"items","id":"it1"},{"creature":"20000000-0000-0000-0000-0000000000a1","list":"materials","id":"m1","qty":3}]');

-- Stranger C can't see it before or after; B joins with the code.
select pg_temp.as_('00000000-0000-0000-0000-0000000000c1');
do $$ begin if (select count(*) from trades) <> 0 then raise exception 'FAIL stranger sees trade'; end if; raise notice 'ok: strangers see no trades'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
do $$ begin if (select count(*) from trades) <> 0 then raise exception 'FAIL B sees before joining'; end if; raise notice 'ok: B sees nothing before joining'; end $$;
select trade_join((select v from tt where k='code')) is not null as joined;
do $$ begin if (select b_name from trades) <> 'Player B' or (select jsonb_array_length(a_things) from trades) <> 2 then raise exception 'FAIL B view'; end if; raise notice 'ok: B sees exactly what A offers'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-0000000000c1');
do $$ begin perform trade_join((select v from tt where k='code')); raise exception 'FAIL third person joined'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: a code works once'; end $$;

-- B's side: herbs set aside for a brew can't go.
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
do $$ begin perform trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000b1","list":"herbs","id":"h1","qty":3}]'); raise exception 'FAIL set-aside herbs'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: % ', sqlerrm; end $$;
select trade_set((select v::uuid from tt where k='trade'), '[{"creature":"20000000-0000-0000-0000-0000000000b1","list":"potions","id":"po1"},{"creature":"20000000-0000-0000-0000-0000000000b1","list":"herbs","id":"h1","qty":2}]');

-- Agreeing to an old version fails; both agree; everything moves.
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
do $$ begin perform trade_agree((select v::uuid from tt where k='trade'), 1); raise exception 'FAIL old version'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: agreeing needs the latest version'; end $$;
select trade_agree((select v::uuid from tt where k='trade'), (select version from trades)) ->> 'status' as a_agreed;
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
do $$ declare r jsonb; begin
  r := trade_agree((select v::uuid from tt where k='trade'), (select version from trades));
  if r ->> 'status' <> 'done' then raise exception 'FAIL not done: %', r; end if;
  raise notice 'ok: both agreed, trade done';
end $$;

-- Check both records.
reset role;
do $$ declare fa jsonb; ab jsonb; fb jsonb; aa jsonb; begin
  select data into fa from creatures where id = '20000000-0000-0000-0000-0000000000a1';
  select data into ab from creatures where id = '20000000-0000-0000-0000-0000000000b1';
  select data into fb from creatures where owner = '00000000-0000-0000-0000-0000000000b1' and room = 'arcane-forge';
  select data into aa from creatures where owner = '00000000-0000-0000-0000-0000000000a1' and room = 'apothecaria';
  if jsonb_path_exists(fa, '$.items[*] ? (@.id == "it1")') then raise exception 'FAIL item still with A'; end if;
  if fa -> 'equip' ->> 'Main hand' <> '' then raise exception 'FAIL still worn'; end if;
  if (fa -> 'materials' -> 0 ->> 'qty')::numeric <> 1 then raise exception 'FAIL A material qty %', fa -> 'materials' -> 0; end if;
  if jsonb_array_length(fa -> 'traded') <> 1 then raise exception 'FAIL A traded log'; end if;
  if fb is null or not jsonb_path_exists(fb, '$.items[*] ? (@.id == "it1" && @.attuned == false && @.came.from == "Player A")') then raise exception 'FAIL B did not get item: %', fb; end if;
  if not jsonb_path_exists(fb, '$.materials[*] ? (@.qty == 3 && @.origin == "Test claw" && @.source == "traded")') then raise exception 'FAIL B material'; end if;
  if aa is null or not jsonb_path_exists(aa, '$.potions[*] ? (@.id == "po1" && @.usesLeft == 2)') then raise exception 'FAIL A did not get potion: %', aa; end if;
  if not jsonb_path_exists(aa, '$.herbs[*] ? (@.plant == "Test Herb" && @.qty == 2)') then raise exception 'FAIL A herbs'; end if;
  if jsonb_path_exists(ab, '$.potions[*] ? (@.id == "po1")') or (ab -> 'herbs' -> 0 ->> 'qty')::numeric <> 1 then raise exception 'FAIL B satchel: %', ab; end if;
  if (select status from trades) <> 'done' or (select gms from trades) <> array['00000000-0000-0000-0000-0000000000d1'::uuid] then raise exception 'FAIL trade row'; end if;
  raise notice 'ok: everything moved, once, to the right people';
end $$;
set role authenticated;

-- GM D sees the trade; stranger C doesn't.
select pg_temp.as_('00000000-0000-0000-0000-0000000000d1');
do $$ begin if (select count(*) from trades) <> 1 then raise exception 'FAIL GM cannot see'; end if; raise notice 'ok: the GM sees trades at the table'; end $$;
do $$ begin perform trade_cancel((select v::uuid from tt where k='trade')); raise exception 'FAIL GM cancelled'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: the GM cannot change a trade'; end $$;

-- A thing that changes after both looked: nothing moves.
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
insert into tt select 'trade2', trade_start() ->> 'id';
insert into tt select 'code2', trade_code((select v::uuid from tt where k='trade2'));
select trade_set((select v::uuid from tt where k='trade2'), format('[{"creature":"%s","list":"items","id":"it1"}]', (select id from creatures where owner = '00000000-0000-0000-0000-0000000000b1' and room = 'arcane-forge'))::jsonb);
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
select trade_join((select v from tt where k='code2')) is not null as joined2;
select trade_agree((select v::uuid from tt where k='trade2'), (select version from trades where id = (select v::uuid from tt where k='trade2'))) ->> 'status';
select pg_temp.as_('00000000-0000-0000-0000-0000000000b1');
update creatures set data = jsonb_set(data, '{items,0,text}', '"Changed words."') where owner = '00000000-0000-0000-0000-0000000000b1' and room = 'arcane-forge';
do $$ declare r jsonb; begin
  r := trade_agree((select v::uuid from tt where k='trade2'), (select version from trades where id = (select v::uuid from tt where k='trade2')));
  if r ->> 'status' <> 'open' or r ->> 'problem' not like '%changed%' then raise exception 'FAIL changed item moved: %', r; end if;
  if (select a_ok or b_ok from trades where id = (select v::uuid from tt where k='trade2')) then raise exception 'FAIL agreements kept'; end if;
  raise notice 'ok: % ', r ->> 'problem';
end $$;
reset role;
do $$ begin
  if not jsonb_path_exists((select data from creatures where owner = '00000000-0000-0000-0000-0000000000b1' and room = 'arcane-forge'), '$.items[*] ? (@.id == "it1")') then raise exception 'FAIL item moved anyway'; end if;
  raise notice 'ok: nothing moved';
end $$;
set role authenticated;

-- Cancel: either person; then nothing more can happen.
select pg_temp.as_('00000000-0000-0000-0000-0000000000a1');
select trade_cancel((select v::uuid from tt where k='trade2'));
do $$ begin perform trade_agree((select v::uuid from tt where k='trade2'), (select version from trades where id = (select v::uuid from tt where k='trade2'))); raise exception 'FAIL agreed after cancel'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: a cancelled trade stays cancelled'; end $$;
do $$ begin if (select count(*) from trades) <> 2 then raise exception 'FAIL history'; end if; raise notice 'ok: both trades kept in history'; end $$;
select 'ALL MARKET RULES OK' as result;
