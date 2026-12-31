// Accounts and online saves (Supabase). The Supabase library is downloaded only when an
// account is actually used, so the journal still opens fast for everyone.
// Who can see what is enforced by the database (supabase/schema.sql), not by this file.

import { SUPABASE_URL, SUPABASE_KEY, PASSWORD_RESET } from './config.js';

const AUTH_KEY = 'ys-auth';
const cfg = () => {
  const o = globalThis.YS_CLOUD_CONFIG || {};
  return { url: o.url ?? SUPABASE_URL, key: o.key ?? SUPABASE_KEY };
};

export const canResetPassword = () => Boolean(globalThis.YS_CLOUD_CONFIG?.passwordReset ?? PASSWORD_RESET);
export const configured = () => Boolean(cfg().url && cfg().key);

// True if this device has a saved sign-in. Cheap: doesn't load the library.
export function hasSavedSession() {
  if (!configured()) return false;
  try {
    return Boolean(localStorage.getItem(AUTH_KEY));
  } catch {
    return false;
  }
}

let clientP = null;
export function client() {
  if (!configured()) return Promise.reject(new Error('Accounts are not switched on yet.'));
  if (!clientP) {
    clientP = new Promise((ok, bad) => {
      if (globalThis.supabase?.createClient) return ok();
      const s = document.createElement('script');
      s.src = new URL('../vendor/supabase.js', import.meta.url).href;
      s.onload = ok;
      s.onerror = () => bad(new Error('Could not reach the account service. Check your connection.'));
      document.head.appendChild(s);
    })
      .then(() =>
        globalThis.supabase.createClient(cfg().url, cfg().key, {
          auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY, detectSessionInUrl: false },
        })
      )
      .catch((e) => {
        clientP = null;
        throw e;
      });
  }
  return clientP;
}

// Turn library errors into plain English.
function plain(err) {
  const m = String(err?.message || err || '');
  if (/Invalid login credentials/i.test(m)) return 'That email and password don’t match an account.';
  if (/already registered|already been registered/i.test(m)) return 'There is already an account with that email. Try signing in.';
  if (/Token has expired or is invalid|otp_expired/i.test(m)) return 'That code is wrong or too old. Check it, or ask for a new one.';
  if (/should be different from the old password/i.test(m)) return 'That is your old password. Choose a new one.';
  if (/rate limit|only request this after/i.test(m)) return 'Too many tries just now. Wait a few minutes, then try again.';
  if (/Password should be at least/i.test(m)) return 'Use a password of at least 8 characters.';
  if (/Email not confirmed/i.test(m)) return 'This account still needs its email confirmed.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No connection to the account service. Try again in a moment.';
  if (/JWT|not authenticated|Sign in first/i.test(m)) return 'Please sign in again.';
  return m.replace(/^.*?ERROR:\s*/, '') || 'Something went wrong.';
}
async function run(p) {
  const { data, error } = await p;
  if (error) throw new Error(plain(error));
  return data;
}

// ---------- Account ----------
let userCache;
export async function currentUser() {
  if (!configured()) return null;
  if (userCache !== undefined) return userCache;
  if (!hasSavedSession()) return (userCache = null);
  const sb = await client();
  const { data } = await sb.auth.getSession();
  return (userCache = data.session?.user || null);
}

export async function signUp(email, password, displayName) {
  const sb = await client();
  const data = await run(sb.auth.signUp({ email, password, options: { data: { display_name: displayName } } }));
  if (!data.session) throw new Error('Account made. Open the email we sent you to confirm your address, then sign in.');
  userCache = data.user;
  return data.user;
}

export async function signIn(email, password) {
  const sb = await client();
  const data = await run(sb.auth.signInWithPassword({ email, password }));
  userCache = data.user;
  return data.user;
}

export async function signOut() {
  const sb = await client();
  await sb.auth.signOut();
  userCache = null;
}

// Forgotten password, step 1: email a code. Says nothing about whether that address has an account.
// A code rather than a link, because a link opens in the browser and not in the home-screen app.
export async function sendResetCode(email) {
  const sb = await client();
  await run(sb.auth.resetPasswordForEmail(email));
}
// Step 2: the code signs them in. Step 3 sets the new password, and signs out every other device.
export async function useResetCode(email, code) {
  const sb = await client();
  const data = await run(sb.auth.verifyOtp({ email, token: code, type: 'recovery' }));
  userCache = data.user;
}
export async function setNewPassword(password) {
  const sb = await client();
  await run(sb.auth.updateUser({ password }));
  await sb.auth.signOut({ scope: 'others' }).catch(() => {});
}

