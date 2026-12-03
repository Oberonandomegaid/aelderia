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

-- ---------- History pages (scannable codes) ----------
reset role;
insert into history_pages (id, sort_key, year_label, title, body, smudge) values
  ('page-one', 100, '100 THK', 'Secret title one', '["Secret words one."]', 'data:smudge1'),
  ('page-two', 200, 'Undated', 'Secret title two', '["Secret words two."]', 'data:smudge2');
insert into history_codes (page_id, code) values ('page-one', 'AAAA2222'), ('page-two', 'BBBB3333');
-- signed out: outline only, no words
set role anon;
select set_config('request.jwt.claims', '{}', false);
do $$ begin if (select count(*) from history_outline()) <> 2 then raise exception 'FAIL anon outline'; end if; raise notice 'ok: anyone sees the blurred outline'; end $$;
do $$ begin perform 1 from history_pages; raise exception 'FAIL anon read pages'; exception when insufficient_privilege then raise notice 'ok: signed out cannot read pages'; end $$;
do $$ begin perform unlock_history('AAAA2222'); raise exception 'FAIL anon unlock'; exception when insufficient_privilege then raise notice 'ok: signed out cannot unlock'; end $$;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin if (select count(*) from history_pages) <> 0 then raise exception 'FAIL reads locked page'; end if; raise notice 'ok: locked pages unreadable'; end $$;
do $$ begin perform 1 from history_codes; raise exception 'FAIL codes readable'; exception when insufficient_privilege then raise notice 'ok: codes never readable'; end $$;
do $$ begin perform unlock_history('WRONG999'); raise exception 'FAIL'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: wrong code refused'; end $$;
do $$ begin if unlock_history(' aaaa-2222 ') <> 'page-one' then raise exception 'FAIL unlock'; end if; raise notice 'ok: code unlocks its page (spaces, dashes, lower case fine)'; end $$;
do $$ begin if (select array_agg(title)::text from history_pages) <> '{"Secret title one"}' then raise exception 'FAIL wrong pages'; end if; raise notice 'ok: only the unlocked page is readable'; end $$;
do $$ begin if (select count(*) from history_outline() where unlocked) <> 1 or (select count(*) from history_outline() where scratched) <> 0 then raise exception 'FAIL outline flags'; end if; raise notice 'ok: outline marks my unlocked page'; end $$;
select scratch_history('page-one');
do $$ begin if not (select scratched from history_outline() where id = 'page-one') then raise exception 'FAIL scratch'; end if; raise notice 'ok: scratched once'; end $$;
do $$ begin insert into history_unlocks (page_id, player) values ('page-two', auth.uid()); raise exception 'FAIL self unlock'; exception when insufficient_privilege then raise notice 'ok: cannot unlock without the code'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000c');
do $$ begin if (select count(*) from history_pages) <> 0 then raise exception 'FAIL other player sees'; end if; raise notice 'ok: one player''s unlock does not unlock for others'; end $$;

