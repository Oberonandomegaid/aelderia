// Accounts and online saves (Supabase). The Supabase library is downloaded only when an
// account is actually used, so the journal still opens fast for everyone.
// Who can see what is enforced by the database (supabase/schema.sql), not by this file.

import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const AUTH_KEY = 'ys-auth';
const cfg = () => {
  const o = globalThis.YS_CLOUD_CONFIG || {};
  return { url: o.url ?? SUPABASE_URL, key: o.key ?? SUPABASE_KEY };
};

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
  if (!data.session) throw new Error('Account made, but it needs its email confirmed before you can sign in. Ask the app owner to switch off "Confirm email" in Supabase.');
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

// For tests.
export function _reset() {
  clientP = null;
  userCache = undefined;
}