// Deletes the signed-in person's account and everything in it, for good. The password is checked first,
// and the database also refuses unless it was typed in the last few minutes.
export async function deleteAccount(password) {
  const sb = await client();
  const u = await currentUser();
  const { error } = await sb.auth.signInWithPassword({ email: u.email, password });
  if (error) throw new Error(/Invalid login credentials/i.test(error.message) ? 'That isn’t your password. Nothing has been deleted.' : plain(error));
  await run(sb.rpc('delete_my_account'));
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {}
  userCache = null;
}

// Obi the guide: which tours this account has seen, and whether he's switched on. Kept in the account's own
// settings (user metadata), so no database table is needed. { on: true, seen: { 'tour-id': 1 } }
export async function loadGuide() {
  const sb = await client();
  const { data, error } = await sb.auth.getUser();
  if (error) throw new Error(plain(error));
  return data.user?.user_metadata?.ys_guide || null;
}
export async function saveGuide(guide) {
  const sb = await client();
  const data = await run(sb.auth.updateUser({ data: { ys_guide: { on: guide.on !== false, seen: guide.seen || {} } } }));
  if (data?.user) userCache = data.user;
}

export async function myProfile() {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('profiles').select('id, display_name, role').eq('id', u.id).single());
}

export async function updateProfile(fields) {
  const sb = await client();
  const u = await currentUser();
  const clean = {};
  if ('display_name' in fields) clean.display_name = String(fields.display_name).trim().slice(0, 40);
  if ('role' in fields) clean.role = fields.role === 'gm' ? 'gm' : 'player';
  return run(sb.from('profiles').update(clean).eq('id', u.id).select('id, display_name, role').single());
}

export async function profilesByIds(ids) {
  if (!ids.length) return {};
  const sb = await client();
  const rows = await run(sb.from('profiles').select('id, display_name, role').in('id', [...new Set(ids)]));
  return Object.fromEntries(rows.map((r) => [r.id, r]));
}

// ---------- Creatures ----------
const COLS = 'id, owner, gm, room, name, data, archived, rev, updated_at';

export async function myCreatures(room = 'genesis-egg') {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('creatures').select(COLS).eq('owner', u.id).eq('room', room).order('updated_at', { ascending: false }));
}

export async function tableCreatures() {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('creatures').select(COLS).eq('gm', u.id).eq('archived', false).order('updated_at', { ascending: false }));
}

export async function friendCreatures(friendId) {
  const sb = await client();
  return run(sb.from('creatures').select(COLS).eq('owner', friendId).eq('archived', false).order('updated_at', { ascending: false }));
}

export async function getCreature(id) {
  const sb = await client();
  const rows = await run(sb.from('creatures').select(COLS).eq('id', id).limit(1));
  return rows[0] || null;
}

// Just enough to tell whether a creature changed or got a GM. Asked for often, so it leaves the data (and any picture) out.
export async function creatureStamp(id) {
  const sb = await client();
  const rows = await run(sb.from('creatures').select('rev, gm').eq('id', id).limit(1));
  return rows[0] || null;
}

export async function createCreature({ room = 'genesis-egg', name = '', data, archived = false }) {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('creatures').insert({ owner: u.id, room, name, data, archived }).select(COLS).single());
}

export class StaleError extends Error {}

// Saves only if nobody else changed the creature since we loaded it (rev check).
export async function saveCreature(id, rev, fields) {
  const sb = await client();
  const rows = await run(sb.from('creatures').update(fields).eq('id', id).eq('rev', rev).select('rev, updated_at'));
  if (!rows.length) throw new StaleError('Changed somewhere else.');
  return rows[0];
}

export async function unlinkGm(id) {
  const sb = await client();
  return run(sb.rpc('unlink_gm', { p_creature: id }));
}

// ---------- GM hidden notes (the database only ever returns your own) ----------
export async function getNotes(creatureId) {
  const sb = await client();
  const u = await currentUser();
  const rows = await run(sb.from('creature_notes').select('hidden').eq('creature_id', creatureId).eq('author', u.id).limit(1));
  return rows[0]?.hidden || null;
}