-- ---------- Library: publication codes and private library rows (3 Dec 2026) ----------
reset role;
insert into publication_codes (code, pub_id) values ('PUBX2222', 'troll-bridge');
set role anon;
select set_config('request.jwt.claims', '{}', false);
do $$ begin perform unlock_publication('PUBX2222'); raise exception 'FAIL anon pub unlock'; exception when insufficient_privilege then raise notice 'ok: signed out cannot unlock a book'; end $$;
do $$ begin perform 1 from library_saves; raise exception 'FAIL anon library'; exception when insufficient_privilege then raise notice 'ok: signed out cannot read libraries'; end $$;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin perform 1 from publication_codes; raise exception 'FAIL pub codes readable'; exception when insufficient_privilege then raise notice 'ok: book codes never readable'; end $$;
do $$ begin perform unlock_publication('NOPE9999'); raise exception 'FAIL'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: wrong book code refused'; end $$;
do $$ begin if unlock_publication('pubx-2222') <> 'troll-bridge' then raise exception 'FAIL pub unlock'; end if; raise notice 'ok: book code unlocks its book'; end $$;
do $$ begin insert into publication_unlocks (pub_id, player) values ('crimson-dawn', auth.uid()); raise exception 'FAIL self pub unlock'; exception when insufficient_privilege then raise notice 'ok: cannot add a book without its code'; end $$;
insert into library_saves (player, data) values (auth.uid(), '{"diary":[{"text":"private"}]}');
update library_saves set data = '{"diary":[{"text":"private, changed"}]}' where player = auth.uid();
do $$ begin if (select count(*) from publication_unlocks) <> 1 or (select count(*) from library_saves) <> 1 then raise exception 'FAIL own rows'; end if; raise notice 'ok: I see my book and my library'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000c');
do $$ begin if (select count(*) from publication_unlocks) <> 0 or (select count(*) from library_saves) <> 0 then raise exception 'FAIL other player reads'; end if; raise notice 'ok: another player sees none of it'; end $$;
do $$ begin insert into library_saves (player, data) values ('00000000-0000-0000-0000-00000000000b', '{}'); raise exception 'FAIL writes other library'; exception when insufficient_privilege or unique_violation then raise notice 'ok: cannot write someone else''s library'; end $$;
update library_saves set data = '{}' where player = '00000000-0000-0000-0000-00000000000b';
reset role;
do $$ begin if (select data->'diary'->0->>'text' from library_saves where player = '00000000-0000-0000-0000-00000000000b') <> 'private, changed' then raise exception 'FAIL other player changed it'; end if; raise notice 'ok: nobody else can change it'; end $$;

-- ---------- Hallowed Halls: shrines (3 Dec 2026) ----------
reset role;
insert into shrines (id, sort_key, kind, label, x, y, open, name, title, words) values
  ('s-centre', 1, 'centre', '', 500, 500, true, 'Open god', 'Open title', '{"sphere":"open words"}'),
  ('s-ring', 2, 'force', 'Order', 500, 110, false, 'Ring secret', 'Ring title', '{"sphere":"ring words"}'),
  ('s-god', 3, 'god', '', 420, 300, false, 'Locked god', 'Locked title', '{"sphere":"locked words"}');
insert into shrine_codes (shrine_id, code) values ('s-ring', 'RINGGOD'), ('s-god', 'LOCKEDGOD');
set role anon;
select set_config('request.jwt.claims', '{}', false);
do $$ begin if (select count(*) from shrine_outline()) <> 3 or (select count(*) from shrine_outline() where lit) <> 1 then raise exception 'FAIL anon shrine outline'; end if; raise notice 'ok: anyone sees where the shrines stand; only the open one is lit'; end $$;
do $$ begin if (select string_agg(name, ',') from shrines) <> 'Open god' then raise exception 'FAIL anon shrine words'; end if; raise notice 'ok: signed out reads only the open shrine'; end $$;
do $$ begin if (select label from shrine_outline() where id = 's-ring') <> 'Order' then raise exception 'FAIL ring label'; end if; raise notice 'ok: a ring stone shows its force, not its name'; end $$;
do $$ begin perform unlock_shrine('RINGGOD'); raise exception 'FAIL anon shrine unlock'; exception when insufficient_privilege then raise notice 'ok: signed out cannot light a shrine'; end $$;
do $$ begin perform 1 from shrine_codes; raise exception 'FAIL anon shrine codes'; exception when insufficient_privilege then raise notice 'ok: shrine codes hidden (signed out)'; end $$;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin perform 1 from shrine_codes; raise exception 'FAIL shrine codes readable'; exception when insufficient_privilege then raise notice 'ok: shrine codes never readable'; end $$;
do $$ begin perform unlock_shrine('Nobody'); raise exception 'FAIL'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: wrong shrine code refused'; end $$;
do $$ begin if unlock_shrine(' locked god ') <> 's-god' then raise exception 'FAIL shrine unlock'; end if; raise notice 'ok: typing the god''s name (any case, spaces) lights its shrine'; end $$;
do $$ begin if (select string_agg(name, ',' order by sort_key) from shrines) <> 'Open god,Locked god' then raise exception 'FAIL lit shrines'; end if; raise notice 'ok: I read the open shrine and the one I lit, not the ring'; end $$;
do $$ begin insert into shrine_unlocks (shrine_id, player) values ('s-ring', auth.uid()); raise exception 'FAIL self shrine unlock'; exception when insufficient_privilege then raise notice 'ok: cannot light a shrine without its code'; end $$;
do $$ begin update shrines set open = true where id = 's-ring'; raise exception 'FAIL opened shrine'; exception when insufficient_privilege then raise notice 'ok: players cannot open shrines'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000c');
do $$ begin if (select count(*) from shrines) <> 1 or (select count(*) from shrine_outline() where lit) <> 1 then raise exception 'FAIL other player sees lit shrine'; end if; raise notice 'ok: one player''s lit shrine stays dark for others'; end $$;
reset role;

