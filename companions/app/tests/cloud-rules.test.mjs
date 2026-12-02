// Database rules test: proves, against a real Supabase, that players never see GM hidden notes
// or unrevealed secrets, friends are read only, strangers see nothing, and codes behave.
// Skipped unless pointed at a TEST Supabase project (never the live one):
//   YS_TEST_SUPABASE_URL=... YS_TEST_SUPABASE_KEY=<publishable/anon key> npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const URL_ = process.env.YS_TEST_SUPABASE_URL;
const KEY = process.env.YS_TEST_SUPABASE_KEY;
const skip = URL_ && KEY ? false : 'Set YS_TEST_SUPABASE_URL and YS_TEST_SUPABASE_KEY to run';

let createClient;
const run = Math.random().toString(36).slice(2, 8);
const users = {};

async function makeUser(tag, role) {
  const sb = createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `${tag}-${run}@example.test`;
  const { data, error } = await sb.auth.signUp({ email, password: `pw-${run}-long`, options: { data: { display_name: `${tag} ${run}` } } });
  if (error) throw error;
  if (role) await ok(sb.from('profiles').update({ role }).eq('id', data.user.id));
  return { sb, id: data.user.id };
}
async function ok(p) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

before(async () => {
  if (skip) return;
  const src = readFileSync(new URL('../vendor/supabase.js', import.meta.url), 'utf8');
  ({ createClient } = new Function(`${src};return supabase;`)());
  users.player = await makeUser('player');
  users.gm = await makeUser('gm', 'gm');
  users.friend = await makeUser('friend');
  users.stranger = await makeUser('stranger', 'gm');
});

let creatureId;
test('hidden notes can never be stored in the shared creature record', { skip }, async () => {
  const { sb, id } = users.player;
  const row = await ok(sb.from('creatures').insert({ owner: id, name: 'Test', data: { name: 'Test', creature: { name: 'Test', gmHidden: { plans: 'leak?' } } } }).select().single());
  creatureId = row.id;
  assert.equal(row.gm, null);
  assert.equal(row.data.creature.gmHidden, undefined);
  assert.equal(row.data.creature.name, 'Test');
});

test('strangers and not-yet-linked GMs see nothing', { skip }, async () => {
  for (const who of ['gm', 'stranger', 'friend']) {
    const rows = await ok(users[who].sb.from('creatures').select('id').eq('id', creatureId));
    assert.equal(rows.length, 0, who);
  }
});

test('a player cannot set a GM or change owner directly', { skip }, async () => {
  const { sb } = users.player;
  const r1 = await sb.from('creatures').update({ gm: users.gm.id }).eq('id', creatureId);
  assert.ok(r1.error, 'gm change refused');
  const r2 = await sb.from('creatures').update({ owner: users.gm.id }).eq('id', creatureId);
  assert.ok(r2.error, 'owner change refused');
});

test('only a GM-role account can use a GM code; codes are single use', { skip }, async () => {
  const [code] = await ok(users.player.sb.rpc('create_link_code', { p_kind: 'gm', p_creature: creatureId }));
  assert.match(code.code, /^[A-Z2-9]{6}$/);
  const wrongRole = await users.friend.sb.rpc('redeem_link_code', { p_code: code.code });
  assert.match(wrongRole.error?.message || '', /role to GM/);
  const own = await users.player.sb.rpc('redeem_link_code', { p_code: code.code });
  assert.match(own.error?.message || '', /your own code/);
  const res = await ok(users.gm.sb.rpc('redeem_link_code', { p_code: code.code.toLowerCase() }));
  assert.equal(res.kind, 'gm');
  const again = await users.stranger.sb.rpc('redeem_link_code', { p_code: code.code });
  assert.match(again.error?.message || '', /expired or was already used/);
  const row = await ok(users.gm.sb.from('creatures').select('gm').eq('id', creatureId).single());
  assert.equal(row.gm, users.gm.id);
});

test('nobody but the owner can make a creature’s GM code', { skip }, async () => {
  const r = await users.gm.sb.rpc('create_link_code', { p_kind: 'gm', p_creature: creatureId });
  assert.ok(r.error);
});