export async function saveNotes(creatureId, hidden) {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('creature_notes').upsert({ creature_id: creatureId, author: u.id, hidden, updated_at: new Date().toISOString() }));
}

// ---------- Secrets ----------
export async function listSecrets(creatureId) {
  const sb = await client();
  const rows = await run(sb.from('secrets').select('id, author, title, body, revealed, flipped, created_at').eq('creature_id', creatureId).order('created_at'));
  return rows.map((r) => ({ id: r.id, author: r.author, title: r.title, text: r.body, revealed: r.revealed, flipped: r.flipped }));
}

export async function addSecret(creatureId, { title, text, revealed = false, flipped = false }) {
  const sb = await client();
  const u = await currentUser();
  const r = await run(sb.from('secrets').insert({ creature_id: creatureId, author: u.id, title, body: text, revealed }).select('id').single());
  if (revealed && flipped) await run(sb.from('secrets').update({ flipped: true }).eq('id', r.id));
  return r.id;
}

export async function setRevealed(secretId, revealed) {
  const sb = await client();
  return run(sb.from('secrets').update({ revealed }).eq('id', secretId));
}

export async function flipSecret(secretId) {
  const sb = await client();
  return run(sb.rpc('flip_secret', { p_secret: secretId }));
}

// ---------- Link codes (QR) and friends ----------
export async function makeCode(kind, creatureId = null) {
  const sb = await client();
  const rows = await run(sb.rpc('create_link_code', { p_kind: kind, p_creature: creatureId }));
  return Array.isArray(rows) ? rows[0] : rows;
}

export async function redeemCode(code) {
  const sb = await client();
  return run(sb.rpc('redeem_link_code', { p_code: String(code).trim().toUpperCase() }));
}

export function linkUrl(code) {
  const base = location.href.split('#')[0];
  return `${base}#/link/${encodeURIComponent(code)}`;
}

export async function friends() {
  const sb = await client();
  const u = await currentUser();
  const rows = await run(sb.from('friendships').select('user_a, user_b, created_at'));
  const ids = rows.map((r) => (r.user_a === u.id ? r.user_b : r.user_a));
  const people = await profilesByIds(ids);
  return ids.map((id) => people[id] || { id, display_name: '' });
}

export async function removeFriend(friendId) {
  const sb = await client();
  const u = await currentUser();
  const [a, b] = [u.id, friendId].sort();
  return run(sb.from('friendships').delete().eq('user_a', a).eq('user_b', b));
}

// ---------- Annals of History: the GM's table and lore ----------
// Players a GM can reveal lore to: those who joined with a table code, plus owners of linked creatures.
export async function tablePlayers() {
  const sb = await client();
  const u = await currentUser();
  const [seats, linked] = await Promise.all([
    run(sb.from('table_members').select('player, created_at').eq('gm', u.id)),
    run(sb.from('creatures').select('owner').eq('gm', u.id).eq('archived', false)),
  ]);
  const ids = [...new Set([...seats.map((r) => r.player), ...linked.map((r) => r.owner)])].filter((id) => id !== u.id);
  const people = await profilesByIds(ids);
  const seated = new Set(seats.map((r) => r.player));
  return ids.map((id) => ({ ...(people[id] || { id, display_name: '' }), seated: seated.has(id) }));
}

// GMs whose table this player has joined with a code.
export async function myTables() {
  const sb = await client();
  const u = await currentUser();
  const rows = await run(sb.from('table_members').select('gm, created_at').eq('player', u.id));
  const people = await profilesByIds(rows.map((r) => r.gm));
  return rows.map((r) => people[r.gm] || { id: r.gm, display_name: '' });
}

export async function leaveTable(gmId, playerId) {
  const sb = await client();
  const u = await currentUser();
  return run(sb.from('table_members').delete().eq('gm', gmId || u.id).eq('player', playerId || u.id));
}

const LORE_COLS = 'id, author, kind, title, era, body, archived, created_at, updated_at';

// The GM's own entries, each with who it has been revealed to.
export async function myLore() {
  const sb = await client();
  const u = await currentUser();
  const entries = await run(sb.from('lore_entries').select(LORE_COLS).eq('author', u.id).eq('archived', false).order('created_at', { ascending: false }));
  if (!entries.length) return [];
  const reveals = await run(sb.from('lore_reveals').select('entry_id, player, revealed, flipped, revealed_at').in('entry_id', entries.map((e) => e.id)));
  return entries.map((e) => ({ ...e, reveals: reveals.filter((r) => r.entry_id === e.id) }));
}