-- GMs' own gods: only the GM, and players at that GM's table who type the name.
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin insert into custom_shrines (name, x, y) values ('Player God', 500, 500); raise exception 'FAIL player made god'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: players cannot make gods'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
do $$ begin insert into custom_shrines (name, x, y) values ('Locked-God', 500, 500); raise exception 'FAIL reused name'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: a book god''s name cannot be reused'; end $$;
insert into custom_shrines (name, x, y, symbol, words) values ('Saint Ember', 300, 800, '✦', '{"sphere":"hearth fires"}');
do $$ begin insert into custom_shrines (name, x, y) values ('saint-ember', 310, 810); raise exception 'FAIL duplicate'; exception when unique_violation then raise notice 'ok: one god per name for each GM'; end $$;
do $$ begin if (select name_key from custom_shrines) <> 'SAINTEMBER' then raise exception 'FAIL key'; end if; raise notice 'ok: name key worked out by the database'; end $$;
-- B sits at A's table (from the Annals tests above? make sure)
reset role;
insert into table_members (gm, player) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b') on conflict do nothing;
set role authenticated;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin if (select count(*) from custom_shrines) <> 0 then raise exception 'FAIL sees undiscovered'; end if; raise notice 'ok: a GM''s god is hidden until discovered'; end $$;
do $$ begin update custom_shrines set name = 'Hijack'; if exists (select 1 from custom_shrines where name = 'Hijack') then raise exception 'FAIL edit'; end if; raise notice 'ok: players cannot edit a GM''s god'; end $$;
do $$ begin insert into custom_shrine_unlocks (shrine_id, player) select id, auth.uid() from custom_shrines; raise exception 'FAIL self'; exception when insufficient_privilege then raise notice 'ok: cannot discover without the name'; end $$;
do $$ begin perform unlock_shrine('saint ember'); if (select count(*) from custom_shrines) <> 1 then raise exception 'FAIL discover'; end if; raise notice 'ok: a player at the table discovers the GM''s god by name'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000c');
do $$ begin perform unlock_shrine('Saint Ember'); raise exception 'FAIL outsider'; exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; raise notice 'ok: a player at another table cannot discover it'; end $$;
do $$ begin if (select count(*) from custom_shrines) <> 0 then raise exception 'FAIL outsider sees'; end if; raise notice 'ok: outsiders see none of it'; end $$;
select pg_temp.as_('00000000-0000-0000-0000-00000000000a');
update custom_shrines set archived = true;
select pg_temp.as_('00000000-0000-0000-0000-00000000000b');
do $$ begin if (select count(*) from custom_shrines) <> 0 then raise exception 'FAIL archived seen'; end if; raise notice 'ok: a god the GM puts away disappears from players'; end $$;
reset role;

select 'ALL ANNALS RULES OK' as done;