test('GM hidden notes are invisible to the player', { skip }, async () => {
  await ok(users.gm.sb.from('creature_notes').upsert({ creature_id: creatureId, author: users.gm.id, hidden: { plans: 'Becomes a wyrm at level 9', future: 'CON 18' } }));
  const mine = await ok(users.gm.sb.from('creature_notes').select('hidden').eq('creature_id', creatureId));
  assert.equal(mine[0].hidden.plans, 'Becomes a wyrm at level 9');
  const theirs = await ok(users.player.sb.from('creature_notes').select('*').eq('creature_id', creatureId));
  assert.equal(theirs.length, 0);
  const sneak = await users.player.sb.from('creature_notes').insert({ creature_id: creatureId, author: users.player.id, hidden: {} });
  assert.ok(sneak.error, 'player cannot write notes while a GM is linked');
});

test('the GM can edit the creature; the save checks nobody else changed it first', { skip }, async () => {
  const cur = await ok(users.gm.sb.from('creatures').select('rev').eq('id', creatureId).single());
  const upd = await ok(users.gm.sb.from('creatures').update({ data: { name: 'Test', creature: { name: 'Test', aspect: 'Storm' } } }).eq('id', creatureId).eq('rev', cur.rev).select('rev'));
  assert.equal(upd[0].rev, cur.rev + 1);
  const stale = await ok(users.player.sb.from('creatures').update({ name: 'Old copy' }).eq('id', creatureId).eq('rev', cur.rev).select('rev'));
  assert.equal(stale.length, 0, 'stale save changes nothing');
});

let secretId;
test('secrets stay hidden until the GM reveals them; the player can only turn them over', { skip }, async () => {
  const s = await ok(users.gm.sb.from('secrets').insert({ creature_id: creatureId, author: users.gm.id, title: 'The voice in the shell', body: 'It remembers.' }).select('id').single());
  secretId = s.id;
  assert.equal((await ok(users.player.sb.from('secrets').select('id').eq('creature_id', creatureId))).length, 0);
  await ok(users.gm.sb.from('secrets').update({ revealed: true }).eq('id', secretId));
  const seen = await ok(users.player.sb.from('secrets').select('title, flipped').eq('creature_id', creatureId));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].flipped, false);
  const edit = await ok(users.player.sb.from('secrets').update({ title: 'hacked' }).eq('id', secretId).select('id'));
  assert.equal(edit.length, 0, 'player cannot edit a secret');
  await ok(users.player.sb.rpc('flip_secret', { p_secret: secretId }));
  const after = await ok(users.gm.sb.from('secrets').select('title, flipped').eq('id', secretId).single());
  assert.deepEqual(after, { title: 'The voice in the shell', flipped: true });
});

test('friends see the creature read only, and never secrets or notes', { skip }, async () => {
  const [code] = await ok(users.player.sb.rpc('create_link_code', { p_kind: 'friend' }));
  await ok(users.friend.sb.rpc('redeem_link_code', { p_code: code.code }));
  const rows = await ok(users.friend.sb.from('creatures').select('id, name').eq('id', creatureId));
  assert.equal(rows.length, 1);
  const upd = await ok(users.friend.sb.from('creatures').update({ name: 'Mine now' }).eq('id', creatureId).select('id'));
  assert.equal(upd.length, 0);
  assert.equal((await ok(users.friend.sb.from('secrets').select('id').eq('creature_id', creatureId))).length, 0);
  assert.equal((await ok(users.friend.sb.from('creature_notes').select('*').eq('creature_id', creatureId))).length, 0);
  const names = await ok(users.friend.sb.from('profiles').select('display_name').eq('id', users.player.id));
  assert.equal(names.length, 1);
  const strangerNames = await ok(users.stranger.sb.from('profiles').select('id').eq('id', users.player.id));
  assert.equal(strangerNames.length, 0);
  const codes = await users.friend.sb.from('link_codes').select('*');
  assert.ok(codes.error || codes.data.length === 0, 'link codes are never readable');
});

test('after the GM unlinks, the player still cannot read the GM’s notes', { skip }, async () => {
  await ok(users.gm.sb.rpc('unlink_gm', { p_creature: creatureId }));
  const row = await ok(users.player.sb.from('creatures').select('gm').eq('id', creatureId).single());
  assert.equal(row.gm, null);
  assert.equal((await ok(users.player.sb.from('creature_notes').select('*').eq('creature_id', creatureId))).length, 0);
  assert.equal((await ok(users.gm.sb.from('creatures').select('id').eq('id', creatureId))).length, 0);
  const del = await users.player.sb.from('creatures').delete().eq('id', creatureId).select('id');
  assert.ok(del.error || del.data.length === 0, 'creatures are never deleted from the app');
});