// Lore revealed to me (the database returns nothing else).
export async function revealedLore() {
  const sb = await client();
  const u = await currentUser();
  const reveals = await run(sb.from('lore_reveals').select('entry_id, flipped, revealed_at').eq('player', u.id).eq('revealed', true).order('revealed_at', { ascending: false }));
  if (!reveals.length) return [];
  const entries = await run(sb.from('lore_entries').select(LORE_COLS).in('id', reveals.map((r) => r.entry_id)));
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));
  const people = await profilesByIds(entries.map((e) => e.author)).catch(() => ({}));
  return reveals
    .filter((r) => byId[r.entry_id])
    .map((r) => ({ ...byId[r.entry_id], flipped: r.flipped, revealed_at: r.revealed_at, gm: people[byId[r.entry_id].author] || null }));
}

export async function saveLore({ id, kind, title, era, body }) {
  const sb = await client();
  const row = { kind: kind === 'history' ? 'history' : 'discovery', title: String(title).trim().slice(0, 120), era: String(era || '').trim().slice(0, 80), body: String(body || '').slice(0, 4000) };
  if (id) return run(sb.from('lore_entries').update(row).eq('id', id).select(LORE_COLS).single());
  const u = await currentUser();
  return run(sb.from('lore_entries').insert({ ...row, author: u.id }).select(LORE_COLS).single());
}

// Put an entry away. It stays in the database (nothing is deleted) and players who had it keep it.
export async function archiveLore(id, archived = true) {
  const sb = await client();
  return run(sb.from('lore_entries').update({ archived }).eq('id', id));
}

export async function setLoreRevealed(entryId, playerId, revealed) {
  const sb = await client();
  if (!revealed) return run(sb.from('lore_reveals').update({ revealed: false }).eq('entry_id', entryId).eq('player', playerId));
  return run(sb.from('lore_reveals').upsert({ entry_id: entryId, player: playerId, revealed: true }, { onConflict: 'entry_id,player' }));
}

export async function flipLore(entryId) {
  const sb = await client();
  return run(sb.rpc('flip_lore', { p_entry: entryId }));
}

// ---------- History of Aelderia (pages filled in by scanning a code) ----------
// The outline (order, year, a tiny smudge of colour) is open to everyone; words only once unlocked.
export async function historyOutline() {
  const sb = await client();
  return run(sb.rpc('history_outline'));
}

export async function historyPages(ids) {
  if (!ids.length) return [];
  const sb = await client();
  return run(sb.from('history_pages').select('id, sort_key, year_label, title, place, body, art').in('id', ids));
}

export async function unlockHistory(code) {
  const sb = await client();
  return run(sb.rpc('unlock_history', { p_code: String(code) }));
}

export async function scratchHistory(id) {
  const sb = await client();
  return run(sb.rpc('scratch_history', { p_page: id }));
}

// For tests.
export function _reset() {
  clientP = null;
  userCache = undefined;
}

// ---------- Library: publication codes, diary and adventure progress (3 Dec 2026) ----------
export async function unlockPublication(code) {
  const sb = await client();
  return run(sb.rpc('unlock_publication', { p_code: String(code) }));
}

export async function myPublications() {
  const sb = await client();
  const rows = await run(sb.from('publication_unlocks').select('pub_id, unlocked_at'));
  return rows.map((r) => r.pub_id);
}

export async function loadLibrary() {
  const sb = await client();
  const me = await currentUser();
  const rows = await run(sb.from('library_saves').select('data, updated_at').eq('player', me.id));
  return rows[0]?.data || null;
}

export async function saveLibrary(data) {
  const sb = await client();
  const me = await currentUser();
  await run(sb.from('library_saves').upsert({ player: me.id, data, updated_at: new Date().toISOString() }));
}

// ---------- The Hallowed Halls of the Pantheon (3 Dec 2026) ----------
// Where each shrine stands is open to everyone; a god's name and words only once the shrine is open or lit by its code.
export async function shrineOutline() {
  const sb = await client();
  return run(sb.rpc('shrine_outline'));
}

export async function shrines(ids) {
  if (!ids.length) return [];
  const sb = await client();
  return run(sb.from('shrines').select('id, kind, label, name, title, words, art').in('id', ids));
}

export async function unlockShrine(code) {
  const sb = await client();
  return run(sb.rpc('unlock_shrine', { p_code: String(code) }));
}

// GMs' own gods. A GM sees all of theirs; a player sees the ones they discovered by name at their GM's table.
export async function customShrines() {
  const sb = await client();
  return run(sb.from('custom_shrines').select('id, gm, name, style, x, y, symbol, words, archived, created_at').order('created_at'));
}

export async function saveCustomShrine({ id, name, style, x, y, symbol, words }) {
  const sb = await client();
  const row = { name: String(name).trim().slice(0, 40), style, x: Math.round(x), y: Math.round(y), symbol: String(symbol || '').slice(0, 4), words };
  const q = id ? sb.from('custom_shrines').update(row).eq('id', id) : sb.from('custom_shrines').insert(row);
  const rows = await run(q.select('id, gm, name, style, x, y, symbol, words, archived, created_at'));
  return rows[0];
}

export async function archiveCustomShrine(id, archived = true) {
  const sb = await client();
  await run(sb.from('custom_shrines').update({ archived }).eq('id', id));
}

// GM: who has each of my gods (shrine id -> [player ids]), and reveal or hide one for a player at my table.
export async function customShrineFinders() {
  const sb = await client();
  const rows = await run(sb.from('custom_shrine_unlocks').select('shrine_id, player'));
  const out = {};
  for (const r of rows) (out[r.shrine_id] ||= []).push(r.player);
  return out;
}
export async function revealCustomShrine(shrineId, playerId, on) {
  const sb = await client();
  return run(sb.rpc('reveal_custom_shrine', { p_shrine: shrineId, p_player: playerId, p_on: Boolean(on) }));
}

// ---------- The Market: trades between players (3 Dec 2026) ----------
// Everything that moves is checked and moved by the database (trade_* functions in schema.sql), all at once.
const TRADE_COLS = 'id, a, b, a_name, b_name, a_things, b_things, a_ok, b_ok, version, status, problem, gms, created_at, updated_at, expires_at, done_at';

// Trades I'm in, plus (for a GM) trades by players at my table. Newest first.
export async function myTrades() {
  const sb = await client();
  return run(sb.from('trades').select(TRADE_COLS).order('updated_at', { ascending: false }).limit(60));
}

export async function getTrade(id) {
  const sb = await client();
  const rows = await run(sb.from('trades').select(TRADE_COLS).eq('id', id).limit(1));
  return rows[0] || null;
}

export async function tradeStart(withId = null) {
  const sb = await client();
  return run(sb.rpc('trade_start', { p_with: withId }));
}

export async function tradeCode(id) {
  const sb = await client();
  return run(sb.rpc('trade_code', { p_trade: id }));
}

export async function tradeJoin(code) {
  const sb = await client();
  return run(sb.rpc('trade_join', { p_code: String(code) }));
}

// things: [{ creature, list, id, qty }]
export async function tradeSet(id, things) {
  const sb = await client();
  return run(sb.rpc('trade_set', { p_trade: id, p_things: things }));
}

export async function tradeAgree(id, version) {
  const sb = await client();
  return run(sb.rpc('trade_agree', { p_trade: id, p_version: version }));
}

export async function tradeCancel(id) {
  const sb = await client();
  return run(sb.rpc('trade_cancel', { p_trade: id }));
}

export function tradeUrl(code) {
  const base = location.href.split('#')[0];
  return `${base}#/trade/${encodeURIComponent(code)}`;
}

// ---------- Find me: linked people and handing things to your GM ----------
// Everyone you're linked to (friends, your GMs, your players, players at the same table), here-now first.
export async function myPeople() {
  const sb = await client();
  return run(sb.rpc('my_people'));
}
// Called about once a minute while the app is open, so linked people see you as "here now".
export async function iAmHere() {
  const sb = await client();
  return run(sb.rpc('i_am_here'));
}
// Hand one creature, forger or apothecary to a GM whose table you joined. No code.
export async function handToGm(creatureId, gmId) {
  const sb = await client();
  return run(sb.rpc('hand_to_gm', { p_creature: creatureId, p_gm: gmId }));
}
// Hand everything that has no GM yet to that GM. Returns how many.
export async function handAllToGm(gmId) {
  const sb = await client();
  return run(sb.rpc('hand_all_to_gm', { p_gm: gmId }));
}
